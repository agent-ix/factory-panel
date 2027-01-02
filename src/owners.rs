// SPDX-License-Identifier: MIT
//! Owner interfaces consumed by M65. The stock installation has no live declarations.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::Mutex;
use uuid::Uuid;

use ix_trace_rs::implements;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};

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

const CLIENT_DECLARATION_VERSION: u32 = 1;

#[derive(Clone, Debug, Eq, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(deny_unknown_fields)]
struct ClientRegistration {
    version: u32,
    generation: Reference,
    enrollment: Enrollment,
}

/// Versioned local registry for the installed Panel client and its kernel user.
///
/// The registry grants only local view actions. Board scope/source and Relay command
/// authority remain with their owners and are intentionally not registered here.
pub struct PanelOwners {
    uid: u32,
    db: Mutex<Connection>,
}

impl PanelOwners {
    /// Open or install this version of the local client declaration in Panel's SQLite store.
    pub fn open(path: &Path, uid: u32) -> Result<Self, crate::wire::Code> {
        let mut db = Connection::open(path).map_err(|_| crate::wire::Code::Store)?;
        db.busy_timeout(std::time::Duration::from_secs(2))
            .map_err(|_| crate::wire::Code::Store)?;
        db.execute_batch(
            "CREATE TABLE IF NOT EXISTS panel_client_registry (
                uid INTEGER PRIMARY KEY,
                version INTEGER NOT NULL,
                generation TEXT NOT NULL,
                enrollment TEXT NOT NULL
            );",
        )
        .map_err(|_| crate::wire::Code::Store)?;

        let expected = Self::declaration(uid);
        let transaction = db
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|_| crate::wire::Code::Store)?;
        let stored: Option<(u32, String, String)> = transaction
            .query_row(
                "SELECT version, generation, enrollment FROM panel_client_registry WHERE uid = ?1",
                [uid],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()
            .map_err(|_| crate::wire::Code::Store)?;
        match stored {
            Some((version, generation, enrollment)) => {
                let stored = ClientRegistration {
                    version,
                    generation: serde_json::from_str(&generation)
                        .map_err(|_| crate::wire::Code::Store)?,
                    enrollment: serde_json::from_str(&enrollment)
                        .map_err(|_| crate::wire::Code::Store)?,
                };
                if stored != expected {
                    return Err(crate::wire::Code::Store);
                }
            }
            None => {
                let generation = serde_json::to_string(&expected.generation)
                    .map_err(|_| crate::wire::Code::Store)?;
                let enrollment = serde_json::to_string(&expected.enrollment)
                    .map_err(|_| crate::wire::Code::Store)?;
                transaction
                    .execute(
                        "INSERT INTO panel_client_registry(uid, version, generation, enrollment) VALUES (?1, ?2, ?3, ?4)",
                        params![uid, expected.version, generation, enrollment],
                    )
                    .map_err(|_| crate::wire::Code::Store)?;
            }
        }
        transaction.commit().map_err(|_| crate::wire::Code::Store)?;
        Ok(Self {
            uid,
            db: Mutex::new(db),
        })
    }

    fn declaration(uid: u32) -> ClientRegistration {
        let client = Reference {
            owner: Owner::Panel,
            id: "factory-panel".into(),
            revision: Revision(u64::from(CLIENT_DECLARATION_VERSION)),
        };
        let principal = Reference {
            owner: Owner::Panel,
            id: format!("uid:{uid}"),
            revision: Revision(u64::from(CLIENT_DECLARATION_VERSION)),
        };
        let permissions = BTreeSet::from([
            Permission::Open,
            Permission::Project,
            Permission::Select,
            Permission::Read,
            Permission::Close,
        ]);
        ClientRegistration {
            version: CLIENT_DECLARATION_VERSION,
            generation: Reference {
                owner: Owner::Panel,
                id: format!("client-registry/factory-panel/uid:{uid}"),
                revision: Revision(u64::from(CLIENT_DECLARATION_VERSION)),
            },
            enrollment: Enrollment {
                client,
                principal,
                views: [
                    ViewKind::Band,
                    ViewKind::Factory,
                    ViewKind::Scope,
                    ViewKind::Work,
                    ViewKind::Leads,
                    ViewKind::Escalations,
                    ViewKind::Relay,
                    ViewKind::Team,
                ]
                .into_iter()
                .map(|kind| (kind, permissions.clone()))
                .collect(),
            },
        }
    }

    fn current(&self) -> Fact<ClientRegistration> {
        let Ok(db) = self.db.lock() else {
            return unknown(Owner::Panel);
        };
        let stored: rusqlite::Result<Option<(u32, String, String)>> = db
            .query_row(
                "SELECT version, generation, enrollment FROM panel_client_registry WHERE uid = ?1",
                [self.uid],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional();
        let Ok(Some((version, generation, enrollment))) = stored else {
            return unknown(Owner::Panel);
        };
        let Ok(generation) = serde_json::from_str(&generation) else {
            return unknown(Owner::Panel);
        };
        let Ok(enrollment) = serde_json::from_str(&enrollment) else {
            return unknown(Owner::Panel);
        };
        let registration = ClientRegistration {
            version,
            generation,
            enrollment,
        };
        if registration == Self::declaration(self.uid) {
            Fact::Verified(registration)
        } else {
            Fact::Disproved(Reason::new(Cause::WrongBinding, Owner::Panel))
        }
    }
}

impl Owners for PanelOwners {
    #[implements("FR-1620-AC-1")]
    fn attest(&self, invocation: Invocation, request: &Request) -> Fact<Attestation> {
        if invocation.peer.uid != self.uid || invocation.challenge.is_nil() {
            return Fact::Disproved(Reason::new(Cause::Forbidden, Owner::Panel));
        }
        match self.current() {
            Fact::Verified(registration) => Fact::Verified(Attestation {
                invocation,
                generation: registration.generation,
                request: request.clone(),
                enrollment: registration.enrollment,
                model: MODEL_REVISION.into(),
            }),
            Fact::Disproved(reason) => Fact::Disproved(reason),
            Fact::Unknown(reason) => Fact::Unknown(reason),
        }
    }

    fn enrollment(&self, client: &Reference, principal: &Reference) -> Fact<Enrollment> {
        match self.current() {
            Fact::Verified(registration)
                if &registration.enrollment.client == client
                    && &registration.enrollment.principal == principal =>
            {
                Fact::Verified(registration.enrollment)
            }
            Fact::Verified(_) => Fact::Disproved(Reason::new(Cause::WrongBinding, Owner::Panel)),
            Fact::Disproved(reason) => Fact::Disproved(reason),
            Fact::Unknown(reason) => Fact::Unknown(reason),
        }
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
