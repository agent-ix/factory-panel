// SPDX-License-Identifier: MIT
use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::{Arc, Mutex};

use factory_panel::application::Application;
use factory_panel::m65::{evidence::*, model::*};
use factory_panel::owners::*;
use factory_panel::wire::*;
use ix_trace_rs::trace;
use tempfile::tempdir;
use uuid::Uuid;

fn r(owner: Owner, id: &str) -> Reference {
    Reference {
        owner,
        id: id.into(),
        revision: Revision(1),
    }
}
fn op_peer() -> Peer {
    Peer {
        uid: 10001,
        process: Some(9001),
    }
}
fn registry() -> Enrollment {
    Enrollment {
        client: r(Owner::Panel, "client"),
        principal: r(Owner::Panel, "principal"),
        views: BTreeMap::from([(
            ViewKind::Scope,
            BTreeSet::from([
                Permission::Open,
                Permission::Project,
                Permission::Select,
                Permission::Read,
                Permission::Close,
                Permission::Message,
                Permission::Answer,
            ]),
        )]),
    }
}
fn selection() -> Selection {
    Selection {
        scope: Scope {
            program: r(Owner::M03, "P"),
            kind: ScopeKind::Project,
            subject: r(Owner::M03, "Project"),
            label: "Project".into(),
            teams: BTreeSet::new(),
            hosts: BTreeSet::new(),
        },
        source: SelectionSource::Default,
        provenance: vec![r(Owner::M03, "scope-proof")],
    }
}
fn clock(ms: u64) -> Time {
    Time {
        domain: r(Owner::Panel, "domain"),
        milliseconds: ms,
    }
}

