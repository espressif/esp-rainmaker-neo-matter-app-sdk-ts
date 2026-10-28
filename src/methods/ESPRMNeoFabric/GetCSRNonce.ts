/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import {
  ESPSigV4APIManager,
  APIPathV1,
  Logger,
} from "@espressif/rainmaker-neo-base-sdk";
import type { GetCSRNonceResponse } from "../../types/io/output";
import { FabricValidationErrorMessages } from "../../utils/constants";
import { getGroupIdOrThrow } from "../../utils/helpers/fabric";

const logger = new Logger("GetCSRNonce");

declare module "../../ESPRMNeoFabric" {
  interface ESPRMNeoFabric {
    /**
     * Initiates node association for this Matter fabric.
     * Calls POST /v1/groups/{groupId}/node-assoc-requests (InitiateResponse).
     *
     * @returns Promise resolving to InitiateResponse (request_id, challenge).
     */
    initiateNodeAssociation(): Promise<GetCSRNonceResponse>;

    /**
     * @deprecated Use initiateNodeAssociation(). Alias kept for backward compatibility.
     * Requests a CSR nonce for node association in this Matter fabric.
     */
    getCSRNonce(): Promise<GetCSRNonceResponse>;
  }
}

async function initiateNodeAssociationImpl(
  fabric: ESPRMNeoFabric
): Promise<GetCSRNonceResponse> {
  const groupId = getGroupIdOrThrow(
    fabric as unknown as { groupId?: string },
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_GET_CSR_NONCE
  );

  const path = APIPathV1.groupNodeAssocRequests(groupId);
  logger.debug("initiateNodeAssociation called", { path });

  // The step RainMaker has no equivalent of. The `challenge` returned here becomes
  // the CSR nonce the device must echo inside its DAC-signed NOCSRElements, and
  // `/verify` rejects the commissioning if it does not match.
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<GetCSRNonceResponse>("POST", path, {});

  logger.debug("initiateNodeAssociation completed");
  return response;
}

ESPRMNeoFabric.prototype.initiateNodeAssociation = function () {
  return initiateNodeAssociationImpl(this);
};

ESPRMNeoFabric.prototype.getCSRNonce = function () {
  return initiateNodeAssociationImpl(this);
};
