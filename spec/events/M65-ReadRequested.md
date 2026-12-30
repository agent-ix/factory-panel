---
id: M65-ReadRequested
title: "Explicit view read requested"
type: event
object: event
relationships:
  - type: uses_envelope
    target: ix://agent-ix/dev-team/factory-event-envelope
---
# [M65-ReadRequested] Explicit view read requested

The authenticated participating client records a user request for a read of the exact current selected view. The event names the proposed view-local attempt and the requested shared-source operation. Admission may reserve that attempt once or join the exact existing association. M50 owns the separate E222 receipt.

This factory-panel event is local to M65 and has no numbered catalogue allocation. Its envelope subject is the same issuer-qualified ViewSession, and the subject revision is the exact selected view revision. Verify issuer, original input and immutable occurrence under FR-020. [FR-1620](../machines/FR-1620.md)

## Properties

| Field | Type | Multiplicity | Constraints |
|---|---|---|---|
| occurred_at | Timestamp | 1..1 | |
| view_session | JsonObject | 1..1 | |
| selection_revision | JsonObject | 1..1 | |
| read_attempt | JsonObject | 1..1 | |
| operation | JsonObject | 1..1 | |

## Schema

```json
{
  "type": "object",
  "required": [
    "occurred_at",
    "view_session",
    "selection_revision",
    "read_attempt",
    "operation"
  ],
  "properties": {
    "occurred_at": {
      "type": "string",
      "format": "date-time"
    },
    "view_session": {
      "type": "object",
      "title": "ViewSession",
      "minProperties": 1
    },
    "selection_revision": {
      "type": "object",
      "title": "Revision",
      "minProperties": 1
    },
    "read_attempt": {
      "type": "object",
      "title": "ViewReadAttempt",
      "minProperties": 1
    },
    "operation": {
      "type": "object",
      "title": "SourceOperation",
      "minProperties": 1
    }
  },
  "additionalProperties": false
}
```
