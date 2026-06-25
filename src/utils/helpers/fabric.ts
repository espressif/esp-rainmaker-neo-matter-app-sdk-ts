/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  APIPathV1,
  ESPSigV4APIManager,
  ESPRMNGStorage,
} from "@espressif/rmng-base-sdk";
import type { ESPRMNGGroup } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import type {
  ESPRMNGMatterCapabilityResponse,
  ESPRMNGCreateFabricResponse,
  ESPRMNGAddGroupCapabilitiesResponse,
} from "../../types/io/output";
import {
  FABRIC_DETAILS_STORAGE_KEY_PREFIX,
  FabricValidationErrorMessages,
  MatterAPIPath,
  MatterFabricErrorCodes,
  CREATE_FABRIC_CAPABILITY_MATTER,
  CreateNewFabricBodyKeys,
} from "../constants";
import { ESPRMNGMatterFabricError } from "../error/ESPRMNGMatterFabricError";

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

/** Loads Matter capability details persisted at fabric creation or capability enable. */
export async function loadPersistedFabricMatterDetails(
  groupId: string
): Promise<ESPRMNGMatterCapabilityResponse | undefined> {
  const raw = await ESPRMNGStorage.getItem(
    FABRIC_DETAILS_STORAGE_KEY_PREFIX + groupId
  );
  if (!raw) {
    return undefined;
  }
  try {
    return JSON.parse(raw) as ESPRMNGMatterCapabilityResponse;
  } catch {
    return undefined;
  }
}

type GroupsListWireResponse = {
  groups?: Array<{
    group_id?: string;
    matter?: ESPRMNGMatterCapabilityResponse;
  }>;
};

/** Fetches inline `matter` for a group from GET /v1/groups and persists when present. */
export async function fetchMatterDetailsFromGroupsApi(
  groupId: string
): Promise<ESPRMNGMatterCapabilityResponse | undefined> {
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<GroupsListWireResponse>(
    "GET",
    APIPathV1.GROUPS
  );
  const matter = response.groups?.find((g) => g.group_id === groupId)?.matter;
  if (matter?.root_ca) {
    await persistFabricMatterDetails(groupId, matter);
  }
  return matter;
}

/**
 * Enables Matter capability on an existing RMNG group (POST /v1/groups/{groupId}/capabilities).
 * Persists returned `matter` details to storage when present.
 */
export async function enableMatterCapabilityOnGroup(
  groupId: string
): Promise<ESPRMNGMatterCapabilityResponse> {
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<ESPRMNGAddGroupCapabilitiesResponse>(
    "POST",
    MatterAPIPath.groupCapabilities(groupId),
    {
      [CreateNewFabricBodyKeys.CAPABILITIES]: [
        CREATE_FABRIC_CAPABILITY_MATTER,
      ],
    }
  );

  if (!response.matter?.root_ca) {
    throw new ESPRMNGMatterFabricError(
      MatterFabricErrorCodes.FABRIC_CONVERSION_FAILED
    );
  }

  await persistFabricMatterDetails(groupId, response.matter);
  return response.matter;
}

/** Group-like shape used to convert an RMNG group into a Matter fabric. */
export interface ConvertibleRmngGroup {
  groupId: string;
  groupName: string;
  nodeIds?: string[];
  subgroups?: ESPRMNGGroup[];
  fabricDetails?: ESPRMNGMatterCapabilityResponse;
}

/**
 * Converts a plain {@link ESPRMNGGroup} into an {@link ESPRMNGFabric} by enabling Matter
 * capability when needed, or reusing details already on the group, in storage, or on GET /v1/groups.
 */
export async function convertRmngGroupToMatterFabric(
  group: ConvertibleRmngGroup
): Promise<ESPRMNGFabric> {
  const groupId = getGroupIdOrThrow(
    group,
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_CONVERT_TO_FABRIC
  );

  const inlineMatter = group.fabricDetails;
  if (inlineMatter?.root_ca) {
    throw new ESPRMNGMatterFabricError(
      MatterFabricErrorCodes.FABRIC_CONVERSION_FAILED
    );
  }

  let matter =
    inlineMatter ??
    (await loadPersistedFabricMatterDetails(groupId)) ??
    (await fetchMatterDetailsFromGroupsApi(groupId));

  if (!matter?.root_ca) {
    matter = await enableMatterCapabilityOnGroup(groupId);
  }

  return new ESPRMNGFabric(
    {
      groupId: group.groupId,
      groupName: group.groupName,
      nodeIds: group.nodeIds,
      subgroups: group.subgroups,
    },
    matter
  );
}

/**
 * Resolves Matter fabric capability details from the fabric instance, local storage,
 * or a fresh GET /v1/groups response.
 */
export async function resolveFabricMatterDetails(
  fabric: ESPRMNGFabric
): Promise<ESPRMNGMatterCapabilityResponse> {
  const groupId = getGroupIdOrThrow(
    fabric,
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_GET_FABRIC_DETAILS
  );

  if (fabric.fabricDetails?.root_ca) {
    return fabric.fabricDetails;
  }

  const persisted = await loadPersistedFabricMatterDetails(groupId);
  if (persisted?.root_ca) {
    return persisted;
  }

  const fromApi = await fetchMatterDetailsFromGroupsApi(groupId);
  if (fromApi?.root_ca) {
    return fromApi;
  }

  throw new ESPRMNGMatterFabricError(MatterFabricErrorCodes.FABRIC_NOT_FOUND);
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
