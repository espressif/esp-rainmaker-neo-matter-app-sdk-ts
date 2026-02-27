/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ESPAPIResponse,
  ESPNodeGroup,
  ESPRMNGGroup,
} from "@espressif/rmng-base-sdk";

/** Group from API with optional node_details and Matter capability. */
export type ESPNodeGroupWithExtras = ESPNodeGroup & {
  node_details?: Record<
    string,
    { capabilities?: Record<string, Record<string, unknown>> }
  >;
  matter?: ESPRMNGMatterCapabilityResponse;
};

/** Response from getCSRNonce (POST node-assoc-requests). Matter SDK-specific. */
export interface GetCSRNonceResponse extends ESPAPIResponse {
  request_id: string;
  challenge: string;
}

/** Response for Matter group verify (POST verify with nocsr_elements). Includes device NOC. */
export interface VerifyMatterResponse extends ESPAPIResponse {
  status: "success";
  noc: string;
  /** 16-character hex string representing the device's Matter Node ID */
  matter_node_id: string;
}

/** Matter fabric capability (fabric_id, root_ca, ipk, CATs). Aligns with API. */
export interface ESPRMNGMatterCapabilityResponse {
  fabric_id?: string;
  root_ca?: string;
  ipk?: string;
  group_cat_id_admin?: string;
  group_cat_id_operate?: string;
}

/** Response from issueUserNoC (Matter user NOC). */
export interface ESPRMNGIssueUserNoCResponse extends ESPAPIResponse {
  noc: string;
  matter_user_id: string;
}

/** Response from createNewFabric (POST /v1/groups with Matter capability). */
export interface ESPRMNGCreateFabricResponse {
  group_id: string;
  matter?: ESPRMNGMatterCapabilityResponse;
}

/** Response for getGroupsAndFabrics. (Fabrics are ESPRMNGFabric when Matter-capable.) */
export interface ESPRMNGGetGroupsAndFabricsResponse {
  groups: ESPRMNGGroup[];
  fabrics: ESPRMNGGroup[];
  hasNext?: boolean;
  fetchNext?: () => Promise<ESPRMNGGetGroupsAndFabricsResponse>;
}
