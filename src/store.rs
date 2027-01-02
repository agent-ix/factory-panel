// SPDX-License-Identifier: MIT
//! SQLite custody of original actions, projections, inbox, and outbox.

use std::path::Path;

use rusqlite::{Connection, OptionalExtension, Transaction, params};
use serde::{Serialize, de::DeserializeOwned};
use uuid::Uuid;

use crate::m65::{evidence::Event, model::*, transition::Transition};
use crate::wire::{Action, ActionRecord, Code, Disposition, EffectStatus};

const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS views (id TEXT PRIMARY KEY, client TEXT NOT NULL, kind TEXT NOT NULL, slot TEXT NOT NULL, phase TEXT NOT NULL, data TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS live_slots ON views(client, kind, slot) WHERE phase != 'Closed';
CREATE TABLE IF NOT EXISTS actions (id TEXT PRIMARY KEY, client TEXT NOT NULL, action TEXT NOT NULL, outcome TEXT NOT NULL, acknowledged INTEGER NOT NULL DEFAULT 0, intent_id TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, original TEXT NOT NULL, operation TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS inbox (id TEXT PRIMARY KEY, view_id TEXT NOT NULL, original TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS outbox (lookup TEXT PRIMARY KEY, intent TEXT NOT NULL, phase TEXT NOT NULL, status TEXT NOT NULL);
";
const MAX_PENDING: u32 = 128;

pub(crate) struct Store {
    db: Connection,
}

#[derive(Clone)]
pub(crate) struct Item {
    pub effect: Effect,
    pub status: EffectStatus,
}

fn fail(_err: impl std::error::Error) -> Code {
    Code::Store
}
fn encode<T: Serialize>(data: &T) -> Result<String, Code> {
    serde_json::to_string(data).map_err(fail)
}
fn decode<T: DeserializeOwned>(text: String) -> Result<T, Code> {
    serde_json::from_str(&text).map_err(fail)
}

pub(crate) fn client_key(binding: &Enrollment) -> Result<String, Code> {
    encode(&(
        binding.client.owner,
        &binding.client.id,
        binding.principal.owner,
        &binding.principal.id,
    ))
}

fn view_client(view: &View) -> Result<String, Code> {
    encode(&(
        view.client.owner,
        &view.client.id,
        view.principal.owner,
        &view.principal.id,
    ))
}

fn event_key(event: &Event) -> Result<String, Code> {
    encode(&event.original)
}

fn phase(status: &EffectStatus) -> &'static str {
    match status {
        EffectStatus::Ready => "ready",
        EffectStatus::Started => "started",
        EffectStatus::Pending => "pending",
        EffectStatus::Suppressed => "suppressed",
        EffectStatus::Settled { .. } => "settled",
        EffectStatus::Refused { .. } => "refused",
    }
}

impl Store {
    pub fn open(path: &Path) -> Result<Self, Code> {
        let db = Connection::open(path).map_err(fail)?;
        db.busy_timeout(std::time::Duration::from_secs(2))
            .map_err(fail)?;
        let schema: i32 = db
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(fail)?;
        if !matches!(schema, 0 | 1 | 2) {
            return Err(Code::Store);
        }
        db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;")
            .map_err(fail)?;
        db.execute_batch(SCHEMA).map_err(fail)?;
        if schema < 2 {
            let has_intent_id = {
                let mut stmt = db.prepare("PRAGMA table_info(actions)").map_err(fail)?;
                let columns = stmt
                    .query_map([], |row| row.get::<_, String>(1))
                    .map_err(fail)?;
                columns
                    .collect::<Result<Vec<_>, _>>()
                    .map_err(fail)?
                    .iter()
                    .any(|column| column == "intent_id")
            };
            if !has_intent_id {
                db.execute_batch(
                    "ALTER TABLE actions ADD COLUMN intent_id TEXT NOT NULL DEFAULT '';",
                )
                .map_err(fail)?;
            }
            let tx = db.unchecked_transaction().map_err(fail)?;
            let legacy = {
                let mut stmt = tx
                    .prepare("SELECT id, action FROM actions ORDER BY rowid")
                    .map_err(fail)?;
                stmt.query_map([], |row| {
                    Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
                })
                .map_err(fail)?
                .collect::<Result<Vec<_>, _>>()
                .map_err(fail)?
            };
            for (id, encoded) in legacy {
                let mut action: Action = decode(encoded)?;
                if action.intent_id().is_nil() {
                    action.set_intent_id(Uuid::new_v4());
                }
                let encoded = encode(&action)?;
                tx.execute(
                    "UPDATE actions SET action=?1, intent_id=?2 WHERE id=?3",
                    params![encoded, action.intent_id().to_string(), id],
                )
                .map_err(fail)?;
            }
            tx.execute_batch("CREATE UNIQUE INDEX IF NOT EXISTS action_intents ON actions(client,intent_id); PRAGMA user_version = 2;")
                .map_err(fail)?;
            tx.commit().map_err(fail)?;
        }
        Ok(Self { db })
    }

    pub fn view(&self, id: ViewId) -> Result<Option<View>, Code> {
        self.db
            .query_row(
                "SELECT data FROM views WHERE id = ?1",
                [id.0.to_string()],
                |r| r.get(0),
            )
            .optional()
            .map_err(fail)?
            .map(decode)
            .transpose()
    }

    pub fn live(&self, client: &str, kind: ViewKind, slot: &str) -> Result<Option<View>, Code> {
        self.db.query_row("SELECT data FROM views WHERE client = ?1 AND kind = ?2 AND slot = ?3 AND phase != 'Closed'",
            params![client, encode(&kind)?, slot], |r| r.get(0)).optional().map_err(fail)?.map(decode).transpose()
    }

    pub fn views(&self) -> Result<Vec<View>, Code> {
        let mut stmt = self
            .db
            .prepare("SELECT data FROM views WHERE phase != 'Closed' ORDER BY rowid")
            .map_err(fail)?;
        stmt.query_map([], |r| r.get(0))
            .map_err(fail)?
            .map(|r| decode(r.map_err(fail)?))
            .collect()
    }

    pub fn prepare(&self, client: &str, action: Action) -> Result<ActionRecord, Code> {
        let encoded_action = encode(&action)?;
        let intent_id = action.intent_id().to_string();
        let original: Option<(String, String)> = self
            .db
            .query_row(
                "SELECT id, action FROM actions WHERE client = ?1 AND intent_id = ?2",
                params![client, intent_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map_err(fail)?;
        if let Some((original, original_action)) = original {
            if original_action != encoded_action {
                return Err(Code::Conflict);
            }
            let id = Uuid::parse_str(&original).map_err(fail)?;
            return self.action(client, ActionId(id));
        }
        let open: u32 = self
            .db
            .query_row(
                "SELECT count(*) FROM actions WHERE client = ?1 AND acknowledged = 0",
                [client],
                |r| r.get(0),
            )
            .map_err(fail)?;
        if open >= MAX_PENDING {
            return Err(Code::Limit);
        }
        let id = ActionId(Uuid::new_v4());
        let disposition = Disposition::Prepared;
        self.db
            .execute(
                "INSERT INTO actions(id,client,action,outcome,intent_id) VALUES(?1,?2,?3,?4,?5)",
                params![
                    id.0.to_string(),
                    client,
                    encoded_action,
                    encode(&disposition)?,
                    intent_id
                ],
            )
            .map_err(fail)?;
        Ok(ActionRecord {
            id,
            action,
            disposition,
            effect_status: None,
        })
    }

    pub fn action(&self, client: &str, id: ActionId) -> Result<ActionRecord, Code> {
        let (action, outcome): (String, String) = self
            .db
            .query_row(
                "SELECT action,outcome FROM actions WHERE id = ?1 AND client = ?2",
                params![id.0.to_string(), client],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map_err(fail)?
            .ok_or(Code::NotFound)?;
        let disposition = decode(outcome)?;
        let effect_status = match &disposition {
            Disposition::Applied {
                effect: Some(key), ..
            } => self.status(*key)?,
            _ => None,
        };
        Ok(ActionRecord {
            id,
            action: decode(action)?,
            disposition,
            effect_status,
        })
    }

    pub fn pending_actions(&self, client: &str) -> Result<Vec<ActionRecord>, Code> {
        let mut stmt = self
            .db
            .prepare("SELECT id FROM actions WHERE client = ?1 AND acknowledged = 0 ORDER BY rowid")
            .map_err(fail)?;
        stmt.query_map([client], |r| r.get::<_, String>(0))
            .map_err(fail)?
            .map(|r| {
                let id = Uuid::parse_str(&r.map_err(fail)?).map_err(fail)?;
                self.action(client, ActionId(id))
            })
            .collect()
    }

    pub fn acknowledge(&self, client: &str, id: ActionId) -> Result<(), Code> {
        let a = self.action(client, id)?;
        if a.disposition == Disposition::Prepared
            || matches!(
                a.effect_status,
                Some(EffectStatus::Ready | EffectStatus::Started | EffectStatus::Pending)
            )
        {
            return Err(Code::Pending);
        }
        self.db
            .execute(
                "UPDATE actions SET acknowledged=1 WHERE client=?1 AND id=?2",
                params![client, id.0.to_string()],
            )
            .map_err(fail)?;
        Ok(())
    }

    pub fn original(&self, event: &Event) -> Result<bool, Code> {
        let identity = event_key(event)?;
        let saved: Option<String> = self
            .db
            .query_row(
                "SELECT original FROM events WHERE id = ?1",
                [&identity],
                |r| r.get(0),
            )
            .optional()
            .map_err(fail)?;
        if let Some(saved) = saved {
            return if saved == encode(event)? {
                Ok(true)
            } else {
                Err(Code::Conflict)
            };
        }
        let inbox: Option<String> = self
            .db
            .query_row(
                "SELECT original FROM inbox WHERE id = ?1",
                [&identity],
                |r| r.get(0),
            )
            .optional()
            .map_err(fail)?;
        if let Some(saved) = inbox
            && saved != encode(event)?
        {
            return Err(Code::Conflict);
        }
        Ok(false)
    }

    pub fn buffer(&self, event: &Event) -> Result<(), Code> {
        if self.original(event)? {
            return Ok(());
        }
        let count: u32 = self
            .db
            .query_row(
                "SELECT count(*) FROM inbox WHERE view_id=?1",
                [event.subject.0.to_string()],
                |r| r.get(0),
            )
            .map_err(fail)?;
        if count >= MAX_PENDING {
            return Err(Code::Limit);
        }
        self.db
            .execute(
                "INSERT OR IGNORE INTO inbox(id,view_id,original) VALUES(?1,?2,?3)",
                params![
                    event_key(event)?,
                    event.subject.0.to_string(),
                    encode(event)?
                ],
            )
            .map_err(fail)?;
        Ok(())
    }

    pub fn buffered(&self, view: ViewId) -> Result<Vec<Event>, Code> {
        let mut stmt = self
            .db
            .prepare("SELECT original FROM inbox WHERE view_id = ?1 ORDER BY rowid")
            .map_err(fail)?;
        stmt.query_map([view.0.to_string()], |r| r.get(0))
            .map_err(fail)?
            .map(|r| decode(r.map_err(fail)?))
            .collect()
    }

    pub fn commit(
        &mut self,
        event: Option<&Event>,
        transition: Option<&Transition>,
        action: Option<(&str, ActionId, &Disposition)>,
        original_view: Option<&View>,
    ) -> Result<(), Code> {
        let tx = self.db.transaction().map_err(fail)?;
        if let (Some(event), Some(transition)) = (event, transition) {
            tx.execute(
                "INSERT INTO events(id,original,operation) VALUES(?1,?2,?3)",
                params![
                    event_key(event)?,
                    encode(event)?,
                    transition.binding.operation
                ],
            )
            .map_err(fail)?;
            tx.execute("DELETE FROM inbox WHERE id=?1", [event_key(event)?])
                .map_err(fail)?;
            if let Some(next) = &transition.next {
                Self::write_view(&tx, next, original_view)?;
            }
            for effect in &transition.effects {
                let count: u32 = tx
                    .query_row(
                        "SELECT count(*) FROM outbox WHERE phase IN ('ready','started','pending')",
                        [],
                        |r| r.get(0),
                    )
                    .map_err(fail)?;
                if count >= MAX_PENDING {
                    return Err(Code::Limit);
                }
                tx.execute(
                    "INSERT INTO outbox(lookup,intent,phase,status) VALUES(?1,?2,'ready',?3)",
                    params![
                        effect.lookup().0.to_string(),
                        encode(effect)?,
                        encode(&EffectStatus::Ready)?
                    ],
                )
                .map_err(fail)?;
            }
        }
        if let Some((client, id, outcome)) = action {
            let changed = tx
                .execute(
                    "UPDATE actions SET outcome=?1 WHERE id=?2 AND client=?3 AND outcome=?4",
                    params![
                        encode(outcome)?,
                        id.0.to_string(),
                        client,
                        encode(&Disposition::Prepared)?
                    ],
                )
                .map_err(fail)?;
            if changed != 1 {
                return Err(Code::Conflict);
            }
        }
        tx.commit().map_err(fail)
    }

    fn write_view(tx: &Transaction<'_>, view: &View, prior: Option<&View>) -> Result<(), Code> {
        let phase = match view.phase {
            Phase::Closed => "Closed",
            _ => "Live",
        };
        if let Some(prior) = prior {
            let changed = tx
                .execute(
                    "UPDATE views SET data=?1, phase=?2 WHERE id=?3 AND data=?4",
                    params![encode(view)?, phase, view.id.0.to_string(), encode(prior)?],
                )
                .map_err(fail)?;
            if changed != 1 {
                return Err(Code::Conflict);
            }
        } else {
            let count: u32 = tx
                .query_row(
                    "SELECT count(*) FROM views WHERE phase!='Closed'",
                    [],
                    |r| r.get(0),
                )
                .map_err(fail)?;
            if count >= MAX_PENDING {
                return Err(Code::Limit);
            }
            tx.execute(
                "INSERT INTO views(id,client,kind,slot,phase,data) VALUES(?1,?2,?3,?4,?5,?6)",
                params![
                    view.id.0.to_string(),
                    view_client(view)?,
                    encode(&view.kind)?,
                    view.slot,
                    phase,
                    encode(view)?
                ],
            )
            .map_err(fail)?;
        }
        Ok(())
    }

    pub fn items(&self) -> Result<Vec<Item>, Code> {
        let mut stmt = self.db.prepare("SELECT intent,status FROM outbox WHERE phase IN ('ready','started','pending') ORDER BY rowid").map_err(fail)?;
        stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
            .map_err(fail)?
            .map(|r| {
                let (intent, status) = r.map_err(fail)?;
                Ok(Item {
                    effect: decode(intent)?,
                    status: decode(status)?,
                })
            })
            .collect()
    }

    pub fn status(&self, key: LookupKey) -> Result<Option<EffectStatus>, Code> {
        self.db
            .query_row(
                "SELECT status FROM outbox WHERE lookup=?1",
                [key.0.to_string()],
                |r| r.get(0),
            )
            .optional()
            .map_err(fail)?
            .map(decode)
            .transpose()
    }

    pub fn set_status(&self, item: &Item, status: EffectStatus) -> Result<(), Code> {
        let changed = self
            .db
            .execute(
                "UPDATE outbox SET phase=?1,status=?2 WHERE lookup=?3 AND status=?4",
                params![
                    phase(&status),
                    encode(&status)?,
                    item.effect.lookup().0.to_string(),
                    encode(&item.status)?
                ],
            )
            .map_err(fail)?;
        if changed != 1 {
            return Err(Code::Conflict);
        }
        Ok(())
    }
}
