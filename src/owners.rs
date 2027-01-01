// SPDX-License-Identifier: MIT
//! Owner interfaces consumed by M65. The stock installation has no live declarations.

use uuid::Uuid;

use crate::m65::{evidence::*, model::*};
use crate::wire::{Request, SelectionIntent};

/// Kernel-authenticated local connection identity.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Peer {
    pub uid: u32,
    pub process: Option<u32>,
}

/// A single server-observed invocation, independent of the JSON request identity.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Invocation {
    pub peer: Peer,
    pub challenge: Uuid,
}

/// Owner-attested invocation and exact request content under a current enrollment.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Attestation {
    pub invocation: Invocation,
    pub generation: Reference,
    pub request: Request,
    pub enrollment: Enrollment,
    pub model: String,
}

/// Original owner readback for an already reserved effect.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Readback {
    Read(Box<Event>),
    Command {
        lookup: LookupKey,
        original: Occurrence,
        command: Command,
        receipt: Reference,
    },
    Refused {
        lookup: LookupKey,
        original: Occurrence,
        reason: Reason,
    },
}

/// Owner handoff response. Only exact readback is a receipt.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Handoff {
    Submitted,
    Unknown,
}

/// Typed operations consumed from later machine owners.
/// Implementations must attest actual immutable owner records rather than interpreting UI claims.
pub trait Owners: Send + Sync {
    /// Authenticate the observed invocation independently of its untrusted request.
    fn attest(&self, _invocation: Invocation, _request: &Request) -> Fact<Attestation> {
        unknown(Owner::Panel)
    }

    /// Re-read the current registry binding for an existing view or pending action.
    fn enrollment(&self, _client: &Reference, _principal: &Reference) -> Fact<Enrollment> {
        unknown(Owner::Panel)
    }

    /// Authorize the current cut for projecting selected data.
    fn projection(&self, _view: &View) -> Fact<()> {
        unknown(Owner::M03)
    }

    /// Acquire current precedence and canonical scope evidence for a typed intent.
    fn candidates(&self, _view: &View, _intent: &SelectionIntent) -> Fact<Candidates> {
        unknown(Owner::M03)
    }

    /// Reconcile the original admitted selection at its exact request and revision.
    fn resolve(&self, _view: &View, _pending: &PendingSelection) -> Fact<Resolution> {
        unknown(Owner::M03)
    }

    /// Qualified original M50 plan at the authorized cut.
    fn plan(&self, _view: &View) -> Fact<ReadPlan> {
        unknown(Owner::M50)
    }

    /// Exact current owner permission to hand off one typed command.
    fn permit_command(&self, _view: &View, command: &Command) -> Fact<()> {
        unknown(command.owner())
    }

    /// Exact scope/coverage proof for rendering a prior observation.
    fn permit_fallback(&self, _view: &View, _reading: &Reading) -> Fact<()> {
        unknown(Owner::M03)
    }

    /// Independent authorization proof for the exact current dispatch intent.
    fn permit_dispatch(&self, _view: &View, effect: &Effect) -> Fact<()> {
        unknown(effect_owner(effect))
    }

    /// Deliver one M50, M17, or M23 intent to its owning admission boundary.
    fn handoff(&self, _effect: &Effect) -> Handoff {
        Handoff::Unknown
    }

    /// Look up an original receipt with no retry authorization.
    fn readback(&self, effect: &Effect) -> Fact<Option<Readback>> {
        unknown(effect_owner(effect))
    }

    /// Read bounded known source events, possibly delivered ahead of E222.
    fn source_events(&self, _view: &View) -> Vec<Event> {
        Vec::new()
    }

    /// Verify an immutable source event, exact run or dependency at its owner.
    fn verify_source(&self, _view: &View, event: &Event) -> Fact<Reference> {
        unknown(event.body.kind().owner())
    }

    /// Current declared clock-domain time.
    fn now(&self) -> Option<Time> {
        None
    }

    /// Authorized clock parameters for the exact view and enrollment revision.
    fn clocks(&self, _view: &View) -> Policy {
        Policy::default()
    }

    /// Initial D-130 authorization for a new enrolled view.
    fn open_clocks(&self, _enrollment: &Enrollment, _view: ViewId, _kind: ViewKind) -> Policy {
        Policy::default()
    }
}

/// Stock startup deliberately requires a qualified owner installation for any authority.
#[derive(Default)]
pub struct HeldOwners;
impl Owners for HeldOwners {}

pub(crate) fn unknown<T>(owner: Owner) -> Fact<T> {
    Fact::Unknown(Reason::new(Cause::MissingAuthority, owner))
}

pub(crate) fn effect_owner(effect: &Effect) -> Owner {
    match effect {
        Effect::RequestSharedRead { .. } => Owner::M50,
        Effect::ForwardOwnerCommand { command, .. } => command.owner(),
    }
}