#[derive(Default)]
struct OwnerFixture {
    live: Mutex<bool>,
    clock: Mutex<u64>,
    sent: Mutex<Vec<Effect>>,
    arrivals: Mutex<Vec<Event>>,
    receipts: Mutex<BTreeMap<LookupKey, Readback>>,
}
impl Owners for OwnerFixture {
    fn attest(&self, invocation: Invocation, request: &Request) -> Fact<Attestation> {
        if invocation.peer != op_peer() || !*self.live.lock().unwrap() {
            return Fact::Disproved(Reason::new(Cause::Forbidden, Owner::Panel));
        }
        Fact::Verified(Attestation {
            invocation,
            generation: r(Owner::Panel, "fixture-invocation"),
            request: request.clone(),
            enrollment: registry(),
            model: MODEL_REVISION.into(),
        })
    }
    fn enrollment(&self, client: &Reference, principal: &Reference) -> Fact<Enrollment> {
        let known = registry();
        if *self.live.lock().unwrap() && client == &known.client && principal == &known.principal {
            Fact::Verified(known)
        } else {
            Fact::Disproved(Reason::new(Cause::Forbidden, Owner::Panel))
        }
    }
    fn projection(&self, _view: &View) -> Fact<()> {
        Fact::Verified(())
    }
    fn candidates(&self, _view: &View, _intent: &SelectionIntent) -> Fact<Candidates> {
        Fact::Verified(Candidates {
            explicit: Fact::Verified(Candidate::Absent),
            lead: Fact::Verified(Candidate::Absent),
            default: Fact::Verified(Candidate::Available {
                choice: Choice::Default,
                selection: selection(),
            }),
        })
    }
    fn resolve(&self, _view: &View, pending: &PendingSelection) -> Fact<Resolution> {
        assert_eq!(pending.request.owner, Owner::Panel);
        Fact::Verified(Resolution::Resolved {
            selection: selection(),
        })
    }
    fn plan(&self, _view: &View) -> Fact<ReadPlan> {
        Fact::Verified(ReadPlan {
            operation: r(Owner::M50, "composed-view"),
            caller_class: "enrolled-view".into(),
            budget: r(Owner::M50, "budget"),
            required: BTreeSet::from([r(Owner::M51, "required")]),
        })
    }
    fn permit_command(&self, _view: &View, command: &Command) -> Fact<()> {
        assert_eq!(command.owner(), command.target().owner);
        Fact::Verified(())
    }
    fn permit_dispatch(&self, _view: &View, _effect: &Effect) -> Fact<()> {
        Fact::Verified(())
    }
    fn handoff(&self, effect: &Effect) -> Handoff {
        self.sent.lock().unwrap().push(effect.clone());
        Handoff::Unknown
    }
    fn readback(&self, effect: &Effect) -> Fact<Option<Readback>> {
        Fact::Verified(self.receipts.lock().unwrap().get(&effect.lookup()).cloned())
    }
    fn source_events(&self, _view: &View) -> Vec<Event> {
        std::mem::take(&mut *self.arrivals.lock().unwrap())
    }
    fn verify_source(&self, _view: &View, event: &Event) -> Fact<Reference> {
        Fact::Verified(r(event.body.kind().owner(), "direct-fixture-readback"))
    }
    fn now(&self) -> Option<Time> {
        Some(clock(*self.clock.lock().unwrap()))
    }
    fn clocks(&self, _view: &View) -> Policy {
        Policy {
            refresh: Some(ClockRule {
                policy: r(Owner::Panel, "refresh"),
                domain: clock(0).domain,
                milliseconds: 100.try_into().unwrap(),
            }),
            ..Policy::default()
        }
    }
}
fn app(db: &Path, owners: &Arc<OwnerFixture>) -> Application {
    Application::open(db, owners.clone()).unwrap()
}
fn call(app: &mut Application, input: Call) -> Answer {
    app.request(
        Invocation {
            peer: op_peer(),
            challenge: Uuid::new_v4(),
        },
        Request {
            version: PROTOCOL,
            request_id: Uuid::new_v4(),
            input,
        },
    )
    .answer
}
fn record(answer: Answer) -> ActionRecord {
    match answer {
        Answer::Action { action } => action,
        other => panic!("expected action: {other:?}"),
    }
}
fn submit(app: &mut Application, action: Action) -> ActionRecord {
    let prepared = record(call(
        app,
        Call::Prepare {
            action: action.clone(),
        },
    ));
    record(call(
        app,
        Call::Apply {
            action_id: prepared.id,
            action,
        },
    ))
}
fn projection(app: &mut Application, view: ViewId) -> Projection {
    match call(app, Call::Project { view }) {
        Answer::Projection {
            projection: Some(value),
        } => value,
        answer => panic!("{answer:?}"),
    }
}
fn open(app: &mut Application) -> ViewId {
    let opened = submit(
        app,
        Action::Open {
            view_kind: ViewKind::Scope,
            slot: "host-session".into(),
            open_id: Uuid::new_v4(),
        },
    );
    let Disposition::Applied { view, .. } = opened.disposition else {
        panic!("{:?}", opened.disposition)
    };
    view
}
fn select_default(app: &mut Application, view: ViewId) {
    let result = submit(
        app,
        Action::Select {
            view,
            expected: Revision(0),
            intent: SelectionIntent::default(),
            intent_id: Uuid::new_v4(),
        },
    );
    assert!(matches!(result.disposition, Disposition::Applied { .. }));
    app.tick().unwrap();
    assert_eq!(projection(app, view).phase, Phase::Selected);
}
fn source(subject: ViewId, owner: Owner, revision: Revision, body: Body) -> Event {
    Event {
        original: Occurrence {
            owner,
            id: Uuid::new_v4(),
        },
        version: body.kind().version(),
        model: MODEL_REVISION.into(),
        subject,
        subject_revision: revision,
        body,
    }
}

