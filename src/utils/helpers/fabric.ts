/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  APIPathV1,
  ESPSigV4APIManager,
} from "@espressif/rainmaker-neo-base-sdk";
import type { ESPRMNeoGroup } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import type {
  ESPRMNeoMatterCapabilityResponse,
  ESPRMNeoCreateFabricResponse,
  ESPRMNeoAddGroupCapabilitiesResponse,
} from "../../types/io/output";
import {
  FabricValidationErrorMessages,
  MatterAPIPath,
  MatterFabricErrorCodes,
  CREATE_FABRIC_CAPABILITY_MATTER,
  CreateNewFabricBodyKeys,
} from "../constants";
import { ESPRMNeoMatterFabricError } from "../error/ESPRMNeoMatterFabricError";

/**
 * Returns groupId from a fabric-like instance or throws with the given message.
 *
 * @param instance - Object that may have a groupId (e.g. ESPRMNeoFabric instance).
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

type GroupsListWireResponse = {
  groups?: Array<{
    group_id?: string;
    matter?: ESPRMNeoMatterCapabilityResponse;
  }>;
};

/** Fetches inline `matter` for a group from GET /v1/groups and persists when present. */
export async function fetchMatterDetailsFromGroupsApi(
  groupId: string
): Promise<ESPRMNeoMatterCapabilityResponse | undefined> {
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<GroupsListWireResponse>(
    "GET",
    APIPathV1.GROUPS
  );
  return response.groups?.find((g) => g.group_id === groupId)?.matter;
}

/**
 * Enables Matter capability on an existing RMNeo group (POST /v1/groups/{groupId}/capabilities).
 * Persists returned `matter` details to storage when present.
 */
export async function enableMatterCapabilityOnGroup(
  groupId: string
): Promise<ESPRMNeoMatterCapabilityResponse> {
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<ESPRMNeoAddGroupCapabilitiesResponse>(
    "POST",
    MatterAPIPath.groupCapabilities(groupId),
    {
      [CreateNewFabricBodyKeys.CAPABILITIES]: [CREATE_FABRIC_CAPABILITY_MATTER],
    }
  );

  if (!response.matter?.root_ca) {
    throw new ESPRMNeoMatterFabricError(
      MatterFabricErrorCodes.FABRIC_CONVERSION_FAILED
    );
  }
  return response.matter;
}

/** Group-like shape used to convert an RMNeo group into a Matter fabric. */
export interface ConvertibleRmneoGroup {
  groupId: string;
  groupName: string;
  nodeIds?: string[];
  subgroups?: ESPRMNeoGroup[];
  fabricDetails?: ESPRMNeoMatterCapabilityResponse;
}

/**
 * Converts a plain {@link ESPRMNeoGroup} into an {@link ESPRMNeoFabric} by enabling Matter
 * capability when needed, or reusing details already on the group, in storage, or on GET /v1/groups.
 */
export async function convertRmneoGroupToMatterFabric(
  group: ConvertibleRmneoGroup
): Promise<ESPRMNeoFabric> {
  const groupId = getGroupIdOrThrow(
    group,
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_CONVERT_TO_FABRIC
  );

  const inlineMatter = group.fabricDetails;
  if (inlineMatter?.root_ca) {
    throw new ESPRMNeoMatterFabricError(
      MatterFabricErrorCodes.FABRIC_CONVERSION_FAILED
    );
  }

  let matter = inlineMatter ?? (await fetchMatterDetailsFromGroupsApi(groupId));

  if (!matter?.root_ca) {
    matter = await enableMatterCapabilityOnGroup(groupId);
  }

  return new ESPRMNeoFabric(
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
  fabric: ESPRMNeoFabric
): Promise<ESPRMNeoMatterCapabilityResponse> {
  const groupId = getGroupIdOrThrow(
    fabric,
    FabricValidationErrorMessages.GROUP_ID_REQUIRED_GET_FABRIC_DETAILS
  );

  if (fabric.fabricDetails?.root_ca) {
    return fabric.fabricDetails;
  }

  const fromApi = await fetchMatterDetailsFromGroupsApi(groupId);
  if (fromApi?.root_ca) {
    return fromApi;
  }

  throw new ESPRMNeoMatterFabricError(MatterFabricErrorCodes.FABRIC_NOT_FOUND);
}

/**
 * Builds an ESPRMNeoFabric from the create-fabric API response.
 *
 * @param response - Response from POST /v1/groups (create fabric).
 * @param groupName - Display name used when creating the fabric.
 * @returns ESPRMNeoFabric instance.
 */
export function buildFabricFromCreateResponse(
  response: ESPRMNeoCreateFabricResponse,
  groupName: string
): ESPRMNeoFabric {
  return new ESPRMNeoFabric(
    {
      groupId: response.group_id,
      groupName,
      nodeIds: [],
      subgroups: [],
    },
    response.matter
  );
}

/** Group-like shape (e.g. ESPRMNeoGroup) used to build an ESPRMNeoFabric. */
export interface GroupLikeForFabric {
  groupId: string;
  groupName: string;
  nodeIds?: string[];
}

/**
 * Builds an ESPRMNeoFabric from a group (e.g. ESPRMNeoGroup) without Matter details.
 * Use when the group is not already an ESPRMNeoFabric but you need a fabric instance.
 *
 * @param group - Group with at least groupId and groupName.
 * @returns ESPRMNeoFabric instance (no fabricDetails).
 */
export function fabricFromGroup(group: GroupLikeForFabric): ESPRMNeoFabric {
  return new ESPRMNeoFabric({
    groupId: group.groupId,
    groupName: group.groupName,
    nodeIds: group.nodeIds,
  });
}

/**
 * Creates a minimal ESPRMNeoFabric with only groupId set (no name, no Matter details).
 * Use as a fallback when group lookup fails or details are unavailable.
 *
 * @param groupId - Fabric/group ID.
 * @returns ESPRMNeoFabric instance.
 */
export function createLightweightFabric(groupId: string): ESPRMNeoFabric {
  return new ESPRMNeoFabric({ groupId, groupName: "" });
}
