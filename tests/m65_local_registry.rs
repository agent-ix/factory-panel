// SPDX-License-Identifier: MIT
use std::os::unix::fs::PermissionsExt;
use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};
use std::thread;

use factory_panel::{
    ingress::{self, Server},
    m65::model::{Cause, Owner, Phase, View},
    owners::{Invocation, Owners, PanelOwners, Peer},
    wire::{Action, Answer, Call, Disposition, PROTOCOL, Request, Response},
};
use rusqlite::Connection;
use tempfile::tempdir;
use uuid::Uuid;

use ix_trace_rs::trace;

fn request(root: &std::path::Path, input: Call) -> Response {
    ingress::request(
        root,
        &Request {
            version: PROTOCOL,
            request_id: Uuid::new_v4(),
            input,
        },
    )
    .unwrap()
}

#[test]
#[trace("FR-1620-AC-1")]
fn production_ingress_uses_versioned_uid_registry_and_replays_original_action() {
    let dir = tempdir().unwrap();
    let root = dir.path().join("panel-state");
    std::fs::create_dir(&root).unwrap();
    std::fs::set_permissions(&root, std::fs::Permissions::from_mode(0o700)).unwrap();
    let mut server = Server::bind_panel(&root).unwrap();
    let stop = Arc::new(AtomicBool::new(false));
    let thread_stop = Arc::clone(&stop);
    let worker = thread::spawn(move || {
        while !thread_stop.load(Ordering::Acquire) {
            server.step().unwrap();
        }
    });

    let open = Action::Open {
        view_kind: factory_panel::m65::model::ViewKind::Scope,
        slot: "operator".into(),
        open_id: Uuid::new_v4(),
    };
    let Answer::Action { action: prepared } = request(
        &root,
        Call::Prepare {
            action: open.clone(),
        },
    )
    .answer
    else {
        panic!("production Panel registry should admit its local view")
    };
    assert_eq!(prepared.disposition, Disposition::Prepared);
    let first = request(
        &root,
        Call::Apply {
            action_id: prepared.id,
            action: open.clone(),
        },
    );
    let Answer::Action { action: applied } = first.answer else {
        panic!("open should return its original action record")
    };
    let Disposition::Applied {
        view, operation, ..
    } = &applied.disposition
    else {
        panic!("local E263 should be admitted")
    };
    assert_eq!(operation, "open_view");

    let replay = request(
        &root,
        Call::Apply {
            action_id: prepared.id,
            action: open,
        },
    );
    let Answer::Action { action: replayed } = replay.answer else {
        panic!("replay should return the original action")
    };
    assert_eq!(replayed, applied);

    let conn = Connection::open(root.join("views.sqlite3")).unwrap();
    let (version, generation, enrollment): (u32, String, String) = conn
        .query_row(
            "SELECT version, generation, enrollment FROM panel_client_registry",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .unwrap();
    assert_eq!(version, 1);
    let generation: serde_json::Value = serde_json::from_str(&generation).unwrap();
    assert_eq!(generation["owner"], "panel");
    assert_eq!(generation["revision"], 1);
    let enrollment: serde_json::Value = serde_json::from_str(&enrollment).unwrap();
    assert_eq!(enrollment["client"]["id"], "factory-panel");
    assert_eq!(
        enrollment["principal"]["id"],
        format!("uid:{}", nix::unistd::geteuid().as_raw())
    );
    for (_, permissions) in enrollment["views"].as_object().unwrap() {
        assert!(
            !permissions
                .as_array()
                .unwrap()
                .iter()
                .any(|value| { value == "message" || value == "answer" })
        );
    }

    let data: String = conn
        .query_row(
            "SELECT data FROM views WHERE id = ?1",
            [view.0.to_string()],
            |row| row.get(0),
        )
        .unwrap();
    let stored: View = serde_json::from_str(&data).unwrap();
    assert_eq!(stored.id, *view);
    assert_eq!(stored.phase, Phase::Unselected);
    assert!(stored.selection.is_none());
    assert!(stored.age.is_none() && stored.refresh.is_none() && stored.idle.is_none());

    let refresh_id = Uuid::new_v4();
    let first_refresh = Action::Refresh {
        view: *view,
        expected: factory_panel::m65::model::Revision(0),
        intent_id: refresh_id,
    };
    let Answer::Action {
        action: first_attempt,
    } = request(
        &root,
        Call::Prepare {
            action: first_refresh.clone(),
        },
    )
    .answer
    else {
        panic!("first refresh intent should be prepared")
    };
    let Answer::Action {
        action: retried_attempt,
    } = request(
        &root,
        Call::Prepare {
            action: first_refresh.clone(),
        },
    )
    .answer
    else {
        panic!("refresh retry should recover the original action")
    };
    assert_eq!(retried_attempt.id, first_attempt.id);
    assert!(matches!(
        request(
            &root,
            Call::Prepare {
                action: Action::Close {
                    view: *view,
                    expected: factory_panel::m65::model::Revision(0),
                    intent_id: refresh_id,
                },
            },
        )
        .answer,
        Answer::Error {
            code: factory_panel::wire::Code::Conflict
        }
    ));
    let Answer::Action {
        action: fresh_attempt,
    } = request(
        &root,
        Call::Prepare {
            action: Action::Refresh {
                view: *view,
                expected: factory_panel::m65::model::Revision(0),
                intent_id: Uuid::new_v4(),
            },
        },
    )
    .answer
    else {
        panic!("fresh refresh intent should be prepared separately")
    };
    assert_ne!(fresh_attempt.id, first_attempt.id);

    stop.store(true, Ordering::Release);
    worker.join().unwrap();
}

#[test]
#[trace("FR-1620-AC-1")]
fn production_registry_keeps_board_selection_unknown_and_denies_relay_commands() {
    let dir = tempdir().unwrap();
    let root = dir.path().join("panel-state");
    std::fs::create_dir(&root).unwrap();
    std::fs::set_permissions(&root, std::fs::Permissions::from_mode(0o700)).unwrap();
    let mut server = Server::bind_panel(&root).unwrap();
    let stop = Arc::new(AtomicBool::new(false));
    let thread_stop = Arc::clone(&stop);
    let worker = thread::spawn(move || {
        while !thread_stop.load(Ordering::Acquire) {
            server.step().unwrap();
        }
    });

    let open = Action::Open {
        view_kind: factory_panel::m65::model::ViewKind::Scope,
        slot: "operator".into(),
        open_id: Uuid::new_v4(),
    };
    let Answer::Action { action: prepared } = request(
        &root,
        Call::Prepare {
            action: open.clone(),
        },
    )
    .answer
    else {
        panic!("open prepare")
    };
    let Answer::Action { action: opened } = request(
        &root,
        Call::Apply {
            action_id: prepared.id,
            action: open,
        },
    )
    .answer
    else {
        panic!("open apply")
    };
    let Disposition::Applied { view, .. } = opened.disposition else {
        panic!("open must be local")
    };

    let select = Action::Select {
        view,
        expected: factory_panel::m65::model::Revision(0),
        intent: Default::default(),
        intent_id: Uuid::new_v4(),
    };
    let Answer::Action { action: pending } = request(
        &root,
        Call::Prepare {
            action: select.clone(),
        },
    )
    .answer
    else {
        panic!("select prepare")
    };
    let Answer::Action { action: rejected } = request(
        &root,
        Call::Apply {
            action_id: pending.id,
            action: select,
        },
    )
    .answer
    else {
        panic!("select apply")
    };
    assert!(
        matches!(rejected.disposition, Disposition::Rejected { ref reason } if reason.owner == Owner::M03)
    );

    let command = Action::Command {
        view,
        expected: factory_panel::m65::model::Revision(0),
        intent: factory_panel::m65::model::Command::Message {
            recipient: factory_panel::m65::model::Reference {
                owner: Owner::M17,
                id: "titan:factory:panel".into(),
                revision: factory_panel::m65::model::Revision(1),
            },
            text: "not authorized by local registry".into(),
        },
        intent_id: Uuid::new_v4(),
    };
    assert!(matches!(
        request(&root, Call::Prepare { action: command }).answer,
        Answer::Error {
            code: factory_panel::wire::Code::NotFound
        }
    ));

    let conn = Connection::open(root.join("views.sqlite3")).unwrap();
    conn.execute(
        "UPDATE panel_client_registry SET enrollment = ?1 WHERE uid = ?2",
        [
            serde_json::to_string(&serde_json::json!({
                "client": {"owner":"panel", "id":"factory-panel", "revision":1},
                "principal": {"owner":"panel", "id":format!("uid:{}", nix::unistd::geteuid().as_raw()), "revision":1},
                "views": {"scope":["open", "project", "select", "read", "close", "message"]}
            }))
            .unwrap(),
            nix::unistd::geteuid().as_raw().to_string(),
        ],
    )
    .unwrap();
    assert!(matches!(
        request(
            &root,
            Call::Prepare {
                action: Action::Open {
                    view_kind: factory_panel::m65::model::ViewKind::Scope,
                    slot: "tampered".into(),
                    open_id: Uuid::new_v4(),
                },
            },
        )
        .answer,
        Answer::Unavailable { reason } if reason.cause == Cause::WrongBinding
    ));

    stop.store(true, Ordering::Release);
    worker.join().unwrap();
}

#[test]
#[trace("FR-1620-AC-1")]
fn production_panel_owner_refuses_an_invocation_from_another_uid() {
    let dir = tempdir().unwrap();
    let db_path = dir.path().join("views.sqlite3");
    let uid = nix::unistd::geteuid().as_raw();
    let owner = PanelOwners::open(&db_path, uid).unwrap();
    let request = Request {
        version: PROTOCOL,
        request_id: Uuid::new_v4(),
        input: Call::Resume,
    };
    let other_uid = uid.checked_add(1).unwrap_or_else(|| uid.saturating_sub(1));
    let result = owner.attest(
        Invocation {
            peer: Peer {
                uid: other_uid,
                process: Some(8),
            },
            challenge: Uuid::new_v4(),
        },
        &request,
    );
    assert!(
        matches!(result, factory_panel::m65::evidence::Fact::Disproved(reason) if reason.cause == Cause::Forbidden)
    );
}
