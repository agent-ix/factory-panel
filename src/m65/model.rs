// SPDX-License-Identifier: MIT
//! Typed coordinates and persisted data for the M65 operating contract.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};
use uuid::Uuid;

macro_rules! identity {
    ($name:ident, $doc:literal) => {
        #[doc = $doc]
        #[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
        #[serde(transparent)]
        pub struct $name(pub Uuid);
    };
}

identity!(
    ViewId,
    "A view identity issued by its participating client."
);
identity!(
    ActionId,
    "A durable identity for an original client action."
);
identity!(AttemptId, "An original M65 read attempt.");
identity!(LookupKey, "A pre-bound key for an exact owner's receipt.");
identity!(DeadlineId, "An original due instance.");

/// A revision in the bound subject's own sequence.
#[derive(Clone, Copy, Debug, Default, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Revision(pub u64);

/// Authority class verified at an adapter boundary.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Owner {
    Panel,
    M03,
    M08,
    M16,
    M17,
    M23,
    M50,
    M51,
    M55,
    M56,
    M64,
}

/// A reference with an issuer and its immutable revision.
#[derive(Clone, Debug, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Reference {
    pub owner: Owner,
    pub id: String,
    pub revision: Revision,
}

/// An immutable original occurrence, independent of delivery.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Occurrence {
    pub owner: Owner,
    pub id: Uuid,
}

/// The reviewed operating model identity.
pub const MODEL_REVISION: &str = "23bb25e876155b198d3010c19ae3625564f269a1";

/// The plugin's declared view slots.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ViewKind {
    Band,
    Factory,
    Scope,
    Work,
    Leads,
    Escalations,
    Relay,
    Team,
}

/// An authorized client operation.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Permission {
    Open,
    Project,
    Select,
    Read,
    Close,
    Message,
    Answer,
}

/// A stable enrollment identity and its declared view permissions.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Enrollment {
    pub client: Reference,
    pub principal: Reference,
    pub views: BTreeMap<ViewKind, BTreeSet<Permission>>,
}

impl Enrollment {
    /// Check the currently declared permission for that exact view kind.
    pub fn allows(&self, kind: ViewKind, operation: Permission) -> bool {
        self.views
            .get(&kind)
            .is_some_and(|set| set.contains(&operation))
    }
}

/// The ten states of the pinned M65 table.
#[derive(Clone, Copy, Debug, Default, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
pub enum Phase {
    #[default]
    Unselected,
    Resolving,
    Selected,
    Fetching,
    Fresh,
    Partial,
    NoData,
    Stale,
    Failed,
    Closed,
}

/// Scope selection precedence is ordered highest first.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SelectionSource {
    Explicit,
    Lead,
    Default,
}

/// The kind of a single typed selection identity.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ScopeKind {
    Program,
    Initiative,
    Project,
    Ticket,
}

/// A permitted E485 payload. Default has no selected identity.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "choice", rename_all = "snake_case", deny_unknown_fields)]
pub enum Choice {
    Default,
    Identity { kind: ScopeKind, subject: Reference },
}

/// Exact M03-resolved target under the authorized program revision.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Scope {
    pub program: Reference,
    pub kind: ScopeKind,
    pub subject: Reference,
    pub label: String,
    pub teams: BTreeSet<String>,
    pub hosts: BTreeSet<String>,
}

/// Verified winner and its evidence references.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Selection {
    pub scope: Scope,
    pub source: SelectionSource,
    pub provenance: Vec<Reference>,
}

/// The active original E485 and the exact selected revision it reserved.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PendingSelection {
    pub request: Occurrence,
    pub choice: Choice,
    pub source: SelectionSource,
    pub revision: Revision,
}

/// The three live v2 E264 outcomes.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Resolution {
    Resolved { selection: Selection },
    Unresolved { reason: Reason },
    Unknown { reason: Reason },
}

/// Attributable evidence or view disposition.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Cause {
    MissingAuthority,
    Forbidden,
    InvalidChoice,
    Absent,
    Ambiguous,
    UnknownEvidence,
    WrongBinding,
    Superseded,
    Busy,
    SourceFailed,
    Deferred,
    Aged,
    Invalidated,
    Closed,
}

/// A typed reason and optional original owner retry time.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Reason {
    pub cause: Cause,
    pub owner: Owner,
    pub retry_at: Option<Time>,
}

impl Reason {
    /// A disposition without a declared retry time.
    pub fn new(cause: Cause, owner: Owner) -> Self {
        Self {
            cause,
            owner,
            retry_at: None,
        }
    }
}

/// An exact declared M50 operation and required key manifest.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReadPlan {
    pub operation: Reference,
    pub caller_class: String,
    pub budget: Reference,
    pub required: BTreeSet<Reference>,
}

/// The M65 reservation joined by original M50 readback.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReadBinding {
    pub session: ViewId,
    pub selection: Revision,
    pub fence: Revision,
    pub attempt: AttemptId,
    pub lookup: LookupKey,
    pub scope: Scope,
    pub plan: ReadPlan,
}