#[test]
#[trace("FR-1620-AC-1")]
#[trace("FR-1620-AC-6")]
fn original_operator_action_recovers_after_restart_without_a_second_handoff() {
    let dir = tempdir().unwrap();
    let db = dir.path().join("store");
    let owners = Arc::new(OwnerFixture::default());
    *owners.live.lock().unwrap() = true;
    let mut app_before = app(&db, &owners);
    let view = open(&mut app_before);
    select_default(&mut app_before, view);
    let intent = Command::Answer {
        escalation: r(Owner::M23, "decision"),
        expected_status: "waiting".into(),
        decision: "Proceed".into(),
    };
    let action = Action::Command {
        view,
        expected: Revision(1),
        intent: intent.clone(),
        intent_id: Uuid::new_v4(),
    };
    let missing_reply = submit(&mut app_before, action.clone());
    let Disposition::Applied {
        effect: Some(key),
        event: Some(original),
        ..
    } = missing_reply.disposition
    else {
        panic!("missing handoff")
    };
    app_before.tick().unwrap();
    assert_eq!(owners.sent.lock().unwrap().len(), 1);
    let rev = projection(&mut app_before, view).revision;
    drop(app_before);

    let mut after = app(&db, &owners);
    let repeat = submit(&mut after, action.clone());
    assert_eq!(repeat.id, missing_reply.id);
    assert_eq!(repeat.disposition, missing_reply.disposition);
    assert_eq!(repeat.effect_status, Some(EffectStatus::Pending));
    assert_eq!(projection(&mut after, view).revision, rev);
    let changed = Action::Command {
        view,
        expected: Revision(1),
        intent: Command::Message {
            recipient: r(Owner::M17, "other"),
            text: "Changed".into(),
        },
        intent_id: Uuid::new_v4(),
    };
    assert_eq!(
        call(
            &mut after,
            Call::Apply {
                action_id: repeat.id,
                action: changed
            }
        ),
        Answer::Error {
            code: Code::Conflict
        }
    );
    owners.receipts.lock().unwrap().insert(
        key,
        Readback::Command {
            lookup: key,
            original,
            command: intent,
            receipt: r(Owner::M23, "receipt"),
        },
    );
    after.tick().unwrap();
    assert_eq!(
        record(call(
            &mut after,
            Call::Apply {
                action_id: repeat.id,
                action: action.clone()
            }
        ))
        .effect_status,
        Some(EffectStatus::Settled {
            receipt: r(Owner::M23, "receipt")
        })
    );
    assert_eq!(owners.sent.lock().unwrap().len(), 1);
    assert_eq!(
        call(
            &mut after,
            Call::Acknowledge {
                action_id: repeat.id,
            }
        ),
        Answer::Acknowledged
    );
    let retried_after_ack = record(call(
        &mut after,
        Call::Prepare {
            action: action.clone(),
        },
    ));
    assert_eq!(retried_after_ack.id, repeat.id);
    assert_eq!(
        retried_after_ack.effect_status,
        Some(EffectStatus::Settled {
            receipt: r(Owner::M23, "receipt")
        })
    );
    assert_eq!(owners.sent.lock().unwrap().len(), 1);
    *owners.live.lock().unwrap() = false;
    assert!(matches!(
        call(&mut after, Call::Resume),
        Answer::Unavailable { .. }
    ));
}

