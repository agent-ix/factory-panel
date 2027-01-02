// SPDX-License-Identifier: MIT
//! Serialize authenticated panel operations and atomically commit their original dispositions.

use std::path::Path;
use std::sync::Arc;

use ix_trace_rs::implements;
use uuid::Uuid;

use crate::m65::{
    clock,
    evidence::*,
    model::*,
    transition::{self, Decision, Outcome},
};
use crate::owners::{Invocation, Owners};
use crate::projection::project;
use crate::store::{Store, client_key};
use crate::wire::*;

/// The single M65 controller. The caller sequences access and never publishes its database.
pub struct Application {
    pub(crate) store: Store,
    pub(crate) owners: Arc<dyn Owners>,
}

impl Application {
    /// Open the local transactional store under the service's private directory.
    pub fn open(path: &Path, owners: Arc<dyn Owners>) -> Result<Self, Code> {
        Ok(Self {
            store: Store::open(path)?,
            owners,
        })
    }

    /// Admit a stock wire request only under a fresh independently attested invocation.
    #[implements("FR-1620-AC-1")]
    pub fn request(&mut self, invocation: Invocation, request: Request) -> Response {
        let answer = if request.version != PROTOCOL {
            Answer::Error {
                code: Code::Protocol,
            }
        } else {
            match self.owners.attest(invocation, &request) {
                Fact::Verified(attested)
                    if attested.invocation == invocation
                        && attested.request == request
                        && attested.model == MODEL_REVISION
                        && attested.generation.owner == Owner::Panel
                        && attested.generation.revision.0 > 0 =>
                {
                    self.serve(&attested.enrollment, &request.input)
                        .unwrap_or_else(|code| Answer::Error { code })
                }
                Fact::Unknown(reason) | Fact::Disproved(reason) => Answer::Unavailable { reason },
                Fact::Verified(_) => Answer::Unavailable {
                    reason: Reason::new(Cause::WrongBinding, Owner::Panel),
                },
            }
        };
        Response {
            version: PROTOCOL,
            request_id: request.request_id,
            answer,
        }
    }

    fn serve(&mut self, enrollment: &Enrollment, call: &Call) -> Result<Answer, Code> {
        let key = client_key(enrollment)?;
        match call {
            Call::Prepare { action } => {
                if !action.valid() {
                    return Err(Code::InvalidRequest);
                }
                self.action_view(enrollment, action)?;
                Ok(Answer::Action {
                    action: self.store.prepare(&key, action.clone())?,
                })
            }
            Call::Apply { action_id, action } => {
                let prepared = self.store.action(&key, *action_id)?;
                if prepared.action != *action {
                    return Err(Code::Conflict);
                }
                self.action_view(enrollment, action)?;
                if prepared.disposition == Disposition::Prepared {
                    self.apply(enrollment, &key, *action_id, action)?;
                }
                Ok(Answer::Action {
                    action: self.store.action(&key, *action_id)?,
                })
            }
            Call::Resume => {
                let mut actions = self.store.pending_actions(&key)?;
                actions.retain(|action| self.action_view(enrollment, &action.action).is_ok());
                Ok(Answer::Actions { actions })
            }
            Call::Acknowledge { action_id } => {
                let record = self.store.action(&key, *action_id)?;
                self.action_view(enrollment, &record.action)?;
                self.store.acknowledge(&key, *action_id)?;
                Ok(Answer::Acknowledged)
            }
            Call::Locate { view_kind, slot } => {
                if !bounded(slot, 160) {
                    return Err(Code::InvalidRequest);
                }
                if !enrollment.allows(*view_kind, Permission::Project) {
                    return Err(Code::NotFound);
                }
                let view = self.store.live(&key, *view_kind, slot)?;
                Ok(Answer::Projection {
                    projection: view
                        .as_ref()
                        .filter(|v| self.owns(enrollment, v, Permission::Project))
                        .map(|v| self.projection(v)),
                })
            }
            Call::Project { view } => {
                let view = self
                    .store
                    .view(*view)?
                    .filter(|v| self.owns(enrollment, v, Permission::Project))
                    .ok_or(Code::NotFound)?;
                Ok(Answer::Projection {
                    projection: Some(self.projection(&view)),
                })
            }
        }
    }

    fn projection(&self, view: &View) -> Projection {
        let selection_authorized =
            view.selection.is_none() || matches!(self.owners.projection(view), Fact::Verified(()));
        project(view, self.owners.now().as_ref(), selection_authorized)
    }

