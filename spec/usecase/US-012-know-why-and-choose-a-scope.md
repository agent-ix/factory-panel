---
id: US-012
title: Know why this scope is shown and choose one
type: US
relationships:
  - target: "ix://agent-ix/factory-panel/FR-019"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-020"
    type: traces_to
---
# US-012: Know why this scope is shown and choose one

## Story

**As a** user of the mod
**I want** the Scope pane to say why this scope is shown, and `/factory scope <name>` to show an initiative, project or ticket by name
**So that** I am never unsure whether I am looking at my program's scope, my own choice, or every lane's, and I can follow any scope by its name.

## Context

The Scope pane shows the user's choice for the pane, else the program's scope, else the scope of every lane of the selected teams. A scope is ordered refs that ix-board resolves; the mod adds no grouping of its own and matches no name itself.

## Acceptance Examples (Illustrative)

### US-012-EX-1: The reason in one line

- **Given** the user typed `/factory scope Release Train`
- **When** the Scope pane draws
- **Then** its banner reads `your choice: Release Train`

### US-012-EX-2: The program's scope

- **Given** the coordinator ran `ix-board scope set --program QSL "FSL Alpha"`
- **When** the Scope pane draws in a session of that program
- **Then** the pane shows FSL Alpha's progress and the Work tab only its tickets
