---
id: M65-ForwardOwnerCommand
title: "Permission to hand off one authorized view command"
type: value_object
object: value_object
---
# [M65-ForwardOwnerCommand] Permission to hand off one authorized view command

E265 permits one forwarding of the original typed intent to its declared owner interface. Support exact Relay M17 message requests and M23 decision-answer requests. Compare the authenticated operator and originating ViewSession revision, the typed command and issuer-qualified target with expected revision, and live owner authorization. Reserve the original intent, key and independently known lookup prior to submission. Revalidate current scope, intended owner and reservation before forwarding. The owning adapter checks the original identity and its own current rule.

Read back the actual owner's original receipt or refusal by the stable lookup. An uncertain submission retains the original intent and never supplies another forward. An exact replay observes the recorded disposition. A changed original or wrong target is refused. This permission ends at delivery to the owning interface. Owner business effects, provider calls and authoritative result publication remain with their owning machines. The view observes those results through qualified read or invalidation.

## Properties

| Field | Type | Multiplicity | Constraints |
|---|---|---|---|
| original_intent | JsonObject | 1..1 | |
| origin_view | JsonObject | 1..1 | |
| authenticated_operator | JsonObject | 1..1 | |
| command_and_target_revision | JsonObject | 1..1 | |
| qualified_owner_admission | JsonObject | 1..1 | |
| owner_interface | JsonObject | 1..1 | |
| lookup_key | String | 1..1 | minLength: 1 |
