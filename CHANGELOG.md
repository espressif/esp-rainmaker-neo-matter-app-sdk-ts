# Changelog

All notable changes to this project will be documented in this file.  
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) and follows the [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) format.

## [1.0.1]

### Fixed

- `package-lock.json` resolved `@espressif/rainmaker-neo-base-sdk` from a local tarball (`local-sdks/...`) that is not part of the repository, so `npm ci` failed on a clean checkout and in CI. The dependency now resolves from the npm registry.
- The `1.0.0` package on npm was published without the compiled `dist/` output as a consequence of that install failure. `1.0.1` is the first usable release; `1.0.0` should not be installed.

## [1.0.0]

First public release of `@espressif/rainmaker-neo-matter-sdk`: the Matter layer on top of the ESP RainMaker Neo base SDK, covering fabric management, commissioning, certificate handling, pure-Matter node modelling, local control over the Matter fabric and real-time updates.

### Added

#### Fabric Management

- `ESPRMNeoUser.createNewFabric`, `getFabricById`, `getFabricByName` — create and look up Matter fabrics tied to the current user.
- `ESPRMNeoUser.getGroups` — returns Matter-capable groups as `ESPRMNeoFabric` instances alongside plain groups.
- `ESPRMNeoGroup.convertToFabric` and `ESPRMNeoUser.prepareFabricForMatterCommissioning` — promote a group to a Matter fabric and make it ready for commissioning.
- `ESPRMNeoFabric.getFabricDetails` — fabric metadata including root CA, IPK and node membership.

#### Matter Commissioning

- `ESPRMNeoFabric.initiateNodeAssociation` (alias `getCSRNonce`), `verifyNodeAssociation`, `addNodeToMatterFabric` — the node-association and attestation exchange against `/v1/groups/{groupId}/node-assoc-requests`.
- `ESPRMNeoFabric.issueUserNoC` and `issueNodeNoC` — controller and device Node Operational Certificate issuance; `issueNodeNoC` returns an `ESPRMNeoMatterCommissioningRequest`.
- `ESPRMNeoFabric.confirmUserNodeMapping` / `confirmUserNodeMappingWithRetry` and `ESPRMNeoMatterCommissioningRequest.confirmMatterNodeCommissioning` — confirm the commissioned node. Pure Matter nodes are tagged `capabilities: ["matter"]`; hybrid RainMaker + Matter nodes are recognised from the commissioning metadata and confirmed without the tag.
- `ESPRMNeoFabric.startCommissioning` — the SDK-driven flow for platforms whose native controller hands the whole sequence to the SDK, with typed progress events and a typed `MISSING_FABRIC_CREDENTIALS` error.
- After a successful confirm the SDK writes the node's config to the cloud on a best-effort basis with bounded retries over the cloud's confirm-to-config consistency window; commissioning never fails because of it.

#### Node Config Channel

- `ESPRMNeoFabric.setNodeConfig` / `getNodeConfig` — the metadata channel for pure Matter nodes (`PUT`/`GET /v1/groups/{groupId}/nodes/{nodeId}/config`); `getNodeConfig` resolves `null` before the first write.
- `buildMatterNodeConfigPayload` — the compressed Matter pass-through form (`data_model: "matter"`, endpoints with device types and server/client clusters) built from native commissioning metadata.
- Derived node configs — with `ESPRMNeoMatterBaseConfig.derivedNodeConfig` the SDK instead raises a RainMaker-shaped config (`data_model: "default"`, `origin: { type: "derived", source: "matter" }`, standard device and param types) from the endpoint tree. `buildNodeConfigPayload` picks the form; `buildDerivedNodeConfigPayload` and `raiseNodeConfig` expose the raising engine.

#### Matter Node Model