/// An attached M50 run and any independently entitled child attempt identities.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AttachedRun {
    pub binding: ReadBinding,
    pub run: Reference,
    pub children: BTreeSet<Reference>,
}

/// A distinct durable association for the currently reserved read.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReadReservation {
    pub original: Occurrence,
    pub binding: ReadBinding,
    pub attached: Option<AttachedRun>,
}

/// Comparable owner time in a declared clock domain.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Time {
    pub domain: Reference,
    pub milliseconds: u64,
}

/// A configured duration bound to its own immutable policy and domain.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ClockRule {
    pub policy: Reference,
    pub domain: Reference,
    pub milliseconds: std::num::NonZeroU64,
}

/// Independent owner declarations. Missing rule values supply no clock.
#[derive(Clone, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Policy {
    pub age: Option<ClockRule>,
    pub refresh: Option<ClockRule>,
    pub idle: Option<ClockRule>,
}

/// One immutable deadline bound to a view and its specific subject revision.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Deadline {
    pub id: DeadlineId,
    pub view: ViewId,
    pub revision: Revision,
    pub reading: Option<Reference>,
    pub policy: Reference,
    pub due: Time,
}

/// Qualified dependency identities retained with each displayed slice.
#[derive(Clone, Debug, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Dependency {
    Series {
        series: Reference,
        sample_millis: u64,
    },
    Cache {
        entity: Reference,
        key: Reference,
        generation: Reference,
    },
    Journal {
        subject: Reference,
        model: Reference,
        observed_through: u64,
    },
}

/// A row in an already authorized operator projection.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Row {
    pub label: String,
    pub value: String,
    pub detail: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub action: Option<RowAction>,
}

/// Owner-qualified target proposed by a displayed row. Submission has a separate guard.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum RowAction {
    Message {
        recipient: Reference,
    },
    Answer {
        escalation: Reference,
        expected_status: String,
    },
}

/// Exact owner disposition for a required key.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Slice {
    Read {
        rows: Vec<Row>,
        sample: Time,
        dependencies: BTreeSet<Dependency>,
    },
    Gap {
        reason: Reason,
    },
}

/// Original projection evidence associated with a particular selection and run.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Reading {
    pub id: Reference,
    pub run: AttachedRun,
    pub child: Option<Reference>,
    pub sample: Time,
    pub slices: Vec<CoveredKey>,
    pub current: bool,
}

/// The stored display and its currentness assertion.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Displayed {
    pub evidence: Reading,
    pub aged: bool,
}

/// Durable view projection. Authority is rechecked at use, including reconnect.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct View {
    pub id: ViewId,
    pub kind: ViewKind,
    pub slot: String,
    pub client: Reference,
    pub principal: Reference,
    pub phase: Phase,
    pub revision: Revision,
    pub selection_revision: Revision,
    pub fence: Revision,
    pub pending: Option<PendingSelection>,
    pub selection: Option<Selection>,
    pub read: Option<ReadReservation>,
    pub displayed: Option<Displayed>,
    pub last_good: Option<Reading>,
    pub reason: Option<Reason>,
    pub age: Option<Deadline>,
    pub refresh: Option<Deadline>,
    pub idle: Option<Deadline>,
    pub last_contact: Option<Time>,
    pub contact_revision: Revision,
}

/// One exact Relay owner operation rather than a raw command string.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Command {
    Message {
        recipient: Reference,
        text: String,
    },
    Answer {
        escalation: Reference,
        expected_status: String,
        decision: String,
    },
}

impl Command {
    /// Owner qualified by the typed command variant.
    pub fn owner(&self) -> Owner {
        match self {
            Self::Message { .. } => Owner::M17,
            Self::Answer { .. } => Owner::M23,
        }
    }

    /// Exact target including the expected revision.
    pub fn target(&self) -> &Reference {
        match self {
            Self::Message { recipient, .. } => recipient,
            Self::Answer { escalation, .. } => escalation,
        }
    }
}

/// M65's two permitted effect payloads.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Effect {
    RequestSharedRead {
        original: Occurrence,
        binding: ReadBinding,
    },
    ForwardOwnerCommand {
        original: Occurrence,
        view: ViewId,
        fence: Revision,
        principal: Reference,
        lookup: LookupKey,
        command: Command,
    },
}

impl Effect {
    /// Original owner receipt lookup allocated before submission.
    pub fn lookup(&self) -> LookupKey {
        match self {
            Self::RequestSharedRead { binding, .. } => binding.lookup,
            Self::ForwardOwnerCommand { lookup, .. } => *lookup,
        }
    }

    /// Exact view and fence that authorize the handoff.
    pub fn fence(&self) -> (ViewId, Revision) {
        match self {
            Self::RequestSharedRead { binding, .. } => (binding.session, binding.fence),
            Self::ForwardOwnerCommand { view, fence, .. } => (*view, *fence),
        }
    }
}

/// One manifest key with independently attributable coverage.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CoveredKey {
    pub key: Reference,
    pub disposition: Slice,
}
