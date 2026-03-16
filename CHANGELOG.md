# Changelog

All notable changes to this project will be documented in this file.  
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) and follows the [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) format.

## [v1.0.0]

### Added

- **Fabric Management:**
  - `createNewFabric` — Create a new Matter fabric tied to the current user.
  - `getFabricById` / `getFabricByName` — Retrieve fabrics by ID or name.
  - `getGroupsAndFabrics` — Fetch all groups along with their associated fabrics.
  - `prepareFabricForMatterCommissioning` — Prepare a fabric for commissioning flow.

- **Matter Commissioning:**
  - `getCSRNonce` — Generate a CSR nonce for certificate signing.
  - `issueUserNoC` — Issue a Node Operational Certificate for a commissioned device.
  - `confirmUserNodeMapping` — Confirm the user-node mapping after commissioning.
  - `addNodeToMatterFabric` — Add a node to a Matter fabric.

- **Matter Node:**
  - `ESPRMNGMatterNode` — Matter-aware node class with endpoint, cluster, and attribute accessors.
  - `buildESPRMNGMatterNode` — Factory function to build a Matter node from shadow data.
  - `buildDevicesFromEndpoints` / `buildDevicesFromMatterMetadata` — Convert raw Matter metadata into SDK device models.
  - `getConnectivityFromShadow` — Determine device connectivity state from shadow data.

- **Matter Transport:**
  - `ESPRMNGMatterLocalTransport` — Local transport implementation for controlling Matter devices via native adapter.
  - `ESPRMNGMatterControlAdapterInterface` — Pluggable native adapter interface for iOS and Android.

- **Subscription:**
  - `MatterSubscriptionChannel` — Real-time device update channel with Matter-to-RMNG data transformation.
  - `transformMatterToRMNG` — Utility to convert Matter shadow updates into base SDK format.

- **Base SDK Re-export:**
  - All exports from `@espressif/rmng-base-sdk` are re-exported for single-import convenience.

This is the **initial release** of `@espressif/rmng-matter-sdk`, providing a complete Matter integration layer on top of the ESP RainMaker NG base SDK.
