/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoMatterCommissioningRequest } from "../../ESPRMNeoMatterCommissioningRequest";
import type { ESPRMNeoConfirmMatterNodeRequest } from "../../types/io/input";
import type {
  ESPRMNeoConfirmCommissioningResponse,
  ESPRMNeoConfirmRmneoMatterNodeResponse,
} from "../../types/io/output";
import { ESPRMNeoMatterValidationError } from "../../utils/error/ESPRMNeoMatterValidationError";
import {
  MatterNodeTypes,
  MatterStatusTypes,
  MatterValidationErrorCodes,
} from "../../utils/constants";
import {
  confirmPureMatterNode,
  confirmRmneoMatterNode,
} from "../../services/ESPRMNeoMatterHelpers/CommissioningRequestHelpers";

declare module "../../ESPRMNeoMatterCommissioningRequest" {
  interface ESPRMNeoMatterCommissioningRequest {
    confirmMatterNodeCommissioning(
      request: ESPRMNeoConfirmMatterNodeRequest
    ): Promise<
      | ESPRMNeoConfirmCommissioningResponse
      | ESPRMNeoConfirmRmneoMatterNodeResponse
    >;
  }
}

ESPRMNeoMatterCommissioningRequest.prototype.confirmMatterNodeCommissioning =
  async function (
    request: ESPRMNeoConfirmMatterNodeRequest
  ): Promise<
    | ESPRMNeoConfirmCommissioningResponse
    | ESPRMNeoConfirmRmneoMatterNodeResponse
  > {
    if (!this.requestId || this.requestId.trim() === "") {
      throw new ESPRMNeoMatterValidationError(
        MatterValidationErrorCodes.MISSING_REQUEST_ID
      );
    }

    if (!this.groupId || this.groupId.trim() === "") {
      throw new ESPRMNeoMatterValidationError(
        MatterValidationErrorCodes.MISSING_GROUP_ID
      );
    }

    if (
      !request.status ||
      (request.status !== MatterStatusTypes.SUCCESS &&
        request.status !== MatterStatusTypes.FAILED)
    ) {
      throw new ESPRMNeoMatterValidationError(
        MatterValidationErrorCodes.INVALID_STATUS
      );
    }

    if (request.nodeType === MatterNodeTypes.PURE_MATTER) {
      return confirmPureMatterNode(request, this.requestId, this.groupId);
    }

    if (
      request.nodeType === MatterNodeTypes.RMNEO_MATTER ||
      request.nodeType === MatterNodeTypes.RAINMAKER_MATTER
    ) {
      return confirmRmneoMatterNode(request, this.requestId, this.groupId);
    }

    throw new ESPRMNeoMatterValidationError(
      MatterValidationErrorCodes.UNSUPPORTED_NODE_TYPE
    );
  };
