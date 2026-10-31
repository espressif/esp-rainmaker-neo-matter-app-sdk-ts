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
import type {
  ESPRMNeoConfirmRetryOptions,
  ESPRMNeoMatterNodeConfigPayload,
  ESPRMNeoNodeConfigWritePayload,
} from "../../types/io/input";
import { FabricValidationErrorMessages } from "../../utils/constants";
import { getGroupIdOrThrow } from "../../utils/helpers/fabric";
import { retryBounded } from "../../utils/helpers/retry";
import type { DerivedNodeConfig } from "../../mapping/raise";
import { isNodeConfigUnavailableError } from "./nodeCapabilities";

const logger = new Logger("NodeConfigHelpers");

/** PUT the Matter node config (pure Matter nodes only; 403 otherwise). */
export async function postSetNodeConfig(
  fabric: { groupId?: string },
  nodeId: string,
  payload: ESPRMNeoNodeConfigWritePayload
): Promise<SuccessResponse> {
  if (!nodeId) {
    throw new Error(FabricValidationErrorMessages.NODE_ID_REQUIRED_NODE_CONFIG);
  }
  const groupId = getGroupIdOrThrow(
    fabric,
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_NODE_CONFIG
  );
  const api = ESPSigV4APIManager.getInstance();
  return api.request<SuccessResponse>(
    "PUT",
    APIPathV1.groupNodeConfig(groupId, nodeId),
    payload
  );
}

/**
 * GET the Matter node config. Returns `null` when the node has no config yet —
 * the cloud 500s ("Node has no config") until the first PUT lands, and callers
 * must treat that as "fall back to commissioning metadata", not as a failure.
 */
export async function fetchNodeConfig(
  fabric: { groupId?: string },
  nodeId: string
): Promise<ESPRMNeoMatterNodeConfigPayload | DerivedNodeConfig | null> {
  if (!nodeId) {
    throw new Error(FabricValidationErrorMessages.NODE_ID_REQUIRED_NODE_CONFIG);
  }
  const groupId = getGroupIdOrThrow(
    fabric,
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_NODE_CONFIG
  );
  const api = ESPSigV4APIManager.getInstance();
  try {
    return await api.request<
      ESPRMNeoMatterNodeConfigPayload | DerivedNodeConfig
    >("GET", APIPathV1.groupNodeConfig(groupId, nodeId));
  } catch (error) {
    const status = (error as { status?: number } | undefined)?.status;
    if (status === 404 || isNodeConfigUnavailableError(error)) {
      return null;
    }
    throw error;
  }
}

/**
 * PUT the node config with bounded retries. The PUT is idempotent, and a brief
 * retry window also covers the cloud's eventual consistency between the
 * confirm (which tags the node pure Matter) and the config endpoint accepting
 * writes (403 until the tag lands).
 */
export async function putNodeConfigWithRetry(
  fabric: { groupId?: string },
  nodeId: string,
  payload: ESPRMNeoNodeConfigWritePayload,
  options: ESPRMNeoConfirmRetryOptions = {}
): Promise<SuccessResponse> {
  return retryBounded(
    () => postSetNodeConfig(fabric, nodeId, payload),
    options,
    (_error, attempt) => {
      logger.debug("node config PUT failed", { attempt, nodeId });
    }
  );
}
