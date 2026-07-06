/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGMatterCommissioningRequest } from "../../ESPRMNGMatterCommissioningRequest";
import type { ESPRMNGConfirmMatterNodeRequest } from "../../types/io/input";
import type {
  ESPRMNGConfirmCommissioningResponse,
  ESPRMNGConfirmRmngMatterNodeResponse,
} from "../../types/io/output";
import { ESPRMNGMatterValidationError } from "../../utils/error/ESPRMNGMatterValidationError";
import {
  MatterNodeTypes,
  MatterStatusTypes,
  MatterValidationErrorCodes,
} from "../../utils/constants";
import {
  confirmPureMatterNode,
  confirmRmngMatterNode,
} from "../../services/ESPRMNGMatterHelpers/CommissioningRequestHelpers";

declare module "../../ESPRMNGMatterCommissioningRequest" {
  interface ESPRMNGMatterCommissioningRequest {
    confirmMatterNodeCommissioning(
      request: ESPRMNGConfirmMatterNodeRequest
    ): Promise<
      ESPRMNGConfirmCommissioningResponse | ESPRMNGConfirmRmngMatterNodeResponse
    >;
  }
}

ESPRMNGMatterCommissioningRequest.prototype.confirmMatterNodeCommissioning =
  async function (
    request: ESPRMNGConfirmMatterNodeRequest
  ): Promise<
    ESPRMNGConfirmCommissioningResponse | ESPRMNGConfirmRmngMatterNodeResponse
  > {
    if (!this.requestId || this.requestId.trim() === "") {
      throw new ESPRMNGMatterValidationError(
        MatterValidationErrorCodes.MISSING_REQUEST_ID
      );
    }

    if (!this.groupId || this.groupId.trim() === "") {
      throw new ESPRMNGMatterValidationError(
        MatterValidationErrorCodes.MISSING_GROUP_ID
      );
    }

    if (
      !request.status ||
      (request.status !== MatterStatusTypes.SUCCESS &&
        request.status !== MatterStatusTypes.FAILED)
    ) {
      throw new ESPRMNGMatterValidationError(
        MatterValidationErrorCodes.INVALID_STATUS
      );
    }

    if (request.nodeType === MatterNodeTypes.PURE_MATTER) {
      return confirmPureMatterNode(request, this.requestId, this.groupId);
    }

    if (
      request.nodeType === MatterNodeTypes.RMNG_MATTER ||
      request.nodeType === MatterNodeTypes.RAINMAKER_MATTER
    ) {
      return confirmRmngMatterNode(request, this.requestId, this.groupId);
    }

    throw new ESPRMNGMatterValidationError(
      MatterValidationErrorCodes.UNSUPPORTED_NODE_TYPE
    );
  };
