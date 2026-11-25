# OSS Readiness Review: `src/` Comments

Scope: every comment in `src/`, checked for wording that is not ready for open source, that doesn't match this SDK, or that is out of scope.

## Summary

Clean:

- No TODO/FIXME/HACK markers.
- No internal URLs, ticket IDs or secrets.
- No `console.log` calls, `@ts-ignore` or `eslint-disable` suppressions.
- The only external import is `@espressif/rainmaker-neo-base-sdk`, which matches the package.
- SPDX headers are consistent (`Apache-2.0`).

Needs work:

- References to an internal "classic SDK" and a "previous implementation".
- Citations of a spec document that isn't in the repo.
- Comments that describe the RM-Home app's Android, iOS and HeadlessJS flow.

Not reviewed: the non-comment code, and `rmng_matter_mapping.runtime.json` beyond its first keys.

## 1. Not OSS-ready: internal history

| Location | Comment | Fix |
|---|---|---|
| `src/ESPRMNeoMatterBase.ts:38` | "…what made the previous implementation reach half the SDK from one class" | Rewrite as plain rationale: "Keep this class config-only so it does not couple to the rest of the SDK." |
| `src/ESPRMNeoMatterNode.ts:109` | "…matching the classic SDK" | Drop it, or name the actual shape. |
| `src/types/node/index.ts:51` | "Mirrors the classic SDK: intentionally `undefined`…" | Keep the reason `attributeId` is undefined and remove the "classic SDK" reference. |
| `src/services/ESPRMNeoMatterTransport/ESPRMNeoMatterControlAdapterInterface.ts:79` | "…shape-compatibility with the classic SDK" | Say it is kept for adapters that expose a subscribe bridge, or remove `subscribe?` if unused. |
| `src/mapping/raise.ts:10, 14, 204, 546` and `src/mapping/README.md:26` | "spec §4.3", "§3.6", "§5.4", "§4.4" | The spec isn't in the repo. Publish it and link it, or inline the rules and drop the section numbers. |
| `src/types/io/output.ts:93` | "`matter_user_id` is the legacy RainMaker name…" | Fine if the cloud really returns both fields. Confirm. |

## 2. Mismatch or out of scope: app and platform leakage

This SDK sits on the base SDK, but several comments describe the RM-Home React Native app's Android and iOS split.

| Location | Issue | Fix |
|---|---|---|
| `src/methods/ESPRMNeoFabric/StartCommissioning.ts:74, 262–285, 354` | "Android headless path", "On iOS they all land…", "iOS echoes it back as `neoNodeId`". | Describe the behaviour, for example "adapter-confirmed vs SDK-confirmed". |
| `StartCommissioning.ts:263, 270` and the `"HEADLESS_JS"` check (~`:269`) | Mentions `HeadlessJS` in comments, and the code compares `source === "HEADLESS_JS"`. | Rename the string or document it as an adapter-supplied source. It is a code contract, so this is a decision for you. |
| `src/utils/helpers/commissioning.ts:153` | Names the app task `rmneoMatterConfirmCommissionTask`. | Say "an app-side confirm task that may have already consumed the single-use request". |
| `src/services/ESPRMNeoMatterHelpers/CommissioningRequestHelpers.ts:138–139, 252–253` | "iOS SDK-driven flow", "Android headless flow", and `confirmPureMatterNode`. | Use neutral wording. Check that `confirmPureMatterNode` exists in this repo. |
| `src/services/ESPRMNeoMatterHelpers/BuildMatterNodeModel.ts:136–137` | "Android confirm payload", "iOS / stored fixtures". | Say "array form" and "keyed-map form". |
| `src/services/ESPRMNeoMatterHelpers/BuildNodeConfigPayload.ts:44` | "Android confirm payload". | Same as above. |
| `src/mapping/raise.ts:620` | "(Android confirm payload)". | Same as above. |
| `src/types/io/input.ts:106` | "bridges this to React Native / native discovery modules". | Mild. Use "a native discovery module" so the SDK doesn't imply a framework. |

## 3. Check, probably fine

- **AWS IoT wording**: `ESPRMNeoMatterBase.ts:98`, `MatterSubscriptionChannel.ts:231`, `DerivedShadowRelay.ts:11`, `DerivedNodeModel.ts:147`, `constants.ts:126` and `input.ts:152`. This is accurate for RainMaker. If the base SDK doesn't document the shadow channel publicly, say "device shadow".
- **"Legacy shape"**: `nodeCapabilities.ts:88` and `output.ts:34`. Fine if the base SDK type really still uses the old shape.

## Suggested next step

Rewrite the platform and "classic SDK" comments with neutral wording in about 12 files. These are comment-only edits. Leave the `HEADLESS_JS` string until it's decided whether to rename it.
