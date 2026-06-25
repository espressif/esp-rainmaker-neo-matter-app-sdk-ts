/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * Overrides base getGroups so that groups with Matter capability are returned as ESPRMNGFabric.
 */

import {
  ESPRMNGUser,
  ESPSigV4APIManager,
  ESPRMNGStorage,
  APIPathV1,
  ESPRMNGGroup,
  Logger,
} from "@espressif/rmng-base-sdk";
import type { ESPNodeGroupsResponse } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { transformGroup } from "../../utils/helpers/group";
import {
  registerMatterNodes,
} from "../../services/ESPRMNGMatterHelpers/MatterNodeRegistry";
import { buildMatterStubsFromNodeDetails } from "../../services/ESPRMNGMatterHelpers/TransformMatterNodeDetails";

const logger = new Logger("GetGroups");

declare module "@espressif/rmng-base-sdk" {
  interface ESPRMNGUser {
    /**
     * Fetches all groups from the API, persists them via ESPRMNGStorage, and returns them
     * as ESPRMNGGroup or ESPRMNGFabric (when Matter capability is present).
     *
     * @returns Promise resolving to array of ESPRMNGGroup | ESPRMNGFabric.
     */
    getGroups(): Promise<(ESPRMNGGroup | ESPRMNGFabric)[]>;
  }
}

(ESPRMNGUser.prototype as unknown as Record<string, unknown>).getGroups = async function (): Promise<
  (ESPRMNGGroup | ESPRMNGFabric)[]
> {
  logger.debug("getGroups called");
  const api = ESPSigV4APIManager.getInstance();
  const response = await api.request<ESPNodeGroupsResponse>(
    "GET",
    APIPathV1.GROUPS
  );

  await ESPRMNGStorage.saveNodeGroups(response);
  const groups = (response?.groups?.map(transformGroup) ?? []) as (
    | ESPRMNGGroup
    | ESPRMNGFabric
  )[];

  groups.forEach((group) => {
    if (group instanceof ESPRMNGFabric) {
      registerMatterNodes(buildMatterStubsFromNodeDetails(group));
    }
  });

  logger.debug("getGroups completed", `${groups.length} groups`);
  return groups;
};
