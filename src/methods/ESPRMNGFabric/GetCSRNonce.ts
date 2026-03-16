/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { ESPSigV4APIManager, APIPathV1, Logger } from "@espressif/rmng-base-sdk";
import type { GetCSRNonceResponse } from "../../types/output";
import { FabricValidationErrorMessages } from "../../utils/constants";
import { getGroupIdOrThrow } from "../../utils/helpers/fabric";

const logger = new Logger("GetCSRNonce");

declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
    /**
     * Requests a CSR nonce for node association in this Matter fabric.
     * Calls POST /v1/groups/{groupId}/node-assoc-requests.
     *
     * @returns Promise resolving to GetCSRNonceResponse.
     */
    getCSRNonce(): Promise<GetCSRNonceResponse>;
  }
}

ESPRMNGFabric.prototype.getCSRNonce =
  async function (): Promise<GetCSRNonceResponse> {
    const groupId = getGroupIdOrThrow(
      this as unknown as { groupId?: string },
      FabricValidationErrorMessages.GROUP_ID_REQUIRED_GET_CSR_NONCE
    );

    const path = APIPathV1.groupNodeAssocRequests(groupId);
    logger.debug("getCSRNonce called", { path });
    const api = ESPSigV4APIManager.getInstance();
    const response = await api.request<GetCSRNonceResponse>("POST", path, {});
    logger.debug("getCSRNonce completed");
    return response;
  };
