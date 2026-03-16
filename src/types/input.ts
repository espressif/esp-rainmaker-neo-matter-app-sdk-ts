/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGBaseConfig } from "@espressif/rmng-base-sdk";
import type { ESPRMNGFabric } from "../ESPRMNGFabric";
import type { ESPRMNGMatterControlAdapterInterface } from "../services/ESPRMNGMatterTransport/ESPRMNGMatterControlAdapterInterface";
import type { ESPRMNGMatterSubscriptionAdapter } from "./subscription";

// ---------------------------------------------------------------------------
// Matter adapter – CSR and commissioning (same structure as Rainmaker Matter SDK)
// ---------------------------------------------------------------------------

/** CSR generation result from the native Matter adapter. */
export interface ESPRMNGMatterCSRResult {
  csr?: string;
  requestBody?: string;
  metadata?: Record<string, unknown>;
  status?: string;
}

/** Request for generating a CSR (user or fabric). */
export interface ESPRMNGMatterGenerateCSRRequest {
  groupId: string;
  fabricId: string;
  name?: string;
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

/** Matter adapter for commissioning and CSR. Same pattern as Rainmaker Matter SDK. */
export interface ESPRMNGMatterAdapterInterface {
  generateCSR(
    fabricInfo: ESPRMNGMatterGenerateCSRRequest
  ): Promise<ESPRMNGMatterCSRResult>;

  startEcosystemCommissioning(
    onboardingPayload: string,
    fabric: ESPRMNGFabric,
    onEvent: (
      eventType: string,
      data:
        | ESPRMNGMatterNoCRequestEventData
        | ESPRMNGMatterConfirmRequestEventData
    ) => void
  ): Promise<() => void>;

  postMessage(payload: ESPRMNGMatterNativeDataPayload): Promise<unknown>;
}

/** RMNG Matter SDK config. Extends base config with Matter adapters and vendor ID. */
export interface ESPRMNGMatterBaseConfig extends ESPRMNGBaseConfig {
  matterVendorId: string;
  matterAdapter?: ESPRMNGMatterAdapterInterface;
  matterControlAdapter?: ESPRMNGMatterControlAdapterInterface;
  /** Optional – enables Matter subscription channel for real-time attribute updates. */
  matterSubscriptionAdapter?: ESPRMNGMatterSubscriptionAdapter;
}

// ---------------------------------------------------------------------------
// Fabric / Matter API request types (streamlined like base SDK input types)
// ---------------------------------------------------------------------------

/** Request params for getGroupsAndFabrics. */
export interface ESPRMNGGetGroupsAndFabricsRequest {
  withNodeList?: boolean;
  withFabricDetails?: boolean;
  isMatter?: boolean;
  resultCount?: number;
}

/** Request params for getFabricById. */
export interface ESPRMNGGetFabricByIdRequest {
  id: string;
  isMatter?: boolean;
  withNodeList?: boolean;
  withSubGroups?: boolean;
  withFabricDetails?: boolean;
}

/** Request params for getFabricByName. */
export interface ESPRMNGGetFabricByNameRequest {
  name: string;
  isMatter?: boolean;
  withNodeList?: boolean;
  withSubGroups?: boolean;
  withFabricDetails?: boolean;
}

/** Request body for issueUserNoC (Matter user NOC). */
export interface ESPRMNGIssueUserNoCRequest {
  csr: string;
}
