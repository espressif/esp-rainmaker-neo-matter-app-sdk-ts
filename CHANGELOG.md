# Changelog

All notable changes to this project will be documented in this file.  
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) and follows the [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) format.

## [v1.1.0]

### Added

- **Fabric Management:**
  - `getFabricDetails` — Retrieve detailed fabric information including nodes and metadata.
  - `getNodesWithDetails` — Fetch all nodes in a fabric along with their metadata.
  - `issueNodeNoC` — Issue a Node Operational Certificate for a node during commissioning.
  - `startCommissioning` — Kick off the full Matter commissioning flow for a fabric.
  - `verifyNodeAssociation` — Verify a node's association with the current user's fabric.

- **Group Management:**
  - `convertToFabric` — Convert an existing group into a Matter fabric.
  - `getGroups` — Fetch the current user's groups.

- **User & Events:**
  - `getNodeDetails` — Fetch node details for the current user.
  - `EventSubscriptionModel` — Subscribe/unsubscribe/trigger handlers for user-scoped events.

- **Matter Commissioning:**
  - `ESPRMNGMatterCommissioningRequest` — Class representing an in-flight commissioning request.
  - `confirmMatterNodeCommissioning` — Confirm commissioning completion for a Matter node.

- **Matter Device & Param Model:**
  - `ESPRMNGMatterDevice`, `ESPRMNGMatterDeviceParam` — Matter-aware device and parameter classes with getters/setters.
  - `ESPRMNGService.getParam` — Retrieve a service parameter by name.
  - `getParams`, `getPrimaryParam`, `getValue`, `setValue` — Device/param accessors and control.

- **Matter Node Metadata:**
  - `getMatterMetadata` — Fetch and cache raw Matter metadata for a node.
  - `ESPRMNGMatterNodeStorage`, `ESPRMNGMatterLocalMetadataStorage` — Local caches for Matter node/metadata state.
  - `nodeCapabilities` helpers — `resolveRmngNodeCapabilityContext`, `isRmngPureMatterCapability`, `isRmngHybridMatterCapability`, `buildSyntheticPureMatterCapability`, and related utilities for classifying RainMaker/Matter node capabilities.

- **Cluster Registry:**
  - `registerClusterConfig`, `setClusterConfig`, `getClusterConfig`, `clearClusterConfig`, `getClusterRegistryEntry`, `encodeClusterParamValue` — Register per-cluster parameter resolvers that map Matter clusters to RainMaker device/service parameter models and encode UI values via cluster-specific resolvers.

- **Errors:**
  - `ESPRMNGMatterCommissioningError`, `ESPRMNGMatterFabricError` — Dedicated error types for commissioning and fabric flows.

### Changed

- **Backend API alignment:** Request/response models and helpers updated to match the latest RMNG backend API contracts across fabric, group, user, and node endpoints.

- **Matter subscription channel:** `MatterSubscriptionChannel` now accepts the fabric ID resolver via `setFabricIdResolver` (late binding) instead of requiring it at construction. The platform adapter type is now `ESPRMNGMatterAdapter` (the old `ESPRMNGMatterSubscriptionAdapter` is retained as a deprecated alias).

- **Type layout:** `src/types/` has been reorganized from flat files (`input.ts`, `output.ts`, `matter.ts`, `subscription.ts`, `ESPRMNGMatterNode.ts`) into topic-based directories (`types/io/`, `types/node/`, `types/param/`, `types/subscription/`, `types/fabric/`). Consumers importing via the package root are unaffected; deep-path imports must be updated.

### Removed

- **Local transport:** `ESPRMNGMatterLocalTransport` and the `src/utils/helpers/matterLocalTransport` helpers have been removed. `MATTER_LOCAL_TRANSPORT_KEY` is no longer re-exported from the package root. Local device control is now expected via the pluggable `ESPRMNGMatterControlAdapterInterface`.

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
  - `ESPRMNGMatterControlAdapterInterface` — Pluggable native adapter interface for iOS and Android.

- **Subscription:**
  - `MatterSubscriptionChannel` — Real-time device update channel with Matter-to-RMNG data transformation.
  - `transformMatterToRMNG` — Utility to convert Matter shadow updates into base SDK format.

- **Base SDK Re-export:**
  - All exports from `@espressif/rmng-base-sdk` are re-exported for single-import convenience.

This is the **initial release** of `@espressif/rmng-matter-sdk`, providing a complete Matter integration layer on top of the ESP RainMaker NG base SDK.
