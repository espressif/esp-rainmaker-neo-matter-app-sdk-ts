/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ESPAPIResponse,
  ESPNodeGroup,
  SuccessResponse,
} from "@espressif/rainmaker-neo-base-sdk";

/** Per-capability detail records for a node (`capability_details` sibling map). */
export interface ESPRMNeoNodeCapabilityDetails {
  matter?: {
    matter_node_id?: string;
    is_rainmaker?: boolean;
    rainmaker_node_id?: string;
    [key: string]: unknown;
  };
  rmng?: Record<string, unknown>;
  [key: string]: Record<string, unknown> | undefined;
}

/**
 * Real RMNeo wire shape for a `node_details` entry: `capabilities` is an ARRAY
 * of capability names (`rmng` | `matter`) with data in a sibling
 * `capability_details` map. (The base SDK's `NodeCapabilityInfo` still types
 * `capabilities` as a keyed object — corrected here; parsers tolerate both via
 * `resolveRmneoNodeCapabilityContext`.)
 */
export interface ESPRMNeoNodeCapabilityInfo {
  /**
   * Real wire shape is `string[]`; the legacy shape (still used by the base
   * SDK's `NodeCapabilityInfo`) keyed this object by capability name.
   */
  capabilities?: string[] | Record<string, Record<string, unknown>>;
  capability_details?: ESPRMNeoNodeCapabilityDetails;
}

/** Group from API with optional node_details and Matter capability. */
export type ESPNodeGroupWithExtras = ESPNodeGroup & {
  node_details?: Record<string, ESPRMNeoNodeCapabilityInfo>;
  matter?: ESPRMNeoMatterCapabilityResponse;
};

/** Response from POST /v1/groups/{groupId}/node-assoc-requests (InitiateResponse). */
export type GetCSRNonceResponse =
  import("@espressif/rainmaker-neo-base-sdk").InitiateNodeAssociationResponse;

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
export interface ESPRMNeoMatterCapabilityResponse {
  fabric_id?: string;
  root_ca?: string;
  ipk?: string;
  group_cat_id_admin?: string;
  group_cat_id_operate?: string;
  message?: string;
}

/**
 * Response from POST /v1/groups/{groupId}/matter-nocs (MatterNOCResponse).
 *
 * The cloud returns `matter_node_id` — the controller node id assigned to this
 * user's NoC on the fabric (derived per user + CSR key; the NOC carries the
 * admin CAT for primary members, the operate CAT for shared/secondary members).
 * `matter_user_id` is the legacy RainMaker name for the same value;
 * `issueUserNoC` mirrors the id onto both fields so consumers can read either.
 */
export interface ESPRMNeoIssueUserNoCResponse extends ESPAPIResponse {
  noc: string;
  matter_node_id?: string;
  matter_user_id?: string;
  message?: string;
}

/** Response from confirmMatterNodeCommissioning for pure Matter nodes. */
export interface ESPRMNeoConfirmCommissioningResponse {
  status: string;
  description: string;
  /**
   * Pure Matter only: whether the post-confirm node-config PUT landed.
   * `false` lets the app persist a pending marker and re-push on next sync.
   * Absent on failed/hybrid confirms and when no metadata/nodeId was supplied.
   */
  nodeConfigPushed?: boolean;
}

/** Response from confirmMatterNodeCommissioning for RMNeo + Matter hybrid nodes. */
export interface ESPRMNeoConfirmRmneoMatterNodeResponse extends ESPRMNeoConfirmCommissioningResponse {
  isRmneoNode?: boolean;
  rmneoNodeId?: string;
  matterNodeId?: string;
  nodeMetadata?: Record<string, unknown>;
}

/** Challenge-auth result for hybrid RMNeo Matter node confirmation. */
export interface ESPRMNeoChallengeAuthResult {
  status: string;
  description: string;
  isRmneoNode: boolean;
  rmneoNodeId: string;
  matterNodeId: string;
  nodeMetadata: Record<string, unknown>;
}

/** Response from POST /v1/groups with Matter capability (CreateGroupResponse). */
export interface ESPRMNeoCreateFabricResponse extends ESPAPIResponse {
  group_id: string;
  matter?: ESPRMNeoMatterCapabilityResponse;
  message?: string;
}

/** Response from POST /v1/groups/{groupId}/capabilities (AddGroupCapabilitiesResponse). */
export interface ESPRMNeoAddGroupCapabilitiesResponse extends ESPAPIResponse {
  matter?: ESPRMNeoMatterCapabilityResponse;
}