    fn owns(&self, enrollment: &Enrollment, view: &View, permission: Permission) -> bool {
        enrollment.client == view.client
            && enrollment.principal == view.principal
            && enrollment.allows(view.kind, permission)
    }

    fn action_view(&self, enrollment: &Enrollment, action: &Action) -> Result<Option<View>, Code> {
        if let Action::Open { view_kind, .. } = action {
            return if enrollment.allows(*view_kind, Permission::Open) {
                Ok(None)
            } else {
                Err(Code::NotFound)
            };
        }
        let view = self
            .store
            .view(action.view().ok_or(Code::NotFound)?)?
            .filter(|v| self.owns(enrollment, v, action.permission()))
            .ok_or(Code::NotFound)?;
        Ok(Some(view))
    }

    fn apply(
        &mut self,
        enrollment: &Enrollment,
        key: &str,
        action_id: ActionId,
        action: &Action,
    ) -> Result<(), Code> {
        let prior = self.action_view(enrollment, action)?;
        if let Some(v) = &prior
            && (action.expected() != Some(v.selection_revision) || v.phase == Phase::Closed)
        {
            return self.reject(
                key,
                action_id,
                Reason::new(Cause::WrongBinding, Owner::Panel),
            );
        }
        let id = prior
            .as_ref()
            .map_or_else(|| ViewId(Uuid::new_v4()), |v| v.id);
        let mut authorization = Fact::Verified(());
        let (subject_revision, body) = match action {
            Action::Open {
                view_kind, slot, ..
            } => {
                if let Some(live) = self.store.live(key, *view_kind, slot)? {
                    if !self.owns(enrollment, &live, Permission::Open) {
                        return Err(Code::NotFound);
                    }
                    return self.store.commit(
                        None,
                        None,
                        Some((
                            key,
                            action_id,
                            &Disposition::Applied {
                                event: None,
                                view: live.id,
                                operation: "reconnect".to_owned(),
                                effect: None,
                                reason: None,
                            },
                        )),
                        None,
                    );
                }
                (
                    Revision(0),
                    Body::Open {
                        enrollment: enrollment.clone(),
                        kind: *view_kind,
                        slot: slot.clone(),
                        hint: None,
                    },
                )
            }
            Action::Select { intent, .. } => {
                let view = prior.as_ref().ok_or(Code::NotFound)?;
                let candidate = match self.owners.candidates(view, intent) {
                    Fact::Verified(candidates) => candidates.winner(),
                    Fact::Unknown(why) => Fact::Unknown(why),
                    Fact::Disproved(why) => Fact::Disproved(why),
                };
                let (choice, source) = match candidate {
                    Fact::Verified((choice, selected)) => (choice, selected.source),
                    Fact::Disproved(why) | Fact::Unknown(why) => {
                        return self.reject(key, action_id, why);
                    }
                };
                let revision = view
                    .selection_revision
                    .0
                    .checked_add(1)
                    .map(Revision)
                    .ok_or(Code::Limit)?;
                (
                    revision,
                    Body::Select {
                        choice,
                        source,
                        reset: intent.reset,
                    },
                )
            }
            Action::Refresh { .. } => {
                let view = prior.as_ref().ok_or(Code::NotFound)?;
                let binding = match self.read_binding(view) {
                    Ok(binding) => binding,
                    Err(why) => return self.reject(key, action_id, why),
                };
                (
                    view.selection_revision,
                    Body::Request {
                        binding: Box::new(binding),
                        due: None,
                    },
                )
            }
            Action::Command { intent, .. } => {
                let view = prior.as_ref().ok_or(Code::NotFound)?;
                authorization = self.owners.permit_command(view, intent);
                (
                    view.selection_revision,
                    Body::Command {
                        command: intent.clone(),
                        lookup: LookupKey(Uuid::new_v4()),
                        fence: view.fence,
                        principal: view.principal.clone(),
                    },
                )
            }
            Action::Close { .. } => {
                let view = prior.as_ref().ok_or(Code::NotFound)?;
                (view.selection_revision, Body::Close { fence: view.fence })
            }
        };
        let event = local_event(id, subject_revision, action_id.0, body);
        let evidence = self.evidence(prior.as_ref(), enrollment.clone(), &event, authorization);
        let policy = match (&prior, action) {
            (Some(view), _) => self.owners.clocks(view),
            (None, Action::Open { view_kind, .. }) => {
                self.owners.open_clocks(enrollment, id, *view_kind)
            }
            _ => Policy::default(),
        };
        let outcome = transition::transition(prior.as_ref(), &event, &evidence, &policy)
            .map_err(|_| Code::Store)?;
        match outcome {
            Outcome::Applied(step) => {
                let disposition = Disposition::Applied {
                    event: Some(event.original),
                    view: id,
                    operation: step.binding.operation.clone(),
                    effect: step.effects.first().map(Effect::lookup),
                    reason: step.reason.clone(),
                };
                self.store.commit(
                    Some(&event),
                    Some(&step),
                    Some((key, action_id, &disposition)),
                    prior.as_ref(),
                )
            }
            Outcome::Held(Decision::Unknown(reasons)) => self.reject(
                key,
                action_id,
                reasons
                    .into_iter()
                    .next()
                    .unwrap_or_else(|| Reason::new(Cause::UnknownEvidence, Owner::Panel)),
            ),
            Outcome::Held(_) => self.reject(
                key,
                action_id,
                Reason::new(Cause::WrongBinding, Owner::Panel),
            ),
        }
    }

