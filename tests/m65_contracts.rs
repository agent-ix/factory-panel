// SPDX-License-Identifier: MIT
use std::collections::{BTreeMap, BTreeSet};

use factory_panel::m65::{
    clock,
    evidence::*,
    model::*,
    transition::{Decision, Outcome, Transition, Truth, select, transition},
};
use ix_trace_rs::trace;
use uuid::Uuid;

fn reference(owner: Owner, id: &str) -> Reference {
    Reference {
        owner,
        id: id.into(),
        revision: Revision(1),
    }
}
fn time(ms: u64) -> Time {
    Time {
        domain: reference(Owner::Panel, "clock"),
        milliseconds: ms,
    }
}
fn policy() -> Policy {
    let declare = |id| {
        Some(ClockRule {
            policy: reference(Owner::Panel, id),
            domain: time(0).domain,
            milliseconds: 10.try_into().unwrap(),
        })
    };
    Policy {
        age: declare("age"),
        refresh: declare("refresh"),
        idle: declare("idle"),
    }
}
fn enrollment() -> Enrollment {
    Enrollment {
        client: reference(Owner::Panel, "enrolled"),
        principal: reference(Owner::Panel, "operator"),
        views: BTreeMap::from([(
            ViewKind::Scope,
            BTreeSet::from([
                Permission::Open,
                Permission::Read,
                Permission::Select,
                Permission::Close,
                Permission::Message,
                Permission::Answer,
            ]),
        )]),
    }
}
fn event(view: ViewId, rev: u64, body: Body) -> Event {
    Event {
        original: Occurrence {
            owner: body.kind().owner(),
            id: Uuid::new_v4(),
        },
        model: MODEL_REVISION.into(),
        version: body.kind().version(),
        subject: view,
        subject_revision: Revision(rev),
        body,
    }
}
fn evidence(event: &Event) -> Evidence {
    Evidence {
        authority: Fact::Verified(reference(event.original.owner, "witness")),
        current_enrollment: Some(enrollment()),
        authorization: Fact::Verified(()),
        now: Some(time(100)),
        fallback: Fact::Verified(()),
        resume: Fact::Verified(None),
        terminal: Fact::Verified(false),
    }
}
fn apply(view: Option<&View>, event: &Event, evidence: &Evidence) -> Transition {
    match transition(view, event, evidence, &policy()).unwrap() {
        Outcome::Applied(step) => *step,
        Outcome::Held(why) => panic!(
            "expected qualified move for {:?}: {why:?}",
            event.body.kind()
        ),
    }
}
fn selected() -> View {
    let id = ViewId(Uuid::new_v4());
    let open = event(
        id,
        0,
        Body::Open {
            enrollment: enrollment(),
            kind: ViewKind::Scope,
            slot: "pane".into(),
            hint: Some(Choice::Default),
        },
    );
    let view = apply(None, &open, &evidence(&open)).next.unwrap();
    assert_eq!(view.phase, Phase::Unselected);
    assert!(view.selection.is_none() && view.idle.is_some());
    let select_event = event(
        id,
        1,
        Body::Select {
            choice: Choice::Default,
            source: SelectionSource::Default,
            reset: false,
        },
    );
    let resolving = apply(Some(&view), &select_event, &evidence(&select_event))
        .next
        .unwrap();
    let scope = Scope {
        program: reference(Owner::M03, "program"),
        kind: ScopeKind::Project,
        subject: reference(Owner::M03, "project"),
        label: "Project".into(),
        teams: BTreeSet::new(),
        hosts: BTreeSet::new(),
    };
    let resolution = |cause| {
        event(
            id,
            1,
            Body::Resolution {
                cause,
                principal: enrollment().principal,
                result: Resolution::Resolved {
                    selection: Selection {
                        scope: scope.clone(),
                        source: SelectionSource::Default,
                        provenance: vec![reference(Owner::M03, "proof")],
                    },
                },
            },
        )
    };
    let late = resolution(open.original);
    assert_eq!(
        apply(Some(&resolving), &late, &evidence(&late)).next,
        Some(resolving.clone())
    );
    let valid = resolution(select_event.original);
    apply(Some(&resolving), &valid, &evidence(&valid))
        .next
        .unwrap()
}
fn attach(view: &View) -> (View, AttachedRun) {
    let binding = ReadBinding {
        session: view.id,
        selection: view.selection_revision,
        fence: view.fence,
        attempt: AttemptId(Uuid::new_v4()),
        lookup: LookupKey(Uuid::new_v4()),
        scope: view.selection.as_ref().unwrap().scope.clone(),
        plan: ReadPlan {
            operation: reference(Owner::M50, "read"),
            caller_class: "panel".into(),
            budget: reference(Owner::M50, "budget"),
            required: BTreeSet::from([reference(Owner::M51, "key")]),
        },
    };
    let run = AttachedRun {
        binding: binding.clone(),
        run: reference(Owner::M50, "run"),
        children: BTreeSet::new(),
    };
    let attach_event = event(
        view.id,
        view.selection_revision.0,
        Body::Attach {
            run: Box::new(run.clone()),
        },
    );
    assert_eq!(
        apply(Some(view), &attach_event, &evidence(&attach_event)).next,
        Some(view.clone()),
        "E222 has no right to create a reservation"
    );
    let request = event(
        view.id,
        view.selection_revision.0,
        Body::Request {
            binding: Box::new(binding.clone()),
            due: None,
        },
    );
    let reserved = apply(Some(view), &request, &evidence(&request));
    assert_eq!(
        reserved.effects,
        vec![Effect::RequestSharedRead {
            original: request.original,
            binding
        }]
    );
    let reserved = reserved.next.unwrap();
    assert_eq!(reserved.phase, view.phase);
    assert!(
        apply(Some(&reserved), &request, &evidence(&request))
            .effects
            .is_empty()
    );
    let attached = apply(Some(&reserved), &attach_event, &evidence(&attach_event));
    assert_eq!(attached.binding.operation, "attach_read");
    assert!(attached.effects.is_empty());
    (attached.next.unwrap(), run)
}
fn cache_result(run: AttachedRun, rows: Vec<Row>) -> Event {
    let key = reference(Owner::M51, "key");
    let generation = reference(Owner::M51, "generation");
    let evidence = Reading {
        id: reference(Owner::M51, "observation"),
        sample: time(98),
        child: None,
        current: true,
        slices: vec![CoveredKey {
            key: key.clone(),
            disposition: Slice::Read {
                rows,
                sample: time(98),
                dependencies: BTreeSet::from([Dependency::Cache {
                    entity: reference(Owner::M51, "entity"),
                    key,
                    generation: generation.clone(),
                }]),
            },
        }],
        run,
    };
    event(
        evidence.run.binding.session,
        evidence.run.binding.selection.0,
        Body::Source {
            result: Box::new(SourceResult::Observed {
                evidence: Box::new(evidence),
                proof: ReadingProof::Cache {
                    generation,
                    current_hit: true,
                },
            }),
        },
    )
}

