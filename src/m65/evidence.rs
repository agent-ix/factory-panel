// SPDX-License-Identifier: MIT
//! Event payloads and evidence admissible to the M65 reducer.

use serde::{Deserialize, Serialize};

use super::model::*;

/// Disjoint owner evidence, preserving lack of knowledge.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(
    tag = "knowledge",
    content = "fact",
    rename_all = "snake_case",
    deny_unknown_fields
)]
pub enum Fact<T> {
    Verified(T),
    Disproved(Reason),
    Unknown(Reason),
}

/// An owner claim to a scope. Absence is itself verified evidence.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Candidate {
    Available {
        choice: Choice,
        selection: Selection,
    },
    Absent,
}

/// One cut of scope candidates and their original provenance.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Candidates {
    pub explicit: Fact<Candidate>,
    pub lead: Fact<Candidate>,
    pub default: Fact<Candidate>,
}

impl Candidates {
    /// Choose a verified winner, or return the first disproved or unresolved higher claim.
    pub fn winner(&self) -> Fact<(Choice, Selection)> {
        for (source, candidate) in [
            (SelectionSource::Explicit, &self.explicit),
            (SelectionSource::Lead, &self.lead),
            (SelectionSource::Default, &self.default),
        ] {
            match candidate {
                Fact::Verified(Candidate::Absent) => continue,
                Fact::Verified(Candidate::Available { choice, selection })
                    if selection.source == source
                        && selection.scope.program.owner == Owner::M03
                        && selection.scope.subject.owner == Owner::M03
                        && !selection.provenance.is_empty() =>
                {
                    return Fact::Verified((choice.clone(), selection.clone()));
                }
                Fact::Verified(Candidate::Available { .. }) => {
                    return Fact::Disproved(Reason::new(Cause::WrongBinding, Owner::M03));
                }
                Fact::Disproved(reason) => return Fact::Disproved(reason.clone()),
                Fact::Unknown(reason) => return Fact::Unknown(reason.clone()),
            }
        }
        Fact::Disproved(Reason::new(Cause::Absent, Owner::M03))
    }
}

/// Local and owner event kinds in the reviewed table.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Deserialize, Serialize)]
pub enum Kind {
    #[serde(rename = "ix://agent-ix/dev-team/E263")]
    Open,
    #[serde(rename = "ix://agent-ix/dev-team/E485")]
    Select,
    #[serde(rename = "ix://agent-ix/dev-team/E264")]
    Resolution,
    #[serde(rename = "ix://agent-ix/factory-panel/M65-ReadRequested")]
    Read,
    #[serde(rename = "ix://agent-ix/factory-panel/M65-RefreshDue")]
    Refresh,
    #[serde(rename = "ix://agent-ix/ix-board/E222")]
    Attach,
    #[serde(rename = "ix://agent-ix/ix-board/E223")]
    CacheHit,
    #[serde(rename = "ix://agent-ix/ix-board/E226")]
    Validated,
    #[serde(rename = "ix://agent-ix/ix-board/E227")]
    Published,
    #[serde(rename = "ix://agent-ix/ix-board/E241")]
    Replayed,
    #[serde(rename = "ix://agent-ix/ix-board/E242")]
    Winner,
    #[serde(rename = "ix://agent-ix/ix-board/E228")]
    Failed,
    #[serde(rename = "ix://agent-ix/ix-board/E229")]
    Deferred,
    #[serde(rename = "ix://agent-ix/dev-team/E486")]
    Age,
    #[serde(rename = "ix://agent-ix/dev-team/E262")]
    MeasurementExpired,
    #[serde(rename = "ix://agent-ix/ix-board/E230")]
    CacheInvalidated,
    #[serde(rename = "ix://agent-ix/ix-board/E240")]
    JournalAppended,
    #[serde(rename = "ix://agent-ix/dev-team/E265")]
    Command,
    #[serde(rename = "ix://agent-ix/dev-team/E266")]
    Close,
    #[serde(rename = "ix://agent-ix/dev-team/E487")]
    Idle,
}

/// Role of the authenticated original issuer for table applicability.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Actor {
    Client,
    Operator,
    SourceLayer,
    Cache,
    Validator,
    Journal,
    ObservationStore,
    MeasurementClock,
    ViewClock,
}

impl Kind {
    /// Issuer class required by its logical event declaration.
    pub fn owner(self) -> Owner {
        match self {
            Self::Open
            | Self::Select
            | Self::Resolution
            | Self::Read
            | Self::Refresh
            | Self::Age
            | Self::Command
            | Self::Close
            | Self::Idle => Owner::Panel,
            Self::Attach | Self::Validated | Self::Failed | Self::Deferred => Owner::M50,
            Self::CacheHit | Self::Published | Self::CacheInvalidated => Owner::M51,
            Self::Replayed | Self::JournalAppended => Owner::M55,
            Self::Winner => Owner::M56,
            Self::MeasurementExpired => Owner::M64,
        }
    }

    /// Applicable table role for this authenticated event kind.
    pub fn actor(self) -> Actor {
        match self {
            Self::Open | Self::Select | Self::Resolution | Self::Read | Self::Close => {
                Actor::Client
            }
            Self::Command => Actor::Operator,
            Self::Refresh | Self::Age | Self::Idle => Actor::ViewClock,
            Self::Attach | Self::Failed | Self::Deferred => Actor::SourceLayer,
            Self::Validated => Actor::Validator,
            Self::CacheHit | Self::Published | Self::CacheInvalidated => Actor::Cache,
            Self::Replayed | Self::JournalAppended => Actor::Journal,
            Self::Winner => Actor::ObservationStore,
            Self::MeasurementExpired => Actor::MeasurementClock,
        }
    }

