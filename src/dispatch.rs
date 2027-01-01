// SPDX-License-Identifier: MIT
//! Persist the dispatch boundary before the first owner invocation and reconcile its original key.

use crate::application::Application;
use crate::m65::{
    evidence::{Body, Fact},
    model::{Effect, Owner, Phase},
};
use crate::owners::{Readback, effect_owner};
use crate::store::Item;
use crate::wire::{Code, EffectStatus};

impl Application {
    pub(crate) fn dispatch(&mut self) -> Result<(), Code> {
        for item in self.store.items()? {
            match item.status {
                EffectStatus::Ready => self.start(&item)?,
                EffectStatus::Started | EffectStatus::Pending => self.reconcile(&item)?,
                EffectStatus::Suppressed
                | EffectStatus::Settled { .. }
                | EffectStatus::Refused { .. } => {}
            }
        }
        Ok(())
    }

    fn start(&mut self, item: &Item) -> Result<(), Code> {
        let (id, fence) = item.effect.fence();
        let view = self
            .store
            .view(id)?
            .filter(|view| view.phase != Phase::Closed && view.fence == fence);
        let Some(view) = view else {
            return self.store.set_status(item, EffectStatus::Suppressed);
        };
        if self.current(&view).is_none() {
            return Ok(());
        }
        if let Effect::RequestSharedRead { binding, .. } = &item.effect
            && !view.read.as_ref().is_some_and(|r| r.binding == *binding)
        {
            return self.store.set_status(item, EffectStatus::Suppressed);
        }
        match self.owners.permit_dispatch(&view, &item.effect) {
            Fact::Unknown(_) => Ok(()),
            Fact::Disproved(reason) => self
                .store
                .set_status(item, EffectStatus::Refused { reason }),
            Fact::Verified(()) => {
                self.store.set_status(item, EffectStatus::Started)?;
                // The synchronous call crosses the owner boundary while the single controller owns the fence.
                self.owners.handoff(&item.effect);
                self.reconcile(&Item {
                    effect: item.effect.clone(),
                    status: EffectStatus::Started,
                })
            }
        }
    }

    fn reconcile(&mut self, item: &Item) -> Result<(), Code> {
        let Fact::Verified(Some(readback)) = self.owners.readback(&item.effect) else {
            return self.store.set_status(item, EffectStatus::Pending);
        };
        let expected_original = match &item.effect {
            Effect::RequestSharedRead { original, .. }
            | Effect::ForwardOwnerCommand { original, .. } => *original,
        };
        let lookup = item.effect.lookup();
        let status = match (&item.effect, readback) {
            (Effect::RequestSharedRead { binding, .. }, Readback::Read(event)) => match &event.body
            {
                Body::Attach { run }
                    if run.binding == *binding
                        && run.run.owner == Owner::M50
                        && event.original.owner == Owner::M50
                        && event.subject == binding.session
                        && event.subject_revision == binding.selection =>
                {
                    self.source(&event)?;
                    let view = self.store.view(binding.session)?;
                    if self.store.original(&event)?
                        || view
                            .as_ref()
                            .is_some_and(|v| v.phase == Phase::Closed || v.fence != binding.fence)
                    {
                        EffectStatus::Settled {
                            receipt: run.run.clone(),
                        }
                    } else {
                        EffectStatus::Pending
                    }
                }
                _ => EffectStatus::Pending,
            },
            (
                Effect::ForwardOwnerCommand { command, .. },
                Readback::Command {
                    lookup: recorded,
                    original,
                    command: target,
                    receipt,
                },
            ) if recorded == lookup
                && original == expected_original
                && target == *command
                && receipt.owner == command.owner() =>
            {
                EffectStatus::Settled { receipt }
            }
            (
                _,
                Readback::Refused {
                    lookup: recorded,
                    original,
                    reason,
                },
            ) if recorded == lookup
                && original == expected_original
                && reason.owner == effect_owner(&item.effect) =>
            {
                EffectStatus::Refused { reason }
            }
            _ => EffectStatus::Pending,
        };
        self.store.set_status(item, status)
    }
}
