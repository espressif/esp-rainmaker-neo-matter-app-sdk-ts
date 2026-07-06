/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ESPAPIResponse,
  ESPNodeGroup,
  SuccessResponse,
} from "@espressif/rmng-base-sdk";

/** Group from API with optional node_details and Matter capability. */
export type ESPNodeGroupWithExtras = ESPNodeGroup & {
  node_details?: Record<
    string,
    { capabilities?: Record<string, Record<string, unknown>> }
  >;
  matter?: ESPRMNGMatterCapabilityResponse;
};

/** Response from POST /v1/groups/{groupId}/node-assoc-requests (InitiateResponse). */
export type GetCSRNonceResponse = import("@espressif/rmng-base-sdk").InitiateNodeAssociationResponse;

/**
 * Response from POST verify with challenge_response body.
 * Node is added to the group immediately; no device NOC is generated.
 */
export interface ChallengeNodeAssociationResponse extends SuccessResponse {
  /** Node ID of the verified node (present on success). */
  node_id?: string;
  /** Challenge response echoed by the server on success. */
  challenge_response?: string;
}

/** Response for Matter group verify (POST verify with nocsr_elements). Includes device NOC. */
export interface VerifyMatterResponse extends ESPAPIResponse {
  noc: string;
  /** 16-character hex string representing the device's Matter Node ID */
  matter_node_id: string;
  /** Thing name (from vendor_reserved1 or auto-generated) */
  node_id: string;
  message?: string;
}

/** Union of POST .../node-assoc-requests/{requestId}/verify responses (body-dependent). */
export type VerifyNodeAssociationResponse =
  | ChallengeNodeAssociationResponse
  | VerifyMatterResponse;

/** Matter fabric capability (fabric_id, root_ca, ipk, CATs). Aligns with MatterCapabilityResponse. */
export interface ESPRMNGMatterCapabilityResponse {
  fabric_id?: string;
  root_ca?: string;
  ipk?: string;
  group_cat_id_admin?: string;
  group_cat_id_operate?: string;
  message?: string;
}

/** Response from POST /v1/groups/{groupId}/matter-nocs (MatterNOCResponse). */
export interface ESPRMNGIssueUserNoCResponse extends ESPAPIResponse {
  noc: string;
  matter_user_id: string;
  message?: string;
}

/** Response from confirmMatterNodeCommissioning for pure Matter nodes. */
export interface ESPRMNGConfirmCommissioningResponse {
  status: string;
  description: string;
}

/** Response from confirmMatterNodeCommissioning for RMNG + Matter hybrid nodes. */
export interface ESPRMNGConfirmRmngMatterNodeResponse
  extends ESPRMNGConfirmCommissioningResponse {
  isRmngNode?: boolean;
  rmngNodeId?: string;
  matterNodeId?: string;
  nodeMetadata?: Record<string, unknown>;
}

/** Challenge-auth result for hybrid RMNG Matter node confirmation. */
export interface ESPRMNGChallengeAuthResult {
  status: string;
  description: string;
  isRmngNode: boolean;
  rmngNodeId: string;
  matterNodeId: string;
  nodeMetadata: Record<string, unknown>;
}

/** Response from POST /v1/groups with Matter capability (CreateGroupResponse). */
export interface ESPRMNGCreateFabricResponse extends ESPAPIResponse {
  group_id: string;
  matter?: ESPRMNGMatterCapabilityResponse;
  message?: string;
}

/** Response from POST /v1/groups/{groupId}/capabilities (AddGroupCapabilitiesResponse). */
export interface ESPRMNGAddGroupCapabilitiesResponse extends ESPAPIResponse {
  matter?: ESPRMNGMatterCapabilityResponse;
}
