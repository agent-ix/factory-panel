---
id: FR-033
title: Program leads
type: FR
relationships:
  - target: "ix://agent-ix/factory-panel/US-001"
    type: implements
  - target: "ix://agent-ix/factory-panel/FR-006"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-027"
    type: traces_to
---
# FR-033: Program leads

## Description

The Leads pane SHALL show the roster for each program the session belongs to. A lead retains its assigned tickets even when the session is idle.

## Behavior

- The pane SHALL use the session's program list and SHALL read `ix-board --json lead list --program <name>` once per program through the shared one-minute gate, with a 45-second timeout. Scope SHALL share that read when its owners are visible.
- The pane SHALL keep programs separate and group their leads by host. It SHALL show all hosts unless the user explicitly chose local hosts.
- The panel SHALL use ix-board's responsibility and attention fields. It SHALL NOT infer a wake, claim a ticket or send a message.

## Acceptance Criteria

| ID | Criteria | Verification |
| --- | --- | --- |
| FR-033-AC-1 | A visible view reads the roster on demand. Reports with a wrong program, mismatched host, duplicate lane or invalid time are rejected. Partial reports and old data are marked. | Test |
| FR-033-AC-2 | One blank line separates adjacent visible hosts. A host folds and shows lead count, attention count and occupied/total slots. Missing capacity stays unknown. The attention filter includes unknowns and preserves totals. | Test |
| FR-033-AC-3 | A compact header identifies the program once without a roster count. Each collapsed lead fits one line with a session icon, name, done/total counter and age. Show activity when space permits. Keep ticket identifiers and titles out of the summary. | Test |
| FR-033-AC-4 | Opening a lead shows tickets in assignment order with PR numbers and status. Keep long URLs out of the summary and show each warning once. Further disclosure provides full titles, identity, execution, progress, reviews, workers and recovery history without another command. | Test |
| FR-033-AC-5 | Scope's owners toggle shows each matching ticket's lead and responsibility using ticket identifiers or project IDs. Names alone never match. | Test |

## Dependencies

- ix-board 0.22.0 or later supplies the program lead list.
