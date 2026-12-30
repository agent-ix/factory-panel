---
id: M65-RefreshDue
title: "Configured view refresh due"
type: event
object: event
relationships:
  - type: uses_envelope
    target: ix://agent-ix/dev-team/factory-event-envelope
---
# [M65-RefreshDue] Configured view refresh due

The authorized client clock records the original due fact for one exact active ViewSession, selection revision and configured refresh instance. Bind the original declaration revision, clock domain, scheduled instance and designated read attempt. A due fact makes only a read request eligible for admission. M50 owns the separate E222 receipt.

This factory-panel event is local to M65 and has no numbered catalogue allocation. Its envelope subject is the same issuer-qualified ViewSession, and the subject revision is the exact selected view revision. Verify issuer, original input and immutable occurrence under FR-020. [FR-1620](../machines/FR-1620.md)

## Properties

| Field | Type | Multiplicity | Constraints |
|---|---|---|---|
| occurred_at | Timestamp | 1..1 | |
| view_session | JsonObject | 1..1 | |
| selection_revision | JsonObject | 1..1 | |
| read_attempt | JsonObject | 1..1 | |
| operation | JsonObject | 1..1 | |
| refresh_deadline | JsonObject | 1..1 | |

## Schema

```json
{
  "type": "object",
  "required": [
    "occurred_at",
    "view_session",
    "selection_revision",
    "read_attempt",
    "operation",
    "refresh_deadline"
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
    },
    "refresh_deadline": {
      "type": "object",
      "title": "DeadlineRef",
      "minProperties": 1
    }
  },
  "additionalProperties": false
}
```