#[test]
#[trace("FR-1620-AC-3")]
#[trace("FR-1620-AC-4")]
fn overtaking_result_survives_restart_and_requires_exact_receipt() {
    for cache in [true, false] {
        let dir = tempdir().unwrap();
        let db = dir.path().join("store");
        let owners = Arc::new(OwnerFixture::default());
        *owners.live.lock().unwrap() = true;
        let mut before = app(&db, &owners);
        let view = open(&mut before);
        select_default(&mut before, view);
        let _ = submit(
            &mut before,
            Action::Refresh {
                view,
                expected: Revision(1),
                intent_id: Uuid::new_v4(),
            },
        );
        before.tick().unwrap();
        let sent = owners.sent.lock().unwrap()[0].clone();
        let Effect::RequestSharedRead { binding, .. } = sent else {
            panic!("expected M50 request")
        };
        let run = AttachedRun {
            binding: binding.clone(),
            run: r(Owner::M50, "exact-run"),
            children: BTreeSet::new(),
        };
        let outcome = if cache {
            let observation = Reading {
                id: r(Owner::M51, "original-observation"),
                run: run.clone(),
                child: None,
                sample: clock(0),
                current: true,
                slices: vec![CoveredKey {
                    key: r(Owner::M51, "required"),
                    disposition: Slice::Read {
                        rows: Vec::new(),
                        sample: clock(0),
                        dependencies: BTreeSet::new(),
                    },
                }],
            };
            source(
                view,
                Owner::M51,
                Revision(1),
                Body::Source {
                    result: Box::new(SourceResult::Observed {
                        evidence: Box::new(observation),
                        proof: ReadingProof::Cache {
                            generation: r(Owner::M51, "g1"),
                            current_hit: true,
                        },
                    }),
                },
            )
        } else {
            source(
                view,
                Owner::M50,
                Revision(1),
                Body::Source {
                    result: Box::new(SourceResult::Deferred {
                        run: run.clone(),
                        reason: Reason::new(Cause::Deferred, Owner::M50),
                    }),
                },
            )
        };
        owners.arrivals.lock().unwrap().push(outcome);
        before.tick().unwrap();
        assert_eq!(projection(&mut before, view).phase, Phase::Selected);
        drop(before);

        let mut after = app(&db, &owners);
        let mut wrong = run.clone();
        wrong.binding.attempt = AttemptId(Uuid::new_v4());
        owners.receipts.lock().unwrap().insert(
            binding.lookup,
            Readback::Read(Box::new(source(
                view,
                Owner::M50,
                Revision(1),
                Body::Attach {
                    run: Box::new(wrong),
                },
            ))),
        );
        after.tick().unwrap();
        assert_eq!(projection(&mut after, view).phase, Phase::Selected);
        owners.receipts.lock().unwrap().insert(
            binding.lookup,
            Readback::Read(Box::new(source(
                view,
                Owner::M50,
                Revision(1),
                Body::Attach { run: Box::new(run) },
            ))),
        );
        after.tick().unwrap();
        let projection = projection(&mut after, view);
        assert_eq!(
            projection.phase,
            if cache { Phase::NoData } else { Phase::Failed }
        );
        assert_eq!(projection.current_empty, cache);
        assert_eq!(owners.sent.lock().unwrap().len(), 1);
    }
}

#[test]
#[trace("FR-1620-AC-5")]
#[trace("FR-1620-AC-7")]
fn restart_without_a_seat_drives_exact_clock_and_close_fences_ready_work() {
    let dir = tempdir().unwrap();
    let db = dir.path().join("store");
    let owners = Arc::new(OwnerFixture::default());
    *owners.live.lock().unwrap() = true;
    let mut before = app(&db, &owners);
    let view = open(&mut before);
    select_default(&mut before, view);
    drop(before);
    *owners.clock.lock().unwrap() = 100;
    let mut after = app(&db, &owners);
    after.tick().unwrap();
    after.tick().unwrap();
    assert_eq!(owners.sent.lock().unwrap().len(), 1);
    let command = Command::Message {
        recipient: r(Owner::M17, "lead"),
        text: "Qualified message".into(),
    };
    let ready = submit(
        &mut after,
        Action::Command {
            view,
            expected: Revision(1),
            intent: command,
            intent_id: Uuid::new_v4(),
        },
    );
    assert_eq!(ready.effect_status, Some(EffectStatus::Ready));
    let _ = submit(
        &mut after,
        Action::Close {
            view,
            expected: Revision(1),
            intent_id: Uuid::new_v4(),
        },
    );
    after.tick().unwrap();
    assert_eq!(projection(&mut after, view).phase, Phase::Closed);
    let resumed = record(call(
        &mut after,
        Call::Apply {
            action_id: ready.id,
            action: ready.action,
        },
    ));
    assert_eq!(resumed.effect_status, Some(EffectStatus::Suppressed));
    assert_eq!(owners.sent.lock().unwrap().len(), 1);
    assert_ne!(open(&mut after), view);
}
