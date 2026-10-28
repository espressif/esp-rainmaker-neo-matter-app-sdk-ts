/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNeoBaseConfig } from "@espressif/rainmaker-neo-base-sdk";
import type { ESPRMNeoMatterCapabilityResponse } from "./output";
import { MatterNodeTypes } from "../../utils/constants";

// ---------------------------------------------------------------------------
// Matter adapter – CSR and commissioning
// ---------------------------------------------------------------------------

/** CSR generation result from the native Matter adapter. */
export interface ESPRMNeoMatterCSRResult {
  csr?: string;
  requestBody?: string | { csr?: string };
  metadata?: Record<string, unknown>;
  status?: string;
}

/** Request for generating a CSR (user or fabric). */
export interface ESPRMNeoMatterGenerateCSRRequest {
  groupId: string;
  fabricId: string;
  name?: string;
}

/**
 * Fabric context passed to native commissioning (`startEcosystemCommissioning`).
 * Mirrors the adapter contract (group/home id, fabric id, association nonce/request).
 */
export interface ESPRMNeoCommissioningFabricInfo {
  /** Group/home id (`id` alias expected by native commissioning). */
  id: string;
  groupId: string;
  name: string;
  fabricId: string;
  csrNonce: string;
  requestId: string;
  fabricDetails: ESPRMNeoMatterCapabilityResponse;
}

/** Event data when native requests a node NOC during commissioning. */
export interface ESPRMNeoMatterNoCRequestEventData {
  eventType: string;
  requestData: {
    csr: string;
    deviceId: string;
    groupId: string;
    fabricId: string;
  };
}

/** Event data when native sends a confirmation request during commissioning. */
export interface ESPRMNeoMatterConfirmRequestEventData {
  eventType: string;
  requestData: {
    rainmakerNodeId: string;
    matterNodeId: string;
    challengeResponse: string;
    challenge?: string;
    deviceId: string;
    requestId: string;
    metadata?: Record<string, unknown>;
  };
}

/** Payload sent from SDK to native via postMessage. */
export interface ESPRMNeoMatterNativeDataPayload {
  type: string;
  data: Record<string, unknown>;
}

/** Matter commissioning adaptor for CSR generation and ecosystem commissioning. */
export interface ESPRMNeoMatterCommissioningAdaptorInterface {
  generateCSR(
    fabricInfo: ESPRMNeoMatterGenerateCSRRequest
  ): Promise<ESPRMNeoMatterCSRResult>;

  startEcosystemCommissioning(
    onboardingPayload: string,
    fabric: ESPRMNeoCommissioningFabricInfo,
    onEvent: (
      eventType: string,
      data:
        | ESPRMNeoMatterNoCRequestEventData
        | ESPRMNeoMatterConfirmRequestEventData
    ) => void
  ): Promise<() => void>;

  postMessage(payload: ESPRMNeoMatterNativeDataPayload): Promise<unknown>;
}

/** mDNS discovery parameters for Matter operational discovery. */
export interface ESPRMNeoMatterDiscoveryParamsInterface {
  /** mDNS service type, typically `_matter._tcp.`. */
  serviceType: string;
  /** mDNS domain, typically `local.`. */
  domain: string;
}

/**
 * Local discovery adapter used by the Matter SDK for operational discovery.
 * Application code bridges this to React Native / native discovery modules.
 */
export interface ESPRMNeoMatterLocalDiscoveryAdapterInterface {
  startDiscovery(
    callback: (data: Record<string, unknown>) => void,
    params: ESPRMNeoMatterDiscoveryParamsInterface
  ): Promise<void | (() => void)> | void | (() => void);

  stopDiscoveryForType?(serviceType: string): Promise<void> | void;

  stopDiscovery?(): Promise<void> | void;

  addLostListener?(
    callback: (data: Record<string, unknown>) => void,
    params?: ESPRMNeoMatterDiscoveryParamsInterface
  ): Promise<void | (() => void)> | void | (() => void);
}

