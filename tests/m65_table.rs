// SPDX-License-Identifier: MIT
use std::collections::BTreeSet;

use factory_panel::m65::{
    evidence::Kind,
    model::Phase,
    transition::{Binding, bindings},
};
use ix_trace_rs::trace;

// SWM-1620's reviewed Quire extraction, semantic.json SHA-256
// 33ae84bb776c0ef0dbfb3b3bcf8e267defe94883e92943c4be4036013720083f.
// Joined to its operating contract, minus the two independently reviewed E486 rows.
const ORACLE: &str = include_str!("m65_tuples.json");

#[test]
#[trace("FR-1620-AC-7")]
fn every_reviewed_binding_matches_the_independent_extraction() {
    let wanted: Vec<Binding> = serde_json::from_str(ORACLE).expect("typed extraction");
    let expected: BTreeSet<_> = wanted.iter().collect();
    let actual = bindings().expect("pinned model parses");
    let available: BTreeSet<_> = actual.iter().collect();
    assert_eq!(expected.len(), 223);
    assert_eq!(wanted.len(), expected.len(), "no duplicate oracle rows");
    assert_eq!(actual.len(), available.len(), "no duplicate runtime rows");
    assert_eq!(
        available, expected,
        "exact actor, authority, guard, effect and destination"
    );

    let mut wrong = actual.to_vec();
    let request = wrong
        .iter_mut()
        .find(|row| row.operation == "reserve_explicit_read")
        .unwrap();
    request.effects = vec!["ix://agent-ix/factory-panel/M65-ForwardOwnerCommand".to_owned()];
    let mutated: BTreeSet<_> = wrong.iter().collect();
    assert_eq!(mutated.len(), expected.len());
    assert_eq!(mutated.difference(&expected).count(), 1);
    assert_eq!(expected.difference(&mutated).count(), 1);
}

#[test]
#[trace("FR-1620-AC-7")]
fn reachable_lifecycle_preserves_both_exits_of_every_live_state() {
    let table = bindings().expect("reviewed table");
    let mut seen = BTreeSet::from([Phase::Unselected]);
    for _ in 0..10 {
        for row in table {
            if seen.contains(&row.source) {
                seen.insert(row.destination);
            }
        }
    }
    assert_eq!(seen.len(), 10);
    for source in seen {
        let rows: Vec<_> = table.iter().filter(|row| row.source == source).collect();
        if source == Phase::Closed {
            assert!(rows.is_empty());
        } else {
            for (event, op) in [(Kind::Close, "close_view"), (Kind::Idle, "expire_view")] {
                assert!(
                    rows.iter().any(|row| row.event == event
                        && row.operation == op
                        && row.destination == Phase::Closed
                        && row.effects.is_empty()),
                    "{source:?} {event:?}"
                );
            }
        }
    }
}