    /// Live event payload version. Historical v1 selection events have no admission.
    pub fn version(self) -> u8 {
        match self {
            Self::Open | Self::Select | Self::Resolution => 2,
            _ => 1,
        }
    }
}

/// Source-specific qualified proof accompanying an immutable observation.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "source", rename_all = "snake_case", deny_unknown_fields)]
pub enum ReadingProof {
    Cache {
        generation: Reference,
        current_hit: bool,
    },
    Validation {
        settled_projection: Reference,
    },
    Publication {
        settled_projection: Option<Reference>,
    },
    Replay {
        projection: Reference,
        scope: Scope,
        from: u64,
        through: u64,
    },
    Winner {
        observation: Option<Reference>,
    },
}

/// A settled owner input and its exact attached run.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "result", rename_all = "snake_case", deny_unknown_fields)]
pub enum SourceResult {
    Observed {
        evidence: Box<Reading>,
        proof: ReadingProof,
    },
    Failed {
        run: AttachedRun,
        keys: std::collections::BTreeSet<Reference>,
        reason: Reason,
    },
    Deferred {
        run: AttachedRun,
        reason: Reason,
    },
}

impl SourceResult {
    /// Exact owner run to reconcile even when its initial receipt arrives later.
    pub fn run(&self) -> &AttachedRun {
        match self {
            Self::Observed { evidence, .. } => &evidence.run,
            Self::Failed { run, .. } | Self::Deferred { run, .. } => run,
        }
    }
}

/// A qualified invalidation contains the particular dependency the owner proves.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Invalidation {
    Series {
        series: Reference,
        sample_millis: u64,
    },
    Cache {
        entity: Reference,
        key: Reference,
        previous: Reference,
        successor: Reference,
    },
    Journal {
        original: Occurrence,
        subject: Reference,
        model: Reference,
        sequence: u64,
    },
}

/// Local projection input after the adapter has decoded the owner's event.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case", deny_unknown_fields)]
pub enum Body {
    Open {
        enrollment: Enrollment,
        kind: ViewKind,
        slot: String,
        hint: Option<Choice>,
    },
    Select {
        choice: Choice,
        source: SelectionSource,
        reset: bool,
    },
    Resolution {
        cause: Occurrence,
        principal: Reference,
        result: Resolution,
    },
    Request {
        binding: Box<ReadBinding>,
        due: Option<Deadline>,
    },
    Attach {
        run: Box<AttachedRun>,
    },
    Source {
        result: Box<SourceResult>,
    },
    Age {
        deadline: Deadline,
    },
    Invalidate {
        reading: Reference,
        change: Invalidation,
    },
    Command {
        command: Command,
        lookup: LookupKey,
        fence: Revision,
        principal: Reference,
    },
    Close {
        fence: Revision,
    },
    Idle {
        deadline: Deadline,
        last_contact: Time,
    },
}

impl Body {
    /// Select the table event discriminator from its typed payload.
    pub fn kind(&self) -> Kind {
        match self {
            Self::Open { .. } => Kind::Open,
            Self::Select { .. } => Kind::Select,
            Self::Resolution { .. } => Kind::Resolution,
            Self::Request { due: Some(_), .. } => Kind::Refresh,
            Self::Request { due: None, .. } => Kind::Read,
            Self::Attach { .. } => Kind::Attach,
            Self::Source { result } => match result.as_ref() {
                SourceResult::Observed { proof, .. } => match proof {
                    ReadingProof::Cache { .. } => Kind::CacheHit,
                    ReadingProof::Validation { .. } => Kind::Validated,
                    ReadingProof::Publication { .. } => Kind::Published,
                    ReadingProof::Replay { .. } => Kind::Replayed,
                    ReadingProof::Winner { .. } => Kind::Winner,
                },
                SourceResult::Failed { .. } => Kind::Failed,
                SourceResult::Deferred { .. } => Kind::Deferred,
            },
            Self::Age { .. } => Kind::Age,
            Self::Invalidate { change, .. } => match change {
                Invalidation::Series { .. } => Kind::MeasurementExpired,
                Invalidation::Cache { .. } => Kind::CacheInvalidated,
                Invalidation::Journal { .. } => Kind::JournalAppended,
            },
            Self::Command { .. } => Kind::Command,
            Self::Close { .. } => Kind::Close,
            Self::Idle { .. } => Kind::Idle,
        }
    }
}

/// Stable common-envelope coordinates consumed by M65, with no delivery metadata.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Event {
    pub original: Occurrence,
    pub version: u8,
    pub model: String,
    pub subject: ViewId,
    pub subject_revision: Revision,
    pub body: Body,
}

/// One immutable evidence cut. Raw interface data does not become verified automatically.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Evidence {
    pub authority: Fact<Reference>,
    pub current_enrollment: Option<Enrollment>,
    pub authorization: Fact<()>,
    pub now: Option<Time>,
    pub fallback: Fact<()>,
    pub resume: Fact<Option<Reference>>,
    pub terminal: Fact<bool>,
}