/** RMNeo Matter SDK config. Extends base config with Matter adapters and vendor ID. */
export interface ESPRMNeoMatterBaseConfig extends ESPRMNeoBaseConfig {
  matterVendorId: string;
  matterCommissioningAdaptor?: ESPRMNeoMatterCommissioningAdaptorInterface;
  /** @deprecated Use `matterCommissioningAdaptor` instead. */
  matterAdapter?: ESPRMNeoMatterCommissioningAdaptorInterface;
  /** Native CHIP control bridge for local read/write/invoke on Matter nodes. */
  matterControlAdapter?: import("../../services/ESPRMNeoMatterTransport/ESPRMNeoMatterControlAdapterInterface").ESPRMNeoMatterControlAdapterInterface;
  /** Native mDNS discovery bridge for matter_local reachability. */
  matterLocalDiscoveryAdapter?: ESPRMNeoMatterLocalDiscoveryAdapterInterface;
  /** Platform bridge for Matter attribute subscriptions (channel "matter"). */
  matterSubscriptionAdapter?: import("../subscription").ESPRMNeoMatterSubscriptionAdapterInterface;
  /** Cluster → UI param registry compiled into Matter node devices/params. */
  clusterConfig?: import("../../config/cluster.types").ClusterConfigMap;
  /**
   * Write a *derived* RainMaker Neo node config for pure Matter nodes — raised
   * from the endpoint tree through the attribute<->param mapping
   * (`data_model: "default"`, `origin.type: "derived"`) — instead of the Matter
   * pass-through (`data_model: "matter"`, `endpoints`). Off by default.
   */
  derivedNodeConfig?: boolean;
  /**
   * Raise `esp.param.identify` into a derived config when the Identify cluster
   * exists. Off by default; only meaningful with `derivedNodeConfig`.
   */
  includeIdentify?: boolean;
  /**
   * Publishes `{state: {reported: {params}}}` on a node's shadow update topic
   * (`$aws/things/<nodeId>/shadow/name/<shadowName>/update`). With it, the SDK
   * relays every param value it learns for a derived pure Matter node over the
   * fabric into the node's shadow — the app acting as the node's reporter, so
   * the cloud and other phones see it like a native node. Optional; without it
   * derived nodes stay local-only.
   */
  shadowReporter?: (
    nodeId: string,
    shadowName: string,
    params: Record<string, Record<string, unknown>>
  ) => Promise<void>;
}

// ---------------------------------------------------------------------------
// Fabric / Matter API request types (streamlined like base SDK input types)
// ---------------------------------------------------------------------------

/** Request body for issueUserNoC (MatterNOCRequest). */
export interface ESPRMNeoIssueUserNoCRequest {
  csr: string;
}

/** Request body for verify with challenge_response (VerifyRequest method 1). */
export interface ESPRMNeoVerifyNodeAssociationRequest {
  requestId: string;
  challengeResponse: string;
  nodeId: string;
}

/** Request body for verify with nocsr_elements (VerifyRequest method 2). */
export interface ESPRMNeoAddNodeToMatterFabricRequest {
  requestId: string;
  nocsrElements: string;
  attestationChallenge: string;
  attestationSignature: string;
  nodeId?: string;
}

/** Request body for confirm (optional capabilities array). */
export interface ESPRMNeoConfirmUserNodeMappingRequest {
  requestId: string;
  capabilities?: string[];
}

/** Retry policy for confirmUserNodeMappingWithRetry. */
export interface ESPRMNeoConfirmRetryOptions {
  maxRetries?: number;
  retryDelayMs?: number;
}

/**
 * RMNeo attestation-based device NOC request (Swagger verify path).
 * Extends the `issueNodeNoC` surface with RMNeo-specific fields.
 */
