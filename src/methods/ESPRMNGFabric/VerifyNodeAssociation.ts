/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { Logger } from "@espressif/rmng-base-sdk";
import type { ESPRMNGVerifyNodeAssociationRequest } from "../../types/io/input";
import type { ChallengeNodeAssociationResponse } from "../../types/io/output";
import { FabricValidationErrorMessages } from "../../utils/constants";
import { getGroupIdOrThrow } from "../../utils/helpers/fabric";
import { postVerifyNodeAssociation } from "../../services/ESPRMNGMatterHelpers/CommissioningRequestHelpers";

const logger = new Logger("VerifyNodeAssociation");

declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
    /**
     * Verifies node association using the challenge_response flow (VerifyRequest method 1).
     * Calls POST /v1/groups/{groupId}/node-assoc-requests/{requestId}/verify.
     * The node is added to the group immediately; no device NOC is generated.
     *
     * @param params - Request with requestId, challengeResponse, and nodeId.
     * @returns Promise resolving to ChallengeNodeAssociationResponse.
     */
    verifyNodeAssociation(
      params: ESPRMNGVerifyNodeAssociationRequest
    ): Promise<ChallengeNodeAssociationResponse>;
  }
}

ESPRMNGFabric.prototype.verifyNodeAssociation = async function (
  params: ESPRMNGVerifyNodeAssociationRequest
): Promise<ChallengeNodeAssociationResponse> {
  getGroupIdOrThrow(
    this as unknown as { groupId?: string },
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_ADD_NODE
  );

  logger.debug("verifyNodeAssociation called", { requestId: params.requestId });
  const response = await postVerifyNodeAssociation(this, params);
  logger.debug("verifyNodeAssociation completed");
  return response;
};
