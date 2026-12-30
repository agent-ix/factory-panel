---
id: M65-RequestSharedRead
title: "Permission to request one shared read"
type: value_object
object: value_object
---
# [M65-RequestSharedRead] Permission to request one shared read

The admitted M65 input permits one protected request to the declared Board M50 shared-source interface. The view first compares the exact authorized session, selected scope and selection revision, source operation and key manifest, original client input or eligible clock occurrence and current session fence. Reserve the original view attempt, intent and stable request/lookup key in the same commit before submitting. An existing exact request or uncertain outcome preserves the original reservation. A proven identity conflict or an inapplicable request refuses. Revalidate the session fence and pending reservation immediately before dispatch.

M50 issues E222 after it records the original SourceRun. Verify the original observed E222 against the reserved attempt and stable key with M50-owned readback. M50 retains cache, quota, provider and winner authority, including E229 typed deferral without a live provider reservation. The view has no dispatch permission for a provider. Closing, expiration or reselection revokes the local association without making an external cancel request. Recovery reconciles the original request by its recorded lookup and supplies no authority for a replacement request.

## Properties

| Field | Type | Multiplicity | Constraints |
|---|---|---|---|
| original_input | JsonObject | 1..1 | |
| session_and_selection | JsonObject | 1..1 | |
| qualified_guard_snapshot | JsonObject | 1..1 | |
| read_attempt | JsonObject | 1..1 | |
| declared_read_operation | JsonObject | 1..1 | |
| owner_interface | JsonObject | 1..1 | |
| lookup_key | String | 1..1 | minLength: 1 |
