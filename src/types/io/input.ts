/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGBaseConfig } from "@espressif/rmng-base-sdk";
import type { ESPRMNGMatterCapabilityResponse } from "./output";
import type { ESPRMNGMatterControlAdapterInterface } from "../../services/ESPRMNGMatterTransport/ESPRMNGMatterControlAdapterInterface";
import type { ESPRMNGMatterAdapter as ESPRMNGMatterSubscriptionAdapter } from "../../services/ESPRMNGMatterSubscriptionChannel/MatterSubscriptionChannel";
import { MatterNodeTypes } from "../../utils/constants";

// ---------------------------------------------------------------------------
// Matter adapter – CSR and commissioning
// ---------------------------------------------------------------------------

/** CSR generation result from the native Matter adapter. */
export interface ESPRMNGMatterCSRResult {
  csr?: string;
  requestBody?: string | { csr?: string };
  metadata?: Record<string, unknown>;
  status?: string;
}

/** Request for generating a CSR (user or fabric). */
export interface ESPRMNGMatterGenerateCSRRequest {
  groupId: string;
  fabricId: string;
  name?: string;
}

/**
 * Fabric context passed to native commissioning (`startEcosystemCommissioning`).
 * Mirrors the adapter contract (group/home id, fabric id, association nonce/request).
 */
export interface ESPRMNGCommissioningFabricInfo {
  /** Group/home id (`id` alias expected by native commissioning). */
  id: string;
  groupId: string;
  name: string;
  fabricId: string;
  csrNonce: string;
  requestId: string;
  fabricDetails: ESPRMNGMatterCapabilityResponse;
}

/** Event data when native requests a node NOC during commissioning. */
export interface ESPRMNGMatterNoCRequestEventData {
  eventType: string;
  requestData: {
    csr: string;
    deviceId: string;
    groupId: string;
    fabricId: string;
  };
}

/** Event data when native sends a confirmation request during commissioning. */
export interface ESPRMNGMatterConfirmRequestEventData {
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
export interface ESPRMNGMatterNativeDataPayload {
  type: string;
  data: Record<string, unknown>;
}

/** Matter commissioning adaptor for CSR generation and ecosystem commissioning. */
export interface ESPRMNGMatterCommissioningAdaptorInterface {
  generateCSR(
    fabricInfo: ESPRMNGMatterGenerateCSRRequest
  ): Promise<ESPRMNGMatterCSRResult>;

  startEcosystemCommissioning(
    onboardingPayload: string,
    fabric: ESPRMNGCommissioningFabricInfo,
    onEvent: (
      eventType: string,
      data:
        | ESPRMNGMatterNoCRequestEventData
        | ESPRMNGMatterConfirmRequestEventData
    ) => void
  ): Promise<() => void>;

  postMessage(payload: ESPRMNGMatterNativeDataPayload): Promise<unknown>;
}

/** mDNS discovery parameters for Matter operational discovery. */
export interface ESPRMNGMatterDiscoveryParamsInterface {
  /** mDNS service type, typically `_matter._tcp.`. */
  serviceType: string;
  /** mDNS domain, typically `local.`. */
  domain: string;
}

/**
 * Local discovery adapter used by the Matter SDK for operational discovery.
 * Application code bridges this to React Native / native discovery modules.
 */
export interface ESPRMNGMatterLocalDiscoveryAdapterInterface {
  startDiscovery(
    callback: (data: Record<string, unknown>) => void,
    params: ESPRMNGMatterDiscoveryParamsInterface
  ): Promise<void | (() => void)> | void | (() => void);

  stopDiscoveryForType?(serviceType: string): Promise<void> | void;

  stopDiscovery?(): Promise<void> | void;

