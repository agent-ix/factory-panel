// SPDX-License-Identifier: MIT
//! Pure transition selection and effect permissions from the reviewed table.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::OnceLock;

use ix_trace_rs::implements;
use serde::{Deserialize, Serialize};
use thiserror::Error;

use super::{clock, evidence::*, model::*};

const SPEC: &str = include_str!("../../spec/machines/machine_m65.md");
const REQUEST: &str = "ix://agent-ix/factory-panel/M65-RequestSharedRead";
const COMMAND: &str = "ix://agent-ix/factory-panel/M65-ForwardOwnerCommand";

/// An exact guard binding from the source table.
#[derive(Debug, Clone, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
pub struct Clause {
    #[serde(rename = "clauseId")]
    pub id: String,
    pub language: String,
}

/// One provenance obligation of a guard.
#[derive(Debug, Clone, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
pub struct RequiredEvidence {
    pub authority: String,
    pub fact: Kind,
    pub freshness_rule: String,
}

/// Full typed tuple used by production and checked against independent extraction.
#[derive(Debug, Clone, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
pub struct Binding {
    pub source: Phase,
    pub destination: Phase,
    pub trigger: String,
    pub operation: String,
    pub actor: Actor,
    pub authority: String,
    pub event: Kind,
    #[serde(rename = "guardMode")]
    pub guard_mode: String,
    pub guard: Clause,
    pub evidence: Vec<RequiredEvidence>,
    pub unknown: String,
    pub effects: Vec<String>,
    #[serde(rename = "emittedEvents")]
    pub emitted_events: Vec<String>,
    #[serde(rename = "tableEmits")]
    pub table_emits: Vec<String>,
}

#[derive(Deserialize)]
struct Machine {
    operating_contract: Contract,
}
#[derive(Deserialize)]
struct Contract {
    actors: Vec<ActorDef>,
    transitions: Vec<OperationDef>,
    guards: Vec<GuardDef>,
}
#[derive(Deserialize)]
struct ActorDef {
    id: Actor,
    authority: String,
}
#[derive(Deserialize)]
struct OperationDef {
    id: String,
    operation: String,
    event: Kind,
    actor: Actor,
    guard_mode: String,
    permitted_effects: Vec<String>,
    emitted_events: Vec<String>,
}
#[derive(Deserialize)]
struct GuardDef {
    clause: String,
    evidence: Vec<RequiredEvidence>,
    on_unknown: String,
}

/// A typed machine rejection, distinct from expected transition dispositions.
#[derive(Debug, Error)]
pub enum Error {
    #[error("invalid pinned M65 operating contract: {0}")]
    Contract(String),
    #[error("transition payload diverges from the pinned operation")]
    Payload,
    #[error("view revision exhausted")]
    Revision,
}

fn bad(what: &str) -> Error {
    Error::Contract(what.to_owned())
}

fn parse() -> Result<Vec<Binding>, Error> {
    let (_, source) = SPEC.split_once("---\n").ok_or_else(|| bad("frontmatter"))?;
    let (header, _) = source
        .split_once("\n---\n")
        .ok_or_else(|| bad("frontmatter close"))?;
    let contract = yaml_serde::from_str::<Machine>(header)
        .map_err(|err| Error::Contract(err.to_string()))?
        .operating_contract;
    let mut operations = BTreeMap::new();
    let mut actors = BTreeMap::new();
    let mut guards = BTreeMap::new();
    for op in &contract.transitions {
        if operations.insert(op.id.as_str(), op).is_some() {
            return Err(bad("duplicate operation"));
        }
    }
    for actor in &contract.actors {
        if actors.insert(actor.id, &actor.authority).is_some() {
            return Err(bad("duplicate actor"));
        }
    }
    for guard in &contract.guards {
        if guards.insert(guard.clause.as_str(), guard).is_some() {
            return Err(bad("duplicate clause"));
        }
    }
    let (_, table) = SPEC
        .split_once("\n## Transitions\n")
        .ok_or_else(|| bad("transition table"))?;
    let mut rows = BTreeSet::new();
    let mut used = BTreeSet::new();
    let phase = |text| yaml_serde::from_str::<Phase>(text).map_err(|_| bad("unknown state"));
    for line in table.lines().filter(|line| line.starts_with('|')).skip(2) {
        let cells: Vec<_> = line.split('|').map(str::trim).collect();
        let ["", from, to, trigger, guard, "", ""] = cells.as_slice() else {
            return Err(bad("malformed or emitting row"));
        };
        let op = operations
            .get(trigger)
            .ok_or_else(|| bad("unbound operation"))?;
        let guard = guards.get(guard).ok_or_else(|| bad("unbound clause"))?;
        let authority = actors.get(&op.actor).ok_or_else(|| bad("unbound actor"))?;
        if op.actor != op.event.actor()
            || op.guard_mode != "clause"
            || !op.emitted_events.is_empty()
            || guard.evidence.iter().any(|e| e.fact != op.event)
        {
            return Err(bad("operation, actor or guard evidence mismatch"));
        }
        used.insert(*trigger);
        if !rows.insert(Binding {
            source: phase(from)?,
            destination: phase(to)?,
            trigger: (*trigger).to_owned(),
            operation: op.operation.clone(),
            actor: op.actor,
            authority: (*authority).clone(),
            event: op.event,
            guard_mode: op.guard_mode.clone(),
            guard: Clause {
                id: guard.clause.clone(),
                language: "filament".to_owned(),
            },
            evidence: guard.evidence.clone(),
            unknown: guard.on_unknown.clone(),
            effects: op.permitted_effects.clone(),
            emitted_events: op.emitted_events.clone(),
            table_emits: Vec::new(),
        }) {
            return Err(bad("duplicate table row"));
        }
    }
    if rows.is_empty() || used.len() != operations.len() {
        return Err(bad("incomplete table"));
    }
    Ok(rows.into_iter().collect())
}

