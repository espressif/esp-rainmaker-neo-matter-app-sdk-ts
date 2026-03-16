/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGStorage } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import type {
  ESPRMNGMatterCapabilityResponse,
  ESPRMNGCreateFabricResponse,
} from "../../types/output";
import { FABRIC_DETAILS_STORAGE_KEY_PREFIX } from "../constants";

/**
 * Returns groupId from a fabric-like instance or throws with the given message.
 *
 * @param instance - Object that may have a groupId (e.g. ESPRNMGFabric instance).
 * @param errorMessage - Message to throw when groupId is missing.
 * @returns The groupId string.
 * @throws Error when groupId is missing or empty.
 */
export function getGroupIdOrThrow(
  instance: { groupId?: string },
  errorMessage: string
): string {
  const groupId = instance.groupId;
  if (!groupId) {
    throw new Error(errorMessage);
  }
  return groupId;
}

/**
 * Persists Matter capability details for a fabric to storage.
 * Uses FABRIC_DETAILS_STORAGE_KEY_PREFIX + groupId as the storage key.
 *
 * @param groupId - Fabric/group ID.
 * @param matter - Matter capability response (fabric_id, root_ca, ipk, CATs).
 */
export async function persistFabricMatterDetails(
  groupId: string,
  matter: ESPRMNGMatterCapabilityResponse
): Promise<void> {
  await ESPRMNGStorage.setItem(
    FABRIC_DETAILS_STORAGE_KEY_PREFIX + groupId,
    JSON.stringify(matter)
  );
}

/**
 * Builds an ESPRMNGFabric from the create-fabric API response.
 * Does not persist Matter details; call persistFabricMatterDetails when needed.
 *
 * @param response - Response from POST /v1/groups (create fabric).
 * @param groupName - Display name used when creating the fabric.
 * @returns ESPRMNGFabric instance.
 */
export function buildFabricFromCreateResponse(
  response: ESPRMNGCreateFabricResponse,
  groupName: string
): ESPRMNGFabric {
  return new ESPRMNGFabric(
    {
      groupId: response.group_id,
      groupName,
      nodeIds: [],
      subgroups: [],
    },
    response.matter
  );
}

/** Group-like shape (e.g. ESPRMNGGroup) used to build an ESPRMNGFabric. */
export interface GroupLikeForFabric {
  groupId: string;
  groupName: string;
  nodeIds?: string[];
}

/**
 * Builds an ESPRMNGFabric from a group (e.g. ESPRMNGGroup) without Matter details.
 * Use when the group is not already an ESPRMNGFabric but you need a fabric instance.
 *
 * @param group - Group with at least groupId and groupName.
 * @returns ESPRMNGFabric instance (no fabricDetails).
 */
export function fabricFromGroup(
  group: GroupLikeForFabric
): ESPRMNGFabric {
  return new ESPRMNGFabric({
    groupId: group.groupId,
    groupName: group.groupName,
    nodeIds: group.nodeIds,
  });
}

/**
 * Creates a minimal ESPRMNGFabric with only groupId set (no name, no Matter details).
 * Use as a fallback when group lookup fails or details are unavailable.
 *
 * @param groupId - Fabric/group ID.
 * @returns ESPRMNGFabric instance.
 */
export function createLightweightFabric(groupId: string): ESPRMNGFabric {
  return new ESPRMNGFabric({ groupId, groupName: "" });
}