#[test]
#[trace("FR-1620-AC-1")]
#[trace("FR-1620-AC-2")]
fn scope_authority_holds_unknown_precedence_and_ignores_a_stale_original() {
    let _ = selected();
    let unavailable = Reason::new(Cause::UnknownEvidence, Owner::M16);
    let result = Candidates {
        explicit: Fact::Verified(Candidate::Absent),
        lead: Fact::Unknown(unavailable.clone()),
        default: Fact::Verified(Candidate::Absent),
    };
    assert_eq!(result.winner(), Fact::Unknown(unavailable));
}

#[test]
#[trace("FR-1620-AC-3")]
#[trace("FR-1620-AC-4")]
#[trace("FR-1620-AC-5")]
fn expired_or_failed_data_never_becomes_current_emptiness() {
    let (view, run) = attach(&selected());
    let result = cache_result(run, Vec::new());
    let empty = apply(Some(&view), &result, &evidence(&result))
        .next
        .unwrap();
    assert_eq!(empty.phase, Phase::NoData);
    assert!(empty.age.is_none());
    let expired = event(
        empty.id,
        empty.selection_revision.0,
        Body::Invalidate {
            reading: reference(Owner::M51, "observation"),
            change: Invalidation::Cache {
                entity: reference(Owner::M51, "entity"),
                key: reference(Owner::M51, "key"),
                previous: reference(Owner::M51, "generation"),
                successor: Reference {
                    revision: Revision(2),
                    ..reference(Owner::M51, "generation")
                },
            },
        },
    );
    let aged = apply(Some(&empty), &expired, &evidence(&expired));
    assert!(aged.effects.is_empty());
    let aged = aged.next.unwrap();
    assert_eq!(aged.phase, Phase::NoData);
    assert!(aged.displayed.unwrap().aged);
    let (fresh_input, run) = attach(&selected());
    let deferred = event(
        fresh_input.id,
        1,
        Body::Source {
            result: Box::new(SourceResult::Deferred {
                run,
                reason: Reason::new(Cause::Deferred, Owner::M50),
            }),
        },
    );
    let failed = apply(Some(&fresh_input), &deferred, &evidence(&deferred))
        .next
        .unwrap();
    assert_eq!(failed.phase, Phase::Failed);
    assert!(failed.displayed.is_none());
    assert_eq!(failed.reason.unwrap().cause, Cause::Deferred);
}