/// Exact reviewed table, parsed once and validated before effect authorization.
pub fn bindings() -> Result<&'static [Binding], Error> {
    static ROWS: OnceLock<Result<Vec<Binding>, Error>> = OnceLock::new();
    match ROWS.get_or_init(parse) {
        Ok(rows) => Ok(rows),
        Err(err) => Err(Error::Contract(err.to_string())),
    }
}

/// FR-020 evidence outcome of one applicable row.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Truth {
    Yes,
    No,
    Unknown(Reason),
}

/// FR-020 selection outcome of all applicable rows at one immutable cut.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Decision<T> {
    Unknown(Vec<Reason>),
    Ambiguous(Vec<T>),
    Move(T),
    Terminal,
    Waiting(Reference),
    Blocked(Vec<T>),
    NoApplicableTransition,
}

/// Evaluate applicable rows before terminal/resume status, in FR-020 order.
pub fn select<T>(
    applicable: Vec<(T, Truth)>,
    terminal: &Fact<bool>,
    resume: &Fact<Option<Reference>>,
) -> Decision<T> {
    let mut known = Vec::new();
    let mut rejected = Vec::new();
    let mut unknown = Vec::new();
    for (row, truth) in applicable {
        match truth {
            Truth::Yes => known.push(row),
            Truth::No => rejected.push(row),
            Truth::Unknown(reason) => unknown.push(reason),
        }
    }
    if !unknown.is_empty() {
        return Decision::Unknown(unknown);
    }
    match known.len() {
        1 => return Decision::Move(known.remove(0)),
        2.. => return Decision::Ambiguous(known),
        _ => {}
    }
    match (terminal, resume) {
        (Fact::Unknown(reason), _) | (_, Fact::Unknown(reason)) => {
            Decision::Unknown(vec![reason.clone()])
        }
        (Fact::Verified(true), Fact::Verified(None) | Fact::Disproved(_)) => Decision::Terminal,
        (Fact::Verified(true), Fact::Verified(Some(_))) => {
            Decision::Unknown(vec![Reason::new(Cause::UnknownEvidence, Owner::Panel)])
        }
        (_, Fact::Verified(Some(reference))) => Decision::Waiting(reference.clone()),
        _ if rejected.is_empty() => Decision::NoApplicableTransition,
        _ => Decision::Blocked(rejected),
    }
}

/// Verified next projection, the chosen row, and only the effects it authorizes.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Transition {
    pub next: Option<View>,
    pub binding: &'static Binding,
    pub effects: Vec<Effect>,
    pub emitted: Vec<Occurrence>,
    pub evidence: Vec<Reference>,
    pub reason: Option<Reason>,
}

/// Complete transition decision, including legitimate refusals and holds.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Outcome {
    Applied(Box<Transition>),
    Held(Decision<&'static Binding>),
}

#[derive(Clone, Copy)]
enum DisplayMove {
    Fresh,
    Partial,
    Empty,
    Failed,
    Stale,
}

