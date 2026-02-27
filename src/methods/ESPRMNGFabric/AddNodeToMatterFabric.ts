/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { ESPSigV4APIManager, APIPathV1, Logger } from "@espressif/rmng-base-sdk";
import type { VerifyMatterResponse } from "../../types/output";
import {
  FabricValidationErrorMessages,
  AddNodeToMatterFabricBodyKeys,
} from "../../utils/constants";
import { getGroupIdOrThrow } from "../../utils/helpers/fabric";

const logger = new Logger("AddNodeToMatterFabric");

export interface AddNodeToMatterFabricRequest {
  requestId: string;
  nocsrElements: string;
  attestationChallenge: string;
  attestationSignature: string;
  nodeId?: string;
}

declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
    /**
     * Adds a node to this Matter fabric using the Matter attestation flow.
     * Calls POST /v1/groups/{groupId}/node-assoc-requests/{requestId}/verify
     * with nocsr_elements. On success returns VerifyMatterResponse (noc, matter_node_id).
     *
     * @param params - Request with requestId, nocsrElements, attestationChallenge, attestationSignature, optional nodeId.
     * @returns Promise resolving to VerifyMatterResponse (noc, matter_node_id).
     */
    addNodeToMatterFabric(
      params: AddNodeToMatterFabricRequest
    ): Promise<VerifyMatterResponse>;
  }
}

ESPRMNGFabric.prototype.addNodeToMatterFabric = async function (
  params: AddNodeToMatterFabricRequest
): Promise<VerifyMatterResponse> {
  const groupId = getGroupIdOrThrow(
    this as unknown as { groupId?: string },
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_ADD_NODE
  );

  if (
    !params.requestId ||
    !params.nocsrElements ||
    !params.attestationChallenge ||
    !params.attestationSignature
  ) {
    throw new Error(
      FabricValidationErrorMessages.REQUEST_ID_NOCSR_ATTESTATION_REQUIRED
    );
  }

  const body: Record<string, string> = {
    [AddNodeToMatterFabricBodyKeys.NOCSR_ELEMENTS]: params.nocsrElements,
    [AddNodeToMatterFabricBodyKeys.ATTESTATION_CHALLENGE]:
      params.attestationChallenge,
    [AddNodeToMatterFabricBodyKeys.ATTESTATION_SIGNATURE]:
      params.attestationSignature,
  };

  if (params.nodeId) {
    body[AddNodeToMatterFabricBodyKeys.NODE_ID] = params.nodeId;
  }

  const path = APIPathV1.groupNodeAssocVerify(groupId, params.requestId);
  logger.debug("addNodeToMatterFabric called", { path });
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<VerifyMatterResponse>("POST", path, body);
  logger.debug("addNodeToMatterFabric completed");
  return response;
};