#[test]
#[trace("FR-1620-AC-5")]
#[trace("FR-1620-AC-6")]
#[trace("FR-1620-AC-7")]
fn exact_configured_age_and_close_apply_with_no_read_or_cancel_effect() {
    let (view, run) = attach(&selected());
    let result = cache_result(
        run,
        vec![Row {
            label: "Progress".into(),
            value: "1".into(),
            detail: None,
            action: None,
        }],
    );
    let fresh = apply(Some(&view), &result, &evidence(&result))
        .next
        .unwrap();
    let deadline = fresh.age.clone().unwrap();
    let due = event(fresh.id, 1, Body::Age { deadline });
    let early = apply(Some(&fresh), &due, &evidence(&due));
    assert_eq!(early.next, Some(fresh.clone()));
    let mut later = evidence(&due);
    later.now = Some(time(111));
    assert_eq!(clock::age(&time(114), later.now.as_ref()), None);
    let stale = apply(Some(&fresh), &due, &later);
    assert_eq!(stale.binding.operation, "stale_age");
    assert!(stale.effects.is_empty());
    let stale = stale.next.unwrap();
    assert!(stale.age.is_none() && stale.displayed.as_ref().unwrap().aged);
    let close = event(stale.id, 1, Body::Close { fence: stale.fence });
    let terminal = apply(Some(&stale), &close, &evidence(&close));
    assert_eq!(terminal.next.unwrap().phase, Phase::Closed);
    assert!(terminal.effects.is_empty());
}

#[test]
#[trace("FR-1620-AC-7")]
fn unknown_precedes_true_and_false_applicable_rows_remain_distinct() {
    let no_wait = Fact::Verified(None);
    let nonterminal = Fact::Verified(false);
    let missing = Reason::new(Cause::UnknownEvidence, Owner::Panel);
    assert_eq!(
        select(
            vec![(1, Truth::Yes), (2, Truth::Unknown(missing.clone()))],
            &nonterminal,
            &no_wait
        ),
        Decision::Unknown(vec![missing])
    );
    assert_eq!(
        select(
            vec![(1, Truth::Yes), (2, Truth::Yes)],
            &nonterminal,
            &no_wait
        ),
        Decision::Ambiguous(vec![1, 2])
    );
    assert_eq!(
        select(vec![(1, Truth::No)], &nonterminal, &no_wait),
        Decision::Blocked(vec![1])
    );
    assert_eq!(
        select::<u8>(vec![], &nonterminal, &no_wait),
        Decision::NoApplicableTransition
    );
    assert_eq!(
        select::<u8>(vec![], &Fact::Verified(true), &no_wait),
        Decision::Terminal
    );
    let resume = reference(Owner::Panel, "resume");
    assert_eq!(
        select::<u8>(vec![], &nonterminal, &Fact::Verified(Some(resume.clone()))),
        Decision::Waiting(resume)
    );
}
