// SPDX-License-Identifier: MIT
//! Bounded user wire. Owner inputs and authorization facts are outside this protocol.

use serde::{Deserialize, Serialize};
use thiserror::Error;
use uuid::Uuid;

use crate::m65::model::*;

/// Current local IPC version.
pub const PROTOCOL: u8 = 1;
/// Maximum request or response frame size.
pub const FRAME_LIMIT: usize = 256 * 1024;

/// A user request to select exact named or typed identities, or the configured default.
#[derive(Clone, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SelectionIntent {
    #[serde(default)]
    pub choices: Vec<String>,
    #[serde(default)]
    pub teams: Vec<String>,
    #[serde(default)]
    pub hosts: Vec<String>,
    #[serde(default)]
    pub reset: bool,
}

/// Mutating client action, distinct from a protected M65 event.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Action {
    Open {
        view_kind: ViewKind,
        slot: String,
        /// Stable identity for retries of this logical open; a later open gets a new ID.
        open_id: Uuid,
    },
    Select {
        view: ViewId,
        expected: Revision,
        intent: SelectionIntent,
        /// Stable identity for retries of this user intent; a fresh intent gets a new ID.
        #[serde(default)]
        intent_id: Uuid,
    },
    Refresh {
        view: ViewId,
        expected: Revision,
        /// Stable identity for retries of this user intent; a fresh refresh gets a new ID.
        #[serde(default)]
        intent_id: Uuid,
    },
    Command {
        view: ViewId,
        expected: Revision,
        intent: Command,
        #[serde(default)]
        intent_id: Uuid,
    },
    Close {
        view: ViewId,
        expected: Revision,
        #[serde(default)]
        intent_id: Uuid,
    },
}

impl Action {
    pub(crate) fn view(&self) -> Option<ViewId> {
        match self {
            Self::Open { .. } => None,
            Self::Select { view, .. }
            | Self::Refresh { view, .. }
            | Self::Command { view, .. }
            | Self::Close { view, .. } => Some(*view),
        }
    }

    pub(crate) fn intent_id(&self) -> Uuid {
        match self {
            Self::Open { open_id, .. } => *open_id,
            Self::Select { intent_id, .. }
            | Self::Refresh { intent_id, .. }
            | Self::Command { intent_id, .. }
            | Self::Close { intent_id, .. } => *intent_id,
        }
    }

    pub(crate) fn set_intent_id(&mut self, id: Uuid) {
        match self {
            Self::Open { open_id, .. } => *open_id = id,
            Self::Select { intent_id, .. }
            | Self::Refresh { intent_id, .. }
            | Self::Command { intent_id, .. }
            | Self::Close { intent_id, .. } => *intent_id = id,
        }
    }

    pub(crate) fn permission(&self) -> Permission {
        match self {
            Self::Open { .. } => Permission::Open,
            Self::Select { .. } => Permission::Select,
            Self::Refresh { .. } => Permission::Read,
            Self::Command {
                intent: Command::Message { .. },
                ..
            } => Permission::Message,
            Self::Command {
                intent: Command::Answer { .. },
                ..
            } => Permission::Answer,
            Self::Close { .. } => Permission::Close,
        }
    }

    pub(crate) fn expected(&self) -> Option<Revision> {
        match self {
            Self::Open { .. } => None,
            Self::Select { expected, .. }
            | Self::Refresh { expected, .. }
            | Self::Command { expected, .. }
            | Self::Close { expected, .. } => Some(*expected),
        }
    }

    pub(crate) fn valid(&self) -> bool {
        match self {
            Self::Open { slot, .. } => bounded(slot, 160),
            Self::Select { intent, .. } => [&intent.choices, &intent.teams, &intent.hosts]
                .iter()
                .all(|list| list.len() <= 32 && list.iter().all(|entry| bounded(entry, 256))),
            Self::Command { intent, .. } => {
                let target = intent.target();
                target.owner == intent.owner()
                    && bounded(&target.id, 200)
                    && match intent {
                        Command::Message { text, .. } => bounded(text, 4096),
                        Command::Answer {
                            expected_status,
                            decision,
                            ..
                        } => bounded(expected_status, 64) && bounded(decision, 4096),
                    }
            }
            Self::Refresh { .. } | Self::Close { .. } => true,
        }
    }
}

pub(crate) fn bounded(text: &str, limit: usize) -> bool {
    !text.trim().is_empty()
        && text.len() <= limit
        && !text
            .chars()
            .any(|c| c.is_control() && c != '\n' && c != '\t')
}

/// Public wire accepts client actions and reads of authorized projections only.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "call", rename_all = "snake_case", deny_unknown_fields)]
pub enum Call {
    Prepare { action: Action },
    Apply { action_id: ActionId, action: Action },
    Resume,
    Acknowledge { action_id: ActionId },
    Locate { view_kind: ViewKind, slot: String },
    Project { view: ViewId },
}

/// One versioned bounded frame from the UI or local CLI.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Request {
    pub version: u8,
    pub request_id: Uuid,
    pub input: Call,
}

/// Durable outcome of a prepared client action.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case", deny_unknown_fields)]
pub enum Disposition {
    Prepared,
    Applied {
        event: Option<Occurrence>,
        view: ViewId,
        operation: String,
        effect: Option<LookupKey>,
        reason: Option<Reason>,
    },
    Rejected {
        reason: Reason,
    },
}

/// Claim readback for original action, never borrowed data from an old projection.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ActionRecord {
    pub id: ActionId,
    pub action: Action,
    pub disposition: Disposition,
    pub effect_status: Option<EffectStatus>,
}

/// State of a single original owner handoff.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "state", rename_all = "snake_case", deny_unknown_fields)]
pub enum EffectStatus {
    Ready,
    Started,
    Pending,
    Suppressed,
    Settled { receipt: Reference },
    Refused { reason: Reason },
}

/// Owner-attributed display slice and its verified elapsed age, if available.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PresentedSlice {
    pub key: Reference,
    pub rows: Vec<Row>,
    pub age_ms: Option<u64>,
    pub gap: Option<Reason>,
}

/// Current projection for one logical view and its exact cut.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Projection {
    pub view: ViewId,
    pub kind: ViewKind,
    pub revision: Revision,
    pub selection_revision: Revision,
    pub phase: Phase,
    pub selected: Option<Selection>,
    pub reason: Option<Reason>,
    pub current_empty: bool,
    pub aged: bool,
    pub stale_attempt: Option<AttemptId>,
    pub observed: Option<Reference>,
    pub slices: Vec<PresentedSlice>,
}

/// Bounded response union from the local service.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Answer {
    Action { action: ActionRecord },
    Actions { actions: Vec<ActionRecord> },
    Projection { projection: Option<Projection> },
    Acknowledged,
    Unavailable { reason: Reason },
    Error { code: Code },
}

/// Stable error codes without private owner diagnostics.
#[derive(Clone, Copy, Debug, Eq, Error, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Code {
    #[error("invalid request")]
    InvalidRequest,
    #[error("unsupported protocol")]
    Protocol,
    #[error("requested action differs from its original")]
    Conflict,
    #[error("requested record unavailable")]
    NotFound,
    #[error("record is not settled")]
    Pending,
    #[error("local view store unavailable")]
    Store,
    #[error("local panel transport unavailable")]
    Transport,
    #[error("local work limit reached")]
    Limit,
}

/// Versioned response correlated to the original invocation.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Response {
    pub version: u8,
    pub request_id: Uuid,
    pub answer: Answer,
}
