/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPSigV4APIManager,
  APIPathV1,
  type SuccessResponse,
} from "@espressif/rmng-base-sdk";
import type { ESPRMNGFabric } from "../../ESPRMNGFabric";
import type {
  ESPRMNGAddNodeToMatterFabricRequest,
  ESPRMNGConfirmUserNodeMappingRequest,
  ESPRMNGConfirmPureMatterNodeRequest,
  ESPRMNGConfirmRmngMatterNodeRequest,
  ESPRMNGVerifyNodeAssociationRequest,
} from "../../types/io/input";
import type {
  ChallengeNodeAssociationResponse,
  ESPRMNGChallengeAuthResult,
  ESPRMNGConfirmCommissioningResponse,
  ESPRMNGConfirmRmngMatterNodeResponse,
} from "../../types/io/output";
import {
  MatterStatusTypes,
  MatterValidationErrorCodes,
} from "../../utils/constants";
import {
  AddNodeToMatterFabricBodyKeys,
  FabricValidationErrorMessages,
  VerifyNodeAssociationBodyKeys,
} from "../../utils/constants";
import { getGroupIdOrThrow } from "../../utils/helpers/fabric";
import type { VerifyMatterResponse } from "../../types/io/output";
import { ESPRMNGMatterValidationError } from "../../utils/error/ESPRMNGMatterValidationError";

/** Cloud node-association API response: SuccessResponse plus optional status/description. */
interface MatterCommissioningApiResponse extends SuccessResponse {
  status?: string;
  description?: string;
}

export function buildConfirmUserNodeMappingBody(
  params: ESPRMNGConfirmUserNodeMappingRequest
): Record<string, unknown> {
  if (params.capabilities && params.capabilities.length > 0) {
    return { capabilities: params.capabilities };
  }
  return {};
}

export function buildVerifyNodeAssociationBody(
  params: ESPRMNGVerifyNodeAssociationRequest
): Record<string, string> {
  if (!params.requestId || !params.challengeResponse || !params.nodeId) {
    throw new Error(
      FabricValidationErrorMessages.REQUEST_ID_CHALLENGE_NODE_ID_REQUIRED
    );
  }

  return {
    [VerifyNodeAssociationBodyKeys.CHALLENGE_RESPONSE]: params.challengeResponse,
    [VerifyNodeAssociationBodyKeys.NODE_ID]: params.nodeId,
  };
}

export function buildAddNodeToMatterFabricBody(
  params: ESPRMNGAddNodeToMatterFabricRequest
): Record<string, string> {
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

  return body;
}

export async function postConfirmUserNodeMapping(
  fabric: { groupId?: string },
  params: ESPRMNGConfirmUserNodeMappingRequest
): Promise<SuccessResponse> {
  if (!params.requestId) {
    throw new Error(FabricValidationErrorMessages.REQUEST_ID_REQUIRED);
  }

  const groupId = getGroupIdOrThrow(
    fabric,
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_CONFIRM_MAPPING
  );
  const body = buildConfirmUserNodeMappingBody(params);
  const api = ESPSigV4APIManager.getInstance();
  return api.request<SuccessResponse>(
    "POST",
    APIPathV1.groupNodeAssocConfirm(groupId, params.requestId),
    body
  );
}

export async function postVerifyNodeAssociation(
  fabric: { groupId?: string },
  params: ESPRMNGVerifyNodeAssociationRequest
): Promise<ChallengeNodeAssociationResponse> {
  const body = buildVerifyNodeAssociationBody(params);
  const groupId = getGroupIdOrThrow(
    fabric,
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_ADD_NODE
  );

  const api = ESPSigV4APIManager.getInstance();
  return api.request<ChallengeNodeAssociationResponse>(
    "POST",
    APIPathV1.groupNodeAssocVerify(groupId, params.requestId),
    body
  );
}

