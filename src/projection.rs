// SPDX-License-Identifier: MIT
//! Project only evidence already authorized at the current view cut.

use crate::m65::{clock, model::*};
use crate::wire::{PresentedSlice, Projection};

pub(crate) fn project(view: &View, now: Option<&Time>, authorized: bool) -> Projection {
    let shown = if authorized && view.phase != Phase::Closed {
        view.displayed.as_ref()
    } else {
        None
    };
    let aged = shown.is_some_and(|display| display.aged);
    Projection {
        view: view.id,
        kind: view.kind,
        revision: view.revision,
        selection_revision: view.selection_revision,
        phase: view.phase,
        selected: if authorized {
            view.selection.clone()
        } else {
            None
        },
        reason: if authorized {
            view.reason.clone()
        } else {
            Some(Reason::new(Cause::MissingAuthority, Owner::M03))
        },
        current_empty: shown.is_some() && !aged && view.phase == Phase::NoData,
        aged,
        stale_attempt: shown
            .filter(|display| display.aged)
            .map(|display| display.evidence.run.binding.attempt),
        observed: shown.map(|display| display.evidence.id.clone()),
        slices: shown
            .into_iter()
            .flat_map(|display| display.evidence.slices.iter())
            .map(|slice| match &slice.disposition {
                Slice::Read { rows, sample, .. } => PresentedSlice {
                    key: slice.key.clone(),
                    rows: rows.clone(),
                    age_ms: clock::age(sample, now),
                    gap: None,
                },
                Slice::Gap { reason } => PresentedSlice {
                    key: slice.key.clone(),
                    rows: Vec::new(),
                    age_ms: None,
                    gap: Some(reason.clone()),
                },
            })
            .collect(),
    }
}