- `ESPRMNeoMatterNode` — a node compiled from cluster topology through the app-supplied cluster registry, or read back from a stored derived config (`fromDerivedNodeConfig`) with every param bound to its Matter attribute(s) through the mapping. Endpoint 0 becomes the hidden Matter metadata service; the node controls over `matter_local` and subscribes on the `matter` channel.
- `ESPRMNeoFabric.getNodesWithDetails` / `getNodeDetails` — capability-aware resolution: pure Matter nodes become `ESPRMNeoMatterNode`, hybrid and RainMaker nodes take the base SDK path, Matter-hex aliases of hybrid things are skipped, and a failing node is dropped instead of failing the list.
- Cluster registry — `registerClusterConfig`, `setClusterConfig`, `getClusterConfig`, `clearClusterConfig`, `getClusterRegistryEntry`, `encodeClusterParamValue`; the same `ClusterConfigMap` shape as the classic RainMaker Matter SDK.
- Capability helpers — `resolveRmneoNodeCapabilityContext`, `isRmneoPureMatterCapability`, `isRmneoHybridMatterCapability`, `isMatterOperationalHexNodeId`, `isRainmakerThingNodeId`, plus the corrected `node_details` wire type (`capabilities` is a string array with a `capability_details` sibling).

#### Local Control

- `MatterLocalTransport` (`matter_local`) — a per-node transport that turns `param.setValue` into attribute writes, `write_as` commands (for example `MoveToLevelWithOnOff`, `MoveToColorTemperature`, `MoveToColor`) and cross-cluster invokes through the app's `ESPRMNeoMatterControlAdapterInterface`; reads walk the registry and translate back through the bindings.
- Matter node registry — `registerMatterNodes`, `getMatterNodeByNodeId`, `getMatterNodeByMatterNodeId`, `setMatterNodeLocalTransport`, `clearMatterNodeLocalTransport`; mDNS discovery toggles `matter_local` reachability on live nodes.
- Hybrid local control — `attachHybridMatterLocalControl`, `attachHybridMatterLocalControlFromDevice`, `buildHybridMatterParamIndex`, `hydrateHybridLocalControlFromDevice` give RainMaker + Matter nodes the same local path.
- `readMatterEndpointTopology` — walks a device's Descriptor cluster once to settle bindings such as the HS-versus-XY colour path before the first local read or write.

#### Real-time Updates

- `MatterSubscriptionChannel` (channel id `"matter"`, registered by `ESPRMNeoMatterBase.initializeMatterSubscription()`) — registry-driven attribute-to-param mapping with a raw `cluster_<id>_attr_<id>` fallback, pairing of `CurrentX`/`CurrentY` reports into one hue/saturation update, and a parked re-arm (3 s, 8 s, 20 s) for subscribes that fail before the fabric session or `matter_local` is up.
- Derived nodes also listen on the base `mqtt` channel, and `ESPRMNeoMatterBaseConfig.shadowReporter` lets the app relay every param value learned over the fabric into the node's shadow as `state.reported.params`, so other phones see it.

#### RainMaker Neo ↔ Matter Mapping Runtime

- `src/mapping` (exported) — interpreter for the attribute ↔ param mapping vendored from `esp-rainmaker-neo-matter-mapping` (`mapping/SOURCE` records the source commit). Scalar transforms and the `hsv_xy` colour conversion are bit-exact with the firmware and pinned by committed golden vectors; `parseRuntimeMapping` negotiates a mapping's `requires` against the primitives this build implements.
- XY-compound colour — `hueSaturationToMatterXy` / `matterXyToHueSaturation` (CIE 1931 xy ↔ HSV) and the `xyColorComponent` registry option let XY-only Color Control endpoints expose Hue and Saturation params.

#### Configuration and Errors

- `ESPRMNeoMatterBaseConfig` — the base SDK config plus `matterVendorId`, `matterAdapter`, `matterControlAdapter`, `matterSubscriptionAdapter`, `matterLocalDiscoveryAdapter`, `clusterConfig`, `derivedNodeConfig` and `shadowReporter`. `ESPRMNeoMatterBase.configure()` configures the base SDK as well and disposes a subscription channel it replaces.
- `ESPRMNeoMatterValidationError`, `ESPRMNeoMatterFabricError`, `ESPRMNeoMatterCommissioningError` with their `MatterValidationErrorCodes`, `MatterFabricErrorCodes`, `MatterCommissioningErrorCodes` and `MatterTransformErrorCodes`.
- Every export of `@espressif/rainmaker-neo-base-sdk` is re-exported, so one import serves both SDKs.