export async function postAddNodeToMatterFabric(
  fabric: ESPRMNGFabric,
  params: ESPRMNGAddNodeToMatterFabricRequest
): Promise<VerifyMatterResponse> {
  const body = buildAddNodeToMatterFabricBody(params);
  const groupId = getGroupIdOrThrow(
    fabric,
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_ADD_NODE
  );

  const api = ESPSigV4APIManager.getInstance();
  return api.request<VerifyMatterResponse>(
    "POST",
    APIPathV1.groupNodeAssocVerify(groupId, params.requestId),
    body
  );
}

function requireNonEmpty(
  value: string | undefined,
  code: (typeof MatterValidationErrorCodes)[keyof typeof MatterValidationErrorCodes]
): string {
  if (!value || value.trim() === "") {
    throw new ESPRMNGMatterValidationError(code);
  }
  return value;
}

export async function confirmPureMatterNode(
  request: ESPRMNGConfirmPureMatterNodeRequest,
  requestId: string,
  groupId: string
): Promise<ESPRMNGConfirmCommissioningResponse> {
  if (request.status === MatterStatusTypes.FAILED) {
    return {
      status: request.status,
      description: request.description ?? "Commissioning failed",
    };
  }

  const response = await postConfirmUserNodeMapping({ groupId }, {
    requestId,
  });
  const responseRecord = response as MatterCommissioningApiResponse;

  return {
    status: responseRecord.status ?? MatterStatusTypes.SUCCESS,
    description: responseRecord.description ?? responseRecord.message ?? "",
  };
}

export async function performRmngChallengeAuth(
  request: ESPRMNGConfirmRmngMatterNodeRequest,
  requestId: string,
  groupId: string
): Promise<ESPRMNGChallengeAuthResult> {
  requireNonEmpty(requestId, MatterValidationErrorCodes.MISSING_REQUEST_ID);
  requireNonEmpty(groupId, MatterValidationErrorCodes.MISSING_GROUP_ID);

  const rmngNodeId = requireNonEmpty(
    request.rmngNodeId ?? request.rainmakerNodeId,
    MatterValidationErrorCodes.MISSING_RAINMAKER_NODE_ID
  );
  requireNonEmpty(request.matterNodeId, MatterValidationErrorCodes.MISSING_MATTER_NODE_ID);
  requireNonEmpty(
    request.challengeResponse,
    MatterValidationErrorCodes.MISSING_CHALLENGE_RESPONSE
  );

  const fabric = { groupId };
  const verifyResponse = await postVerifyNodeAssociation(fabric, {
    requestId,
    challengeResponse: request.challengeResponse,
    nodeId: rmngNodeId,
  });
  const verifyRecord = verifyResponse as MatterCommissioningApiResponse;
  const verifiedNodeId = verifyResponse.node_id ?? rmngNodeId;

  return {
    status: verifyRecord.status ?? MatterStatusTypes.SUCCESS,
    description: verifyRecord.description ?? verifyRecord.message ?? "",
    isRmngNode: true,
    rmngNodeId: verifiedNodeId,
    matterNodeId: request.matterNodeId,
    nodeMetadata: request.metadata ?? {},
  };
}

export async function confirmRmngMatterNode(
  request: ESPRMNGConfirmRmngMatterNodeRequest,
  requestId: string,
  groupId: string
): Promise<ESPRMNGConfirmRmngMatterNodeResponse> {
  if (request.status === MatterStatusTypes.FAILED) {
    return {
      status: request.status,
      description: request.description ?? "Commissioning failed",
    };
  }

  const authResult = await performRmngChallengeAuth(request, requestId, groupId);
  const confirmResponse = await postConfirmUserNodeMapping(
    { groupId },
    {
      requestId,
      capabilities: request.capabilities,
    }
  );
  const confirmRecord = confirmResponse as MatterCommissioningApiResponse;

  return {
    status: confirmRecord.status ?? authResult.status,
    description:
      confirmRecord.description ??
      confirmRecord.message ??
      authResult.description,
    isRmngNode: authResult.isRmngNode,
    rmngNodeId: authResult.rmngNodeId,
    matterNodeId: authResult.matterNodeId,
    nodeMetadata: authResult.nodeMetadata,
  };
}
