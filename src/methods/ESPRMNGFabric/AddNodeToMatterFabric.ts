/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { Logger } from "@espressif/rmng-base-sdk";
import type { VerifyMatterResponse } from "../../types/io/output";
import type { ESPRMNGAddNodeToMatterFabricRequest } from "../../types/io/input";
import { FabricValidationErrorMessages } from "../../utils/constants";
import { getGroupIdOrThrow } from "../../utils/helpers/fabric";
import { postAddNodeToMatterFabric } from "../../services/ESPRMNGMatterHelpers/CommissioningRequestHelpers";

const logger = new Logger("AddNodeToMatterFabric");

declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
    /**
     * Adds a node to this Matter fabric using the Matter attestation flow.
     * Calls POST /v1/groups/{groupId}/node-assoc-requests/{requestId}/verify
     * with nocsr_elements. On success returns VerifyMatterResponse (noc, matter_node_id).
     *
     * @param params - Request with requestId, nocsrElements, attestationChallenge, attestationSignature, optional nodeId.
     * @returns Promise resolving to VerifyMatterResponse (noc, matter_node_id, node_id).
     */
    addNodeToMatterFabric(
      params: ESPRMNGAddNodeToMatterFabricRequest
    ): Promise<VerifyMatterResponse>;
  }
}

ESPRMNGFabric.prototype.addNodeToMatterFabric = async function (
  params: ESPRMNGAddNodeToMatterFabricRequest
): Promise<VerifyMatterResponse> {
  getGroupIdOrThrow(
    this as unknown as { groupId?: string },
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_ADD_NODE
  );

  logger.debug("addNodeToMatterFabric called", { requestId: params.requestId });
  const response = await postAddNodeToMatterFabric(this, params);
  logger.debug("addNodeToMatterFabric completed");
  return response;
};
