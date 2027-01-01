// SPDX-License-Identifier: MIT
//! Exact instance and timestamp checks for D-129 through D-131.

use uuid::Uuid;

use super::model::{ClockRule, Deadline, DeadlineId, Reference, Revision, Time, ViewId};

/// Independent timer namespace for deterministic per-event deadline identities.
pub enum ClockKind {
    Age,
    Refresh,
    Idle,
}

/// Arm a deadline only with a comparable anchor and a configured owner rule.
pub fn arm(
    kind: ClockKind,
    view: ViewId,
    revision: Revision,
    reading: Option<Reference>,
    rule: Option<&ClockRule>,
    anchor: Option<&Time>,
    occurrence: Uuid,
) -> Option<Deadline> {
    let (rule, anchor) = (rule?, anchor?);
    if rule.domain != anchor.domain {
        return None;
    }
    Some(Deadline {
        id: DeadlineId(Uuid::new_v5(
            &occurrence,
            match kind {
                ClockKind::Age => b"m65/age",
                ClockKind::Refresh => b"m65/refresh",
                ClockKind::Idle => b"m65/idle",
            },
        )),
        view,
        revision,
        reading,
        policy: rule.policy.clone(),
        due: Time {
            domain: anchor.domain.clone(),
            milliseconds: anchor.milliseconds.checked_add(rule.milliseconds.get())?,
        },
    })
}

/// A due fact must match the still-current original and independently supplied clock.
pub fn due(
    current: Option<&Deadline>,
    event: &Deadline,
    rule: Option<&ClockRule>,
    now: Option<&Time>,
) -> bool {
    let (Some(rule), Some(now)) = (rule, now) else {
        return false;
    };
    current == Some(event)
        && event.policy == rule.policy
        && event.due.domain == rule.domain
        && now.domain == event.due.domain
        && now.milliseconds >= event.due.milliseconds
}

/// Original observation elapsed time; missing, future or unrelated times stay unknown.
pub fn age(sample: &Time, now: Option<&Time>) -> Option<u64> {
    let now = now?;
    if now.domain == sample.domain {
        now.milliseconds.checked_sub(sample.milliseconds)
    } else {
        None
    }
}