    fn reject(&mut self, key: &str, action_id: ActionId, reason: Reason) -> Result<(), Code> {
        self.store.commit(
            None,
            None,
            Some((key, action_id, &Disposition::Rejected { reason })),
            None,
        )
    }

    fn read_binding(&self, view: &View) -> Result<ReadBinding, Reason> {
        let selected = view
            .selection
            .as_ref()
            .ok_or_else(|| Reason::new(Cause::Absent, Owner::M03))?;
        let plan = match self.owners.plan(view) {
            Fact::Verified(plan) => plan,
            Fact::Disproved(why) | Fact::Unknown(why) => return Err(why),
        };
        if let Some(read) = &view.read {
            if read.binding.plan != plan {
                return Err(Reason::new(Cause::Busy, Owner::M50));
            }
            return Ok(read.binding.clone());
        }
        Ok(ReadBinding {
            session: view.id,
            selection: view.selection_revision,
            fence: view.fence,
            attempt: AttemptId(Uuid::new_v4()),
            lookup: LookupKey(Uuid::new_v4()),
            scope: selected.scope.clone(),
            plan,
        })
    }

    fn evidence(
        &self,
        view: Option<&View>,
        enrollment: Enrollment,
        event: &Event,
        authorization: Fact<()>,
    ) -> Evidence {
        let fallback = view
            .and_then(|v| {
                v.last_good
                    .as_ref()
                    .map(|old| self.owners.permit_fallback(v, old))
            })
            .unwrap_or_else(|| Fact::Disproved(Reason::new(Cause::Absent, Owner::Panel)));
        Evidence {
            authority: Fact::Verified(Reference {
                owner: event.original.owner,
                id: event.original.id.to_string(),
                revision: Revision(u64::from(event.version)),
            }),
            current_enrollment: Some(enrollment),
            authorization,
            now: self.owners.now(),
            fallback,
            resume: Fact::Verified(None),
            terminal: Fact::Verified(view.is_some_and(|v| v.phase == Phase::Closed)),
        }
    }

    /// Progress only original, pending clock, selection, source and dispatch work.
    pub fn tick(&mut self) -> Result<(), Code> {
        for view in self.store.views()? {
            let Some(enrollment) = self.current(&view) else {
                continue;
            };
            let Some(view) = self.drive_clock(view, &enrollment)? else {
                continue;
            };
            if let Some(pending) = &view.pending
                && let Fact::Verified(result) = self.owners.resolve(&view, pending)
            {
                let event = local_event(
                    view.id,
                    pending.revision,
                    Uuid::new_v4(),
                    Body::Resolution {
                        cause: pending.request,
                        principal: view.principal.clone(),
                        result,
                    },
                );
                let evidence =
                    self.evidence(Some(&view), enrollment.clone(), &event, Fact::Verified(()));
                self.commit_qualified(&view, &event, evidence)?;
            }
            for event in self.owners.source_events(&view).into_iter().take(128) {
                self.source(&event)?;
            }
        }
        self.dispatch()
    }

    pub(crate) fn current(&self, view: &View) -> Option<Enrollment> {
        match self.owners.enrollment(&view.client, &view.principal) {
            Fact::Verified(binding)
                if binding.client == view.client && binding.principal == view.principal =>
            {
                Some(binding)
            }
            _ => None,
        }
    }

