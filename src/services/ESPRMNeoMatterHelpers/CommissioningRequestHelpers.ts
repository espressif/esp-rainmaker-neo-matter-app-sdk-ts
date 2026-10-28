/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPSigV4APIManager,
  APIPathV1,
  Logger,
  type SuccessResponse,
} from "@espressif/rainmaker-neo-base-sdk";
import type { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import type {
  ESPRMNeoAddNodeToMatterFabricRequest,
  ESPRMNeoConfirmRetryOptions,
  ESPRMNeoConfirmUserNodeMappingRequest,
  ESPRMNeoConfirmPureMatterNodeRequest,
  ESPRMNeoConfirmRmneoMatterNodeRequest,
  ESPRMNeoVerifyNodeAssociationRequest,
} from "../../types/io/input";
import type {
  ChallengeNodeAssociationResponse,
  ESPRMNeoChallengeAuthResult,
  ESPRMNeoConfirmCommissioningResponse,
  ESPRMNeoConfirmRmneoMatterNodeResponse,
} from "../../types/io/output";
import {
  ESPRMNeoMatterNodeType,
  MatterStatusTypes,
  MatterValidationErrorCodes,
} from "../../utils/constants";
import {
  AddNodeToMatterFabricBodyKeys,
  CONFIRM_ALREADY_CONFIRMED_MESSAGE,
  DEFAULT_CONFIRM_CAPABILITY,
  FabricValidationErrorMessages,
  VerifyNodeAssociationBodyKeys,
} from "../../utils/constants";
import { getGroupIdOrThrow } from "../../utils/helpers/fabric";
import { retryBounded } from "../../utils/helpers/retry";
import {
  isAlreadyConfirmedError,
  resolveCloudNodeType,
} from "../../utils/helpers/commissioning";
import { buildNodeConfigPayload } from "./BuildNodeConfigPayload";
import { putNodeConfigWithRetry } from "./NodeConfigHelpers";
import type { VerifyMatterResponse } from "../../types/io/output";
import { ESPRMNeoMatterValidationError } from "../../utils/error/ESPRMNeoMatterValidationError";

const logger = new Logger("CommissioningRequestHelpers");

/** Cloud node-association API response: SuccessResponse plus optional status/description. */
interface MatterCommissioningApiResponse extends SuccessResponse {
  status?: string;
  description?: string;
}

export function buildConfirmUserNodeMappingBody(
  params: ESPRMNeoConfirmUserNodeMappingRequest
): Record<string, unknown> {
  if (params.capabilities && params.capabilities.length > 0) {
    return { capabilities: params.capabilities };
  }
  return {};
}

export function buildVerifyNodeAssociationBody(
  params: ESPRMNeoVerifyNodeAssociationRequest
): Record<string, string> {
  if (!params.requestId || !params.challengeResponse || !params.nodeId) {
    throw new Error(
      FabricValidationErrorMessages.REQUEST_ID_CHALLENGE_NODE_ID_REQUIRED
    );
  }

  return {
    [VerifyNodeAssociationBodyKeys.CHALLENGE_RESPONSE]:
      params.challengeResponse,
    [VerifyNodeAssociationBodyKeys.NODE_ID]: params.nodeId,
  };
}

export function buildAddNodeToMatterFabricBody(
  params: ESPRMNeoAddNodeToMatterFabricRequest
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
  params: ESPRMNeoConfirmUserNodeMappingRequest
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

/**
 * Confirms the user-node mapping with the shared retry policy.
 *
 * Single implementation behind both public entry points —
 * `ESPRMNeoFabric.confirmUserNodeMappingWithRetry` (iOS SDK-driven flow) and
 * `confirmPureMatterNode` (Android headless flow) — so the wire body and the
 * retry/already-confirmed semantics can never drift between platforms.
 */
export async function postConfirmUserNodeMappingWithRetry(
  fabric: { groupId?: string },
  params: ESPRMNeoConfirmUserNodeMappingRequest,
  options: ESPRMNeoConfirmRetryOptions = {}
): Promise<SuccessResponse> {
  return retryBounded(async () => {
    try {
      return await postConfirmUserNodeMapping(fabric, params);
    } catch (error) {
      // The confirm endpoint is single-use, so a request the cloud no longer
      // recognises was consumed by an earlier confirm that succeeded — the
      // mapping is already done. Retrying past that would report a completed
      // commissioning as failed.
      if (isAlreadyConfirmedError(error)) {
        logger.debug("confirm already consumed, treating as success", {
          requestId: params.requestId,
        });
        return { message: CONFIRM_ALREADY_CONFIRMED_MESSAGE };
      }
      throw error;
    }
  }, options);
}

export async function postVerifyNodeAssociation(
  fabric: { groupId?: string },
  params: ESPRMNeoVerifyNodeAssociationRequest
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
  fabric: ESPRMNeoFabric,
  params: ESPRMNeoAddNodeToMatterFabricRequest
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
    throw new ESPRMNeoMatterValidationError(code);
  }
  return value;
}

export async function confirmPureMatterNode(
  request: ESPRMNeoConfirmPureMatterNodeRequest,
  requestId: string,
  groupId: string
): Promise<ESPRMNeoConfirmCommissioningResponse> {
  if (request.status === MatterStatusTypes.FAILED) {
    return {
      status: request.status,
      description: request.description ?? "Commissioning failed",
    };
  }

  // Explicit capability tagging: without it the backend falls back to a
  // node_id == matter_node_id heuristic to classify the node as pure Matter.
  const response = await postConfirmUserNodeMappingWithRetry(
    { groupId },
    {
      requestId,
      capabilities: request.capabilities ?? [DEFAULT_CONFIRM_CAPABILITY],
    }
  );
  const responseRecord = response as MatterCommissioningApiResponse;

  const nodeConfigPushed = await writePureMatterNodeConfig(
    request,
    requestId,
    groupId
  );

  return {
    status: responseRecord.status ?? MatterStatusTypes.SUCCESS,
    description: responseRecord.description ?? responseRecord.message ?? "",
    nodeConfigPushed,
  };
}

/**
 * Best-effort node-config write after a successful pure-Matter confirm. The
 * node is already commissioned and mapped at this point, so a failed config
 * PUT must never fail commissioning — the app re-pushes pending configs on its
 * next group sync instead. Shared by the Android headless confirm and the
 * SDK-driven (iOS) flow so the payload, retry and failure handling match.
 * @param fabric - Fabric (or `{ groupId }`) the node was confirmed into.
 * @param nodeId - RMNeo node id the config is written for.
 * @param matterMeta - `metadata.Matter` endpoint tree the payload is built from.
 * @param logContext - Extra fields for the warning on failure.
 * @returns True when the PUT landed.
 */
export async function pushPureMatterNodeConfig(
  fabric: { groupId?: string },
  nodeId: string,
  matterMeta: Record<string, unknown>,
  logContext: Record<string, unknown> = {}
): Promise<boolean> {
  try {
    const payload = buildNodeConfigPayload(matterMeta);
    await putNodeConfigWithRetry(fabric, nodeId, payload);
    return true;
  } catch (error) {
    logger.warn(
      "pure-Matter node config write failed; commissioning proceeds",
      {
        ...logContext,
        nodeId,
        error: error instanceof Error ? error.message : String(error),
      }
    );
    return false;
  }
}

async function writePureMatterNodeConfig(
  request: ESPRMNeoConfirmPureMatterNodeRequest,
  requestId: string,
  groupId: string
): Promise<boolean> {
  const matterMeta = (request.metadata as Record<string, unknown> | undefined)
    ?.Matter as Record<string, unknown> | undefined;
  const nodeId = request.nodeId?.trim();

  if (!matterMeta || !nodeId) {
    return false;
  }

  // The cloud rejects this PUT with 403 for anything but a pure Matter node, so
  // never spend the attempt when its own ids already say the node is a hybrid.
  if (
    resolveCloudNodeType(nodeId, request.matterNodeId) ===
    ESPRMNeoMatterNodeType.rmneoMatter
  ) {
    return false;
  }

  return pushPureMatterNodeConfig({ groupId }, nodeId, matterMeta, {
    requestId,
  });
}

export async function performRmneoChallengeAuth(
  request: ESPRMNeoConfirmRmneoMatterNodeRequest,
  requestId: string,
  groupId: string
): Promise<ESPRMNeoChallengeAuthResult> {
  requireNonEmpty(requestId, MatterValidationErrorCodes.MISSING_REQUEST_ID);
  requireNonEmpty(groupId, MatterValidationErrorCodes.MISSING_GROUP_ID);

  const rmneoNodeId = requireNonEmpty(
    request.rmneoNodeId ?? request.rainmakerNodeId,
    MatterValidationErrorCodes.MISSING_RAINMAKER_NODE_ID
  );
  requireNonEmpty(
    request.matterNodeId,
    MatterValidationErrorCodes.MISSING_MATTER_NODE_ID
  );
  requireNonEmpty(
    request.challengeResponse,
    MatterValidationErrorCodes.MISSING_CHALLENGE_RESPONSE
  );

  const fabric = { groupId };
  const verifyResponse = await postVerifyNodeAssociation(fabric, {
    requestId,
    challengeResponse: request.challengeResponse,
    nodeId: rmneoNodeId,
  });
  const verifyRecord = verifyResponse as MatterCommissioningApiResponse;
  const verifiedNodeId = verifyResponse.node_id ?? rmneoNodeId;

  return {
    status: verifyRecord.status ?? MatterStatusTypes.SUCCESS,
    description: verifyRecord.description ?? verifyRecord.message ?? "",
    isRmneoNode: true,
    rmneoNodeId: verifiedNodeId,
    matterNodeId: request.matterNodeId,
    nodeMetadata: request.metadata ?? {},
  };
}

export async function confirmRmneoMatterNode(
  request: ESPRMNeoConfirmRmneoMatterNodeRequest,
  requestId: string,
  groupId: string
): Promise<ESPRMNeoConfirmRmneoMatterNodeResponse> {
  if (request.status === MatterStatusTypes.FAILED) {
    return {
      status: request.status,
      description: request.description ?? "Commissioning failed",
    };
  }

  const authResult = await performRmneoChallengeAuth(
    request,
    requestId,
    groupId
  );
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
    isRmneoNode: authResult.isRmneoNode,
    rmneoNodeId: authResult.rmneoNodeId,
    matterNodeId: authResult.matterNodeId,
    nodeMetadata: authResult.nodeMetadata,
  };
}