enum Update {
    Keep(Option<Reason>),
    Open,
    Select,
    Resolve,
    Reserve,
    Attach,
    Result(DisplayMove),
    Age,
    Forward,
    Close,
}

enum Qualification {
    Operation(&'static str, Update),
    Unknown(Reason),
    NoMatch,
}

fn refuse(operation: &'static str, cause: Cause, owner: Owner) -> Qualification {
    Qualification::Operation(operation, Update::Keep(Some(Reason::new(cause, owner))))
}

fn keep(operation: &'static str) -> Qualification {
    Qualification::Operation(operation, Update::Keep(None))
}

fn wrong() -> Reason {
    Reason::new(Cause::WrongBinding, Owner::Panel)
}

fn next_revision(rev: Revision) -> Result<Revision, Error> {
    rev.0.checked_add(1).map(Revision).ok_or(Error::Revision)
}

fn belongs(view: &View, grant: Option<&Enrollment>, permission: Permission) -> bool {
    grant.is_some_and(|grant| {
        grant.client == view.client
            && grant.principal == view.principal
            && grant.allows(view.kind, permission)
    })
}

fn exact_read(view: &View, binding: &ReadBinding) -> bool {
    binding.session == view.id
        && binding.selection == view.selection_revision
        && binding.fence == view.fence
        && !binding.plan.required.is_empty()
        && binding.plan.operation.owner == Owner::M50
        && view
            .selection
            .as_ref()
            .is_some_and(|s| s.scope == binding.scope)
}

fn qualifies_source(
    kind: Kind,
    source: &SourceResult,
    view: &View,
    evidence: &Evidence,
) -> Qualification {
    let (unselected, ignored) = match kind {
        Kind::CacheHit => ("ignore_unselected_cache_hit", "ignore_incomplete_cache_hit"),
        Kind::Validated => (
            "ignore_unselected_validation",
            "ignore_incomplete_validation",
        ),
        Kind::Published => (
            "ignore_unselected_publication",
            "ignore_incomplete_publication",
        ),
        Kind::Replayed => ("ignore_unselected_replay", "ignore_incomplete_replay"),
        Kind::Winner => (
            "ignore_unselected_observation",
            "ignore_incomplete_observation",
        ),
        Kind::Failed => ("ignore_unselected_failure", "ignore_old_failure"),
        Kind::Deferred => ("ignore_unselected_deferral", "ignore_old_deferral"),
        _ => return Qualification::NoMatch,
    };
    if matches!(view.phase, Phase::Unselected | Phase::Resolving) {
        return keep(unselected);
    }
    let run = source.run();
    if view.phase != Phase::Fetching
        || !exact_read(view, &run.binding)
        || run.run.owner != Owner::M50
        || view.read.as_ref().and_then(|r| r.attached.as_ref()) != Some(run)
    {
        return keep(ignored);
    }
    match source {
        SourceResult::Observed {
            evidence: reading,
            proof,
        } => {
            let status = classify_reading(reading, proof);
            let operation = match (kind, status) {
                (Kind::CacheHit, Some(DisplayMove::Fresh)) => "show_fresh_cache_hit",
                (Kind::CacheHit, Some(DisplayMove::Empty)) => "show_empty_cache_hit",
                (Kind::Validated, Some(DisplayMove::Fresh)) => "show_fresh_validation",
                (Kind::Validated, Some(DisplayMove::Partial)) => "show_partial_validation",
                (Kind::Validated, Some(DisplayMove::Empty)) => "show_empty_validation",
                (Kind::Published, Some(DisplayMove::Fresh)) => "show_fresh_publication",
                (Kind::Published, Some(DisplayMove::Partial)) => "show_partial_publication",
                (Kind::Published, Some(DisplayMove::Empty)) => "show_empty_publication",
                (Kind::Replayed, Some(DisplayMove::Fresh)) => "show_fresh_replay",
                (Kind::Replayed, Some(DisplayMove::Partial)) => "show_partial_replay",
                (Kind::Replayed, Some(DisplayMove::Empty)) => "show_empty_replay",
                (Kind::Winner, Some(DisplayMove::Fresh)) => "show_fresh_observation",
                (Kind::Winner, Some(DisplayMove::Partial)) => "show_partial_observation",
                (Kind::Winner, Some(DisplayMove::Empty)) => "show_empty_observation",
                _ => return keep(ignored),
            };
            match status {
                Some(status) => Qualification::Operation(operation, Update::Result(status)),
                None => keep(ignored),
            }
        }
        SourceResult::Failed { keys, reason, .. }
            if keys == &run.binding.plan.required && reason.cause == Cause::SourceFailed =>
        {
            failure(view, evidence, "show_stale_failure", "show_failed_failure")
        }
        SourceResult::Deferred { reason, .. } if reason.cause == Cause::Deferred => failure(
            view,
            evidence,
            "show_stale_deferral",
            "show_failed_deferral",
        ),
        SourceResult::Failed { .. } | SourceResult::Deferred { .. } => keep(ignored),
    }
}

#[implements("FR-1620-AC-4")]
fn classify_reading(reading: &Reading, proof: &ReadingProof) -> Option<DisplayMove> {
    let qualified = match proof {
        ReadingProof::Cache {
            generation,
            current_hit,
        } => *current_hit && generation.owner == Owner::M51 && reading.id.owner == Owner::M51,
        ReadingProof::Validation { settled_projection } => {
            settled_projection == &reading.id && reading.id.owner == Owner::M50
        }
        ReadingProof::Publication { settled_projection } => {
            settled_projection.as_ref() == Some(&reading.id) && reading.id.owner == Owner::M51
        }
        ReadingProof::Replay {
            projection,
            scope,
            from,
            through,
        } => {
            projection == &reading.id
                && reading.id.owner == Owner::M55
                && scope == &reading.run.binding.scope
                && from <= through
        }
        ReadingProof::Winner { observation } => {
            observation.as_ref() == Some(&reading.id) && reading.id.owner == Owner::M56
        }
    };
    if !qualified
        || !reading.current
        || reading
            .child
            .as_ref()
            .is_some_and(|child| !reading.run.children.contains(child))
    {
        return None;
    }
    let keys: BTreeSet<_> = reading
        .slices
        .iter()
        .map(|slice| slice.key.clone())
        .collect();
    if keys != reading.run.binding.plan.required || keys.len() != reading.slices.len() {
        return None;
    }
    let reads = reading
        .slices
        .iter()
        .filter(|s| matches!(s.disposition, Slice::Read { .. }))
        .count();
    if reads == 0 {
        return None;
    }
    if reads < keys.len() {
        return Some(DisplayMove::Partial);
    }
    let has_rows = reading
        .slices
        .iter()
        .any(|s| matches!(&s.disposition, Slice::Read { rows, .. } if !rows.is_empty()));
    Some(if has_rows {
        DisplayMove::Fresh
    } else {
        DisplayMove::Empty
    })
}

fn failure(
    view: &View,
    evidence: &Evidence,
    stale: &'static str,
    failed: &'static str,
) -> Qualification {
    let prior = view.last_good.as_ref().is_some_and(|r| {
        view.selection
            .as_ref()
            .is_some_and(|s| s.scope == r.run.binding.scope)
    });
    match (&evidence.fallback, prior) {
        (Fact::Verified(()), true) => {
            Qualification::Operation(stale, Update::Result(DisplayMove::Stale))
        }
        (Fact::Unknown(reason), true) => Qualification::Unknown(reason.clone()),
        _ => Qualification::Operation(failed, Update::Result(DisplayMove::Failed)),
    }
}

fn aging(view: &View, event: &Event, valid: bool) -> Qualification {
    let (stale, remember, ignore) = match event.body.kind() {
        Kind::Age => ("stale_age", "remember_aged_age", "ignore_aging_age"),
        Kind::MeasurementExpired => (
            "stale_series",
            "remember_aged_series",
            "ignore_aging_series",
        ),
        Kind::CacheInvalidated => ("stale_cache", "remember_aged_cache", "ignore_aging_cache"),
        Kind::JournalAppended => (
            "stale_journal",
            "remember_aged_journal",
            "ignore_aging_journal",
        ),
        _ => return Qualification::NoMatch,
    };
    if !valid || event.subject_revision != view.selection_revision {
        return keep(ignore);
    }
    let operation = if matches!(view.phase, Phase::Fresh | Phase::Partial) {
        stale
    } else {
        remember
    };
    Qualification::Operation(operation, Update::Age)
}

fn invalidates(view: &View, reading: &Reference, change: &Invalidation) -> bool {
    let Some(shown) = &view.displayed else {
        return false;
    };
    shown.evidence.id == *reading
        && shown
            .evidence
            .slices
            .iter()
            .any(|slice| match &slice.disposition {
                Slice::Gap { .. } => false,
                Slice::Read { dependencies, .. } => {
                    dependencies
                        .iter()
                        .any(|dependency| match (dependency, change) {
                            (
                                Dependency::Series {
                                    series,
                                    sample_millis,
                                },
                                Invalidation::Series {
                                    series: actual,
                                    sample_millis: prior,
                                },
                            ) => series == actual && sample_millis == prior,
                            (
                                Dependency::Cache {
                                    entity,
                                    key,
                                    generation,
                                },
                                Invalidation::Cache {
                                    entity: actual,
                                    key: actual_key,
                                    previous,
                                    successor,
                                },
                            ) => {
                                entity == actual
                                    && key == actual_key
                                    && generation == previous
                                    && successor.owner == previous.owner
                                    && successor.revision > previous.revision
                            }
                            (
                                Dependency::Journal {
                                    subject,
                                    model,
                                    observed_through,
                                },
                                Invalidation::Journal {
                                    original,
                                    subject: actual,
                                    model: actual_model,
                                    sequence,
                                },
                            ) => {
                                original.owner == Owner::M55
                                    && subject == actual
                                    && model == actual_model
                                    && sequence > observed_through
                            }
                            _ => false,
                        })
                }
            })
}

fn authorize(
    view: Option<&View>,
    event: &Event,
    evidence: &Evidence,
    policy: &Policy,
) -> Qualification {
    use Qualification::Operation as Op;
    let grant = evidence.current_enrollment.as_ref();
    let allowed = match &evidence.authorization {
        Fact::Verified(()) => true,
        Fact::Disproved(_) => false,
        Fact::Unknown(reason) => return Qualification::Unknown(reason.clone()),
    };
    if let Body::Open {
        enrollment, kind, ..
    } = &event.body
    {
        return if view.is_none()
            && allowed
            && grant == Some(enrollment)
            && enrollment.allows(*kind, Permission::Open)
        {
            Op("open_view", Update::Open)
        } else {
            refuse("refuse_open", Cause::Forbidden, Owner::Panel)
        };
    }
    let Some(view) = view else {
        return Qualification::NoMatch;
    };
    match &event.body {
        Body::Open { .. } => Qualification::NoMatch,
        Body::Select { source, reset, .. } => {
            let eligible = *reset
                || view.selection.as_ref().is_none_or(|s| source <= &s.source)
                    && view.pending.as_ref().is_none_or(|s| source <= &s.source);
            if allowed
                && eligible
                && belongs(view, grant, Permission::Select)
                && next_revision(view.selection_revision).ok() == Some(event.subject_revision)
            {
                Op("request_selection", Update::Select)
            } else {
                refuse("refuse_selection", Cause::Forbidden, Owner::Panel)
            }
        }
        Body::Resolution {
            cause,
            principal,
            result,
        } => {
            let bound = allowed
                && belongs(view, grant, Permission::Select)
                && principal == &view.principal
                && event.subject_revision == view.selection_revision
                && view.pending.as_ref().is_some_and(|p| &p.request == cause);
            if !bound {
                return keep("ignore_resolution");
            }
            let operation = match result {
                Resolution::Resolved { selection }
                    if selection.scope.program.owner == Owner::M03
                        && selection.scope.subject.owner == Owner::M03
                        && !selection.provenance.is_empty()
                        && view.pending.as_ref().is_some_and(|pending| {
                            pending.source == selection.source
                                && match &pending.choice {
                                    Choice::Default => true,
                                    Choice::Identity { kind, subject } => {
                                        selection.scope.kind == *kind
                                            && selection.scope.subject == *subject
                                    }
                                }
                        }) =>
                {
                    "select_scope"
                }
                Resolution::Resolved { .. } => return keep("ignore_resolution"),
                Resolution::Unresolved { .. } => "show_unresolved",
                Resolution::Unknown { .. } => "show_resolution_unknown",
            };
            Op(operation, Update::Resolve)
        }
        Body::Request { binding, due } => {
            let (reserve, join, denied, operator) = if let Some(deadline) = due {
                (
                    "reserve_due_refresh",
                    "join_due_refresh",
                    "ignore_due_refresh",
                    clock::due(
                        view.refresh.as_ref(),
                        deadline,
                        policy.refresh.as_ref(),
                        evidence.now.as_ref(),
                    ),
                )
            } else {
                (
                    "reserve_explicit_read",
                    "join_explicit_read",
                    "refuse_explicit_read",
                    belongs(view, grant, Permission::Read),
                )
            };
            if !operator
                || !allowed
                || !exact_read(view, binding)
                || event.subject_revision != view.selection_revision
            {
                refuse(denied, Cause::WrongBinding, Owner::M50)
            } else if let Some(r) = &view.read {
                if r.binding == **binding {
                    keep(join)
                } else {
                    refuse(denied, Cause::Busy, Owner::M50)
                }
            } else {
                Op(reserve, Update::Reserve)
            }
        }
        Body::Attach { .. } if view.selection.is_none() => keep("read_without_selection"),
        Body::Attach { run } => {
            if !allowed
                || !exact_read(view, &run.binding)
                || event.subject_revision != view.selection_revision
                || run.run.owner != Owner::M50
            {
                return keep("refuse_read");
            }
            match &view.read {
                Some(r) if r.binding == run.binding && r.attached.is_none() => {
                    Op("attach_read", Update::Attach)
                }
                Some(r) if r.attached.as_ref() == Some(run) => keep("join_read"),
                _ => keep("refuse_read"),
            }
        }
        Body::Source { result } => {
            if allowed && event.subject_revision == result.run().binding.selection {
                qualifies_source(event.body.kind(), result, view, evidence)
            } else {
                Qualification::Unknown(wrong())
            }
        }
        Body::Age { deadline } => aging(
            view,
            event,
            allowed
                && clock::due(
                    view.age.as_ref(),
                    deadline,
                    policy.age.as_ref(),
                    evidence.now.as_ref(),
                )
                && view
                    .displayed
                    .as_ref()
                    .is_some_and(|shown| deadline.reading.as_ref() == Some(&shown.evidence.id)),
        ),
        Body::Invalidate { reading, change } => {
            aging(view, event, allowed && invalidates(view, reading, change))
        }
        Body::Command {
            command,
            fence,
            principal,
            ..
        } => {
            let permission = match command {
                Command::Message { .. } => Permission::Message,
                Command::Answer { .. } => Permission::Answer,
            };
            if allowed
                && *fence == view.fence
                && event.subject_revision == view.selection_revision
                && *principal == view.principal
                && command.target().owner == command.owner()
                && belongs(view, grant, permission)
            {
                Op("submit_command", Update::Forward)
            } else {
                refuse("refuse_command", Cause::Forbidden, command.owner())
            }
        }
        Body::Close { fence } => {
            if allowed && belongs(view, grant, Permission::Close) && *fence == view.fence {
                Op("close_view", Update::Close)
            } else {
                keep("ignore_close")
            }
        }
        Body::Idle {
            deadline,
            last_contact,
        } => {
            if allowed
                && Some(last_contact) == view.last_contact.as_ref()
                && deadline.revision == view.contact_revision
                && clock::due(
                    view.idle.as_ref(),
                    deadline,
                    policy.idle.as_ref(),
                    evidence.now.as_ref(),
                )
            {
                Op("expire_view", Update::Close)
            } else {
                keep("ignore_idle")
            }
        }
    }
}

/// Evaluate the original event at an immutable evidence cut, without performing effects.
#[implements("FR-1620-AC-1")]
#[implements("FR-1620-AC-2")]
#[implements("FR-1620-AC-3")]
#[implements("FR-1620-AC-5")]
#[implements("FR-1620-AC-6")]
#[implements("FR-1620-AC-7")]
pub fn transition(
    view: Option<&View>,
    event: &Event,
    evidence: &Evidence,
    policy: &Policy,
) -> Result<Outcome, Error> {
    let kind = event.body.kind();
    let phase = view.map_or(Phase::Unselected, |v| v.phase);
    let rows = bindings()?
        .iter()
        .filter(|row| row.source == phase && row.actor == kind.actor() && row.event == kind);
    let auth = match &evidence.authority {
        Fact::Verified(proof)
            if proof.owner == kind.owner()
                && event.original.owner == kind.owner()
                && event.version == kind.version()
                && event.model == MODEL_REVISION
                && view.is_none_or(|v| v.id == event.subject) =>
        {
            Some(proof)
        }
        _ => None,
    };
    let qualification = if auth.is_some() {
        authorize(view, event, evidence, policy)
    } else {
        Qualification::Unknown(match &evidence.authority {
            Fact::Unknown(reason) | Fact::Disproved(reason) => reason.clone(),
            _ => wrong(),
        })
    };
    let decision = select(
        rows.map(|row| {
            let truth = match &qualification {
                Qualification::Operation(name, _) if row.operation == *name => Truth::Yes,
                Qualification::Unknown(reason) => Truth::Unknown(reason.clone()),
                _ => Truth::No,
            };
            (row, truth)
        })
        .collect(),
        &evidence.terminal,
        &evidence.resume,
    );
    match (decision, qualification, auth) {
        (Decision::Move(row), Qualification::Operation(_, update), Some(proof)) => {
            apply(view, event, evidence, policy, row, update, proof)
        }
        (decision, _, _) => Ok(Outcome::Held(decision)),
    }
}

fn apply(
    view: Option<&View>,
    event: &Event,
    evidence: &Evidence,
    policy: &Policy,
    row: &'static Binding,
    update: Update,
    proof: &Reference,
) -> Result<Outcome, Error> {
    let mut effects = Vec::new();
    let mut next = view.cloned();
    let mut reason = None;
    match update {
        Update::Keep(why) => reason = why,
        Update::Open => {
            let Body::Open {
                enrollment,
                kind,
                slot,
                ..
            } = &event.body
            else {
                return Err(Error::Payload);
            };
            next = Some(View {
                id: event.subject,
                kind: *kind,
                slot: slot.clone(),
                client: enrollment.client.clone(),
                principal: enrollment.principal.clone(),
                phase: Phase::Unselected,
                revision: Revision(1),
                selection_revision: Revision(0),
                fence: Revision(0),
                pending: None,
                selection: None,
                read: None,
                displayed: None,
                last_good: None,
                reason: None,
                age: None,
                refresh: None,
                idle: None,
                last_contact: None,
                contact_revision: Revision(0),
            });
            contact(
                next.as_mut().ok_or(Error::Payload)?,
                event,
                evidence,
                policy,
            )?;
        }
        update => {
            let v = next.as_mut().ok_or(Error::Payload)?;
            v.phase = row.destination;
            v.revision = next_revision(v.revision)?;
            match (update, &event.body) {
                (Update::Select, Body::Select { choice, source, .. }) => {
                    v.selection_revision = next_revision(v.selection_revision)?;
                    v.fence = next_revision(v.fence)?;
                    v.pending = Some(PendingSelection {
                        request: event.original,
                        choice: choice.clone(),
                        source: *source,
                        revision: v.selection_revision,
                    });
                    v.selection = None;
                    v.read = None;
                    v.displayed = None;
                    v.last_good = None;
                    v.age = None;
                    v.refresh = None;
                    v.reason = None;
                    contact(v, event, evidence, policy)?;
                }
                (Update::Resolve, Body::Resolution { result, .. }) => {
                    v.pending = None;
                    match result {
                        Resolution::Resolved { selection } => {
                            v.selection = Some(selection.clone());
                            v.refresh = clock::arm(
                                clock::ClockKind::Refresh,
                                v.id,
                                v.selection_revision,
                                None,
                                policy.refresh.as_ref(),
                                evidence.now.as_ref(),
                                event.original.id,
                            );
                        }
                        Resolution::Unresolved { reason: why }
                        | Resolution::Unknown { reason: why } => v.reason = Some(why.clone()),
                    }
                }
                (Update::Reserve, Body::Request { binding, .. }) => {
                    v.read = Some(ReadReservation {
                        original: event.original,
                        binding: (**binding).clone(),
                        attached: None,
                    });
                    effects.push(Effect::RequestSharedRead {
                        original: event.original,
                        binding: (**binding).clone(),
                    });
                    if event.body.kind() == Kind::Read {
                        contact(v, event, evidence, policy)?;
                    }
                }
                (Update::Attach, Body::Attach { run }) => {
                    v.read.as_mut().ok_or(Error::Payload)?.attached = Some((**run).clone())
                }
                (Update::Result(status), Body::Source { result }) => {
                    install(v, result, status, event, policy)?
                }
                (Update::Age, Body::Age { .. } | Body::Invalidate { .. }) => {
                    if let Some(shown) = &mut v.displayed {
                        shown.aged = true;
                    }
                    if event.body.kind() == Kind::Age {
                        v.age = None;
                    }
                    v.reason = Some(Reason::new(
                        if event.body.kind() == Kind::Age {
                            Cause::Aged
                        } else {
                            Cause::Invalidated
                        },
                        event.original.owner,
                    ));
                }
                (
                    Update::Forward,
                    Body::Command {
                        lookup, command, ..
                    },
                ) => {
                    effects.push(Effect::ForwardOwnerCommand {
                        original: event.original,
                        view: v.id,
                        fence: v.fence,
                        principal: v.principal.clone(),
                        lookup: *lookup,
                        command: command.clone(),
                    });
                    contact(v, event, evidence, policy)?;
                }
                (Update::Close, Body::Idle { .. } | Body::Close { .. }) => {
                    v.fence = next_revision(v.fence)?;
                    v.pending = None;
                    v.read = None;
                    v.selection = None;
                    v.displayed = None;
                    v.last_good = None;
                    v.age = None;
                    v.idle = None;
                    v.refresh = None;
                    v.reason = Some(Reason::new(Cause::Closed, Owner::Panel));
                }
                _ => return Err(Error::Payload),
            }
        }
    }
    if let (
        Some(v),
        Body::Request {
            due: Some(deadline),
            ..
        },
    ) = (&mut next, &event.body)
        && clock::due(
            v.refresh.as_ref(),
            deadline,
            policy.refresh.as_ref(),
            evidence.now.as_ref(),
        )
        && (matches!(
            row.operation.as_str(),
            "reserve_due_refresh" | "join_due_refresh"
        ) || matches!(
            reason.as_ref(),
            Some(Reason {
                cause: Cause::Busy,
                ..
            })
        ))
    {
        // The original due's disposition advances the clock independently of owner receipt.
        if row.operation != "reserve_due_refresh" {
            v.revision = next_revision(v.revision)?;
        }
        v.refresh = clock::arm(
            clock::ClockKind::Refresh,
            v.id,
            v.selection_revision,
            None,
            policy.refresh.as_ref(),
            evidence.now.as_ref(),
            event.original.id,
        );
    }
    let permissions: Vec<_> = effects
        .iter()
        .map(|e| match e {
            Effect::RequestSharedRead { .. } => REQUEST,
            Effect::ForwardOwnerCommand { .. } => COMMAND,
        })
        .collect();
    if permissions != row.effects {
        return Err(bad("unpermitted effect"));
    }
    Ok(Outcome::Applied(Box::new(Transition {
        next,
        binding: row,
        effects,
        emitted: Vec::new(),
        evidence: vec![proof.clone()],
        reason,
    })))
}

fn contact(v: &mut View, event: &Event, evidence: &Evidence, policy: &Policy) -> Result<(), Error> {
    v.contact_revision = next_revision(v.contact_revision)?;
    v.last_contact.clone_from(&evidence.now);
    v.idle = clock::arm(
        clock::ClockKind::Idle,
        v.id,
        v.contact_revision,
        None,
        policy.idle.as_ref(),
        v.last_contact.as_ref(),
        event.original.id,
    );
    Ok(())
}

fn install(
    view: &mut View,
    source: &SourceResult,
    status: DisplayMove,
    event: &Event,
    policy: &Policy,
) -> Result<(), Error> {
    view.read = None;
    match (source, status) {
        (
            SourceResult::Observed { evidence, .. },
            DisplayMove::Fresh | DisplayMove::Partial | DisplayMove::Empty,
        ) => {
            view.displayed = Some(Displayed {
                evidence: (**evidence).clone(),
                aged: false,
            });
            view.reason = None;
            if matches!(status, DisplayMove::Empty) {
                view.age = None;
            } else {
                view.last_good = Some((**evidence).clone());
                view.age = clock::arm(
                    clock::ClockKind::Age,
                    view.id,
                    view.selection_revision,
                    Some(evidence.id.clone()),
                    policy.age.as_ref(),
                    Some(&evidence.sample),
                    event.original.id,
                );
            }
        }
        (
            SourceResult::Failed { reason, .. } | SourceResult::Deferred { reason, .. },
            DisplayMove::Stale | DisplayMove::Failed,
        ) => {
            view.reason = Some(reason.clone());
            view.displayed = if matches!(status, DisplayMove::Stale) {
                view.last_good.clone().map(|evidence| Displayed {
                    evidence,
                    aged: true,
                })
            } else {
                None
            };
            if view.displayed.as_ref().is_none_or(|reading| {
                view.age
                    .as_ref()
                    .is_none_or(|deadline| deadline.reading.as_ref() != Some(&reading.evidence.id))
            }) {
                view.age = None;
            }
        }
        _ => return Err(Error::Payload),
    }
    Ok(())
}