    fn drive_clock(&mut self, view: View, enrollment: &Enrollment) -> Result<Option<View>, Code> {
        let policy = self.owners.clocks(&view);
        let now = self.owners.now();
        let event = [
            (&view.idle, &policy.idle),
            (&view.age, &policy.age),
            (&view.refresh, &policy.refresh),
        ]
        .into_iter()
        .enumerate()
        .find_map(|(index, (deadline, rule))| {
            deadline
                .as_ref()
                .filter(|d| clock::due(Some(d), d, rule.as_ref(), now.as_ref()))
                .map(|d| (index, d))
        });
        let Some((index, deadline)) = event else {
            return Ok(Some(view));
        };
        let body = match index {
            0 => Body::Idle {
                deadline: deadline.clone(),
                last_contact: view.last_contact.clone().ok_or(Code::Store)?,
            },
            1 => Body::Age {
                deadline: deadline.clone(),
            },
            _ => {
                if !enrollment.allows(view.kind, Permission::Read) {
                    return Ok(Some(view));
                }
                let mut binding = match self.read_binding(&view) {
                    Ok(binding) => binding,
                    Err(_) => return Ok(Some(view)),
                };
                if view.read.is_none() {
                    // Distinct identities remain stable while this one due instance is pending.
                    binding.attempt = AttemptId(deadline.id.0);
                    binding.lookup = LookupKey(deadline.id.0);
                }
                Body::Request {
                    binding: Box::new(binding),
                    due: Some(deadline.clone()),
                }
            }
        };
        let event = local_event(view.id, view.selection_revision, deadline.id.0, body);
        let evidence = self.evidence(Some(&view), enrollment.clone(), &event, Fact::Verified(()));
        self.commit_qualified(&view, &event, evidence)?;
        Ok(self
            .store
            .view(view.id)?
            .filter(|view| view.phase != Phase::Closed))
    }

    /// Internal trusted ingress. The public UI protocol has no route to this method.
    pub(crate) fn source(&mut self, event: &Event) -> Result<(), Code> {
        let Some(view) = self.store.view(event.subject)? else {
            return Ok(());
        };
        if view.phase == Phase::Closed || self.store.original(event)? {
            return Ok(());
        }
        let Some(enrollment) = self.current(&view) else {
            return Ok(());
        };
        if !matches!(
            event.body,
            Body::Source { .. } | Body::Attach { .. } | Body::Invalidate { .. }
        ) {
            return Ok(());
        }
        let qualified = self.owners.verify_source(&view, event);
        let Fact::Verified(proof) = qualified else {
            return Ok(());
        };
        if proof.owner != event.body.kind().owner()
            || event.original.owner != proof.owner
            || event.model != MODEL_REVISION
            || event.version != event.body.kind().version()
        {
            return Ok(());
        }
        if let Body::Source { result } = &event.body
            && let Some(read) = &view.read
            && read.attached.is_none()
            && read.binding == result.run().binding
        {
            return self.store.buffer(event);
        }
        let mut evidence = self.evidence(Some(&view), enrollment, event, Fact::Verified(()));
        evidence.authority = Fact::Verified(proof);
        self.commit_qualified(&view, event, evidence)?;
        if matches!(event.body, Body::Attach { .. })
            && self
                .store
                .view(view.id)?
                .and_then(|v| v.read)
                .is_some_and(|r| r.attached.is_some())
        {
            for pending in self.store.buffered(view.id)? {
                self.source(&pending)?;
            }
        }
        Ok(())
    }

    fn commit_qualified(
        &mut self,
        view: &View,
        event: &Event,
        evidence: Evidence,
    ) -> Result<(), Code> {
        if self.store.original(event)? {
            return Ok(());
        }
        let policy = self.owners.clocks(view);
        if let Outcome::Applied(step) =
            transition::transition(Some(view), event, &evidence, &policy)
                .map_err(|_| Code::Store)?
        {
            self.store
                .commit(Some(event), Some(&step), None, Some(view))?;
        }
        Ok(())
    }
}

fn local_event(view: ViewId, revision: Revision, id: Uuid, body: Body) -> Event {
    Event {
        original: Occurrence {
            owner: Owner::Panel,
            id,
        },
        version: body.kind().version(),
        model: MODEL_REVISION.to_owned(),
        subject: view,
        subject_revision: revision,
        body,
    }
}