export interface ESPRMNeoIssueNodeNoCRequest extends ESPRMNeoAddNodeToMatterFabricRequest {
  /** Native device id for ISSUE_NODE_NOC_RESPONSE. */
  deviceId?: string;
  /**
   * The CSR-only path is not used on RMNeo.
   * Prefer `nocsrElements` + attestation fields via `addNodeToMatterFabric`.
   */
  csr?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

/** Base confirm request shared by pure and hybrid RMNeo Matter nodes. */
export interface ESPRMNeoConfirmCommissioningRequest {
  status: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

/** Confirm a pure Matter node (RMNeo cloud confirm API). */
export interface ESPRMNeoConfirmPureMatterNodeRequest extends ESPRMNeoConfirmCommissioningRequest {
  nodeType: typeof MatterNodeTypes.PURE_MATTER;
  /**
   * RMNeo cloud node id from `/verify` (for pure Matter nodes this equals the
   * 16-hex matter_node_id). Required for the post-confirm node-config write.
   */
  nodeId?: string;
  /**
   * 16-hex matter_node_id from the same `/verify`. Supplied so the SDK can
   * re-check the equality above before a pure-Matter-only cloud write.
   */
  matterNodeId?: string;
  /** Capability tags for `/confirm`; defaults to `["matter"]`. */
  capabilities?: string[];
}

/** Confirm an RMNeo + Matter hybrid node (verify + confirm on RMNeo cloud). */
export interface ESPRMNeoConfirmRmneoMatterNodeRequest extends ESPRMNeoConfirmCommissioningRequest {
  nodeType:
    | typeof MatterNodeTypes.RMNEO_MATTER
    | typeof MatterNodeTypes.RAINMAKER_MATTER;
  rmneoNodeId?: string;
  /** Alias for hybrid node id. */
  rainmakerNodeId?: string;
  matterNodeId: string;
  challengeResponse: string;
  challenge?: string;
  capabilities?: string[];
}

export type ESPRMNeoConfirmMatterNodeRequest =
  | ESPRMNeoConfirmPureMatterNodeRequest
  | ESPRMNeoConfirmRmneoMatterNodeRequest;

/** Per-cluster entry in the compressed node-config endpoints map. */
export interface ESPRMNeoMatterNodeConfigCluster {
  /** Attribute ids as hex strings (e.g. `["0x0"]`). Omitted when unknown. */
  a?: string[];
}

/** Cluster maps for one endpoint (`s` = servers, `c` = clients). */
export interface ESPRMNeoMatterNodeConfigEndpointClusters {
  s?: Record<string, ESPRMNeoMatterNodeConfigCluster>;
  c?: Record<string, ESPRMNeoMatterNodeConfigCluster>;
}

/** One endpoint in the compressed swagger shape (`dt` = device type hex). */
export interface ESPRMNeoMatterNodeConfigEndpoint {
  dt?: string;
  c?: ESPRMNeoMatterNodeConfigEndpointClusters;
}

/**
 * Body for PUT /v1/groups/{gid}/nodes/{nid}/config — the RMNeo cloud metadata
 * channel for pure Matter nodes (403 unless the node is tagged pure Matter).
 */
export interface ESPRMNeoMatterNodeConfigPayload {
  data_model: "matter";
  info?: {
    name?: string;
    type?: string;
    fw_version?: string;
    model?: string;
  };
  endpoints: Record<string, ESPRMNeoMatterNodeConfigEndpoint>;
}

/** Either config form a pure Matter node's PUT /config may carry. */
export type ESPRMNeoNodeConfigWritePayload =
  | ESPRMNeoMatterNodeConfigPayload
  | import("../../mapping/raise").DerivedNodeConfig;

/** Status values for commissioning progress callbacks. */
export enum ESPCommissioningResponseStatus {
  ON_PROGRESS = "onProgress",
  SUCCESS = "success",
  FAILED = "failed",
}

/** Progress payload from {@link ESPRMNeoFabric!ESPRMNeoFabric.startCommissioning}. */
export interface ESPCommissioningResponse {
  status: ESPCommissioningResponseStatus;
  description?: string;
}
