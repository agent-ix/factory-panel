---
id: US-009
title: Let an agent set what the panel shows
type: US
relationships:
  - target: "ix://agent-ix/factory-panel/FR-010"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-011"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-012"
    type: traces_to
---
# US-009: Let an agent set what the panel shows

## Story

**As a** coordinator agent of a program
**I want** to set my program's scope with ix-board, and have every panel of the program follow it
**So that** what the panel shows is defined once, where the program is, and needs no file of the panel's and no command only a person can type.

## Context

An agent cannot type `/factory`. The panel's skill (`skills/factory-panel/SKILL.md`) tells it to run `ix-board scope set --program <P> <name|ref>...`, to check `ix-board --json program list --mine`, and when to ask the user to type a `/factory` command. A pane whose user chose a scope keeps that choice until `/factory reset`.

## Acceptance Examples (Illustrative)

### US-009-EX-1: An agent changes the scope

- **Given** a coordinator runs `ix-board scope set --program QSL "Release Train"`
- **When** 30 seconds pass with the Scope pane on screen
- **Then** the pane shows Release Train's progress, and `progress.json` names that scope for the session
