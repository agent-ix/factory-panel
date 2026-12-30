---
id: subject_m65
title: "M65 view session"
type: entity
object: entity
---

# [subject_m65] M65 view session

The participating client issues the ViewSession identity and durably binds it to one registered client, authenticated principal and view definition. Each admitted E485 opens one immutable selection revision for that session. A result joins the original request and revision together. A selected scope also records its authority, winning provenance and exact program revision.

The local read reservation binds the exact ViewSession and selection revision, proposed attempt identity, original explicit or clock input, authorized scope and keys, and stable owner request key before submission. Exact E222 readback attaches the Board-owned SourceRun to that original reservation under the same fence. Closing invalidates only the original local association. Observations retain their original issuer, identity, reading and source times, coverage and dependency evidence. Last-good evidence can be displayed only in the same authorized scope and program revision. Recovery follows the original records.

## Properties

| Field | Type | Multiplicity | Constraints |
|---|---|---|---|
| session_id | String | 1..1 | identity |
| authenticated_principal | JsonObject | 1..1 | |
| registered_client | JsonObject | 1..1 | |
| view_definition | JsonObject | 1..1 | |
| selection_revision | String | 0..1 | minLength: 1 |
| original_selection_request | JsonObject | 0..1 | |
| selected_scope | JsonObject | 0..1 | |
| selected_program_revision | JsonObject | 0..1 | |
| scope_provenance | JsonObject | 0..1 | |
| local_read_reservation | JsonObject | 0..1 | |
| active_read_attempt | JsonObject | 0..1 | |
| displayed_observations | JsonObject | 0..* | |
| last_good_observations | JsonObject | 0..* | |
| last_authorized_client_contact | JsonObject | 0..1 | |

Local projection fields describe the bound owner facts and are not event payloads. An unbound optional field is unavailable evidence.