  addLostListener?(
    callback: (data: Record<string, unknown>) => void,
    params?: ESPRMNGMatterDiscoveryParamsInterface
  ): Promise<void | (() => void)> | void | (() => void);
}

/** RMNG Matter SDK config. Extends base config with Matter adapters and vendor ID. */
export interface ESPRMNGMatterBaseConfig extends ESPRMNGBaseConfig {
  matterVendorId: string;
  matterCommissioningAdaptor?: ESPRMNGMatterCommissioningAdaptorInterface;
  /** @deprecated Use `matterCommissioningAdaptor`. */
  matterAdapter?: ESPRMNGMatterCommissioningAdaptorInterface;
  matterControlAdapter?: ESPRMNGMatterControlAdapterInterface;
  /** Optional – enables Matter subscription channel for real-time attribute updates. */
  matterSubscriptionAdapter?: ESPRMNGMatterSubscriptionAdapter;
  /** Optional – enables Matter operational mDNS discovery via user.subscribe(). */
  matterLocalDiscoveryAdapter?: ESPRMNGMatterLocalDiscoveryAdapterInterface;
  /** Optional cluster registry for semantic Matter param compilation. */
  clusterConfig?: import("../../config/cluster.types").ClusterConfigMap;
}

// ---------------------------------------------------------------------------
// Fabric / Matter API request types (streamlined like base SDK input types)
// ---------------------------------------------------------------------------

/** Request body for issueUserNoC (MatterNOCRequest). */
export interface ESPRMNGIssueUserNoCRequest {
  csr: string;
}

/** Request body for verify with challenge_response (VerifyRequest method 1). */
export interface ESPRMNGVerifyNodeAssociationRequest {
  requestId: string;
  challengeResponse: string;
  nodeId: string;
}

/** Request body for verify with nocsr_elements (VerifyRequest method 2). */
export interface ESPRMNGAddNodeToMatterFabricRequest {
  requestId: string;
  nocsrElements: string;
  attestationChallenge: string;
  attestationSignature: string;
  nodeId?: string;
}

/** Request body for confirm (optional capabilities array). */
export interface ESPRMNGConfirmUserNodeMappingRequest {
  requestId: string;
  capabilities?: string[];
}

/**
 * RMNG attestation-based device NOC request (Swagger verify path).
 * Extends the `issueNodeNoC` surface with RMNG-specific fields.
 */
export interface ESPRMNGIssueNodeNoCRequest
  extends ESPRMNGAddNodeToMatterFabricRequest {
  /** Native device id for ISSUE_NODE_NOC_RESPONSE. */
  deviceId?: string;
  /**
   * The CSR-only path is not used on RMNG.
   * Prefer `nocsrElements` + attestation fields via `addNodeToMatterFabric`.
   */
  csr?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

/** Base confirm request shared by pure and hybrid RMNG Matter nodes. */
export interface ESPRMNGConfirmCommissioningRequest {
  status: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

/** Confirm a pure Matter node (RMNG cloud confirm API). */
export interface ESPRMNGConfirmPureMatterNodeRequest
  extends ESPRMNGConfirmCommissioningRequest {
  nodeType: typeof MatterNodeTypes.PURE_MATTER;
}

/** Confirm an RMNG + Matter hybrid node (verify + confirm on RMNG cloud). */
export interface ESPRMNGConfirmRmngMatterNodeRequest
  extends ESPRMNGConfirmCommissioningRequest {
  nodeType:
    | typeof MatterNodeTypes.RMNG_MATTER
    | typeof MatterNodeTypes.RAINMAKER_MATTER;
  rmngNodeId?: string;
  /** Alias for hybrid node id. */
  rainmakerNodeId?: string;
  matterNodeId: string;
  challengeResponse: string;
  challenge?: string;
  capabilities?: string[];
}

export type ESPRMNGConfirmMatterNodeRequest =
  | ESPRMNGConfirmPureMatterNodeRequest
  | ESPRMNGConfirmRmngMatterNodeRequest;

/** Status values for commissioning progress callbacks. */
export enum ESPCommissioningResponseStatus {
  ON_PROGRESS = "onProgress",
  SUCCESS = "success",
  FAILED = "failed",
}

/** Progress payload from {@link ESPRMNGFabric.startCommissioning}. */
export interface ESPCommissioningResponse {
  status: ESPCommissioningResponseStatus;
  description?: string;
}
