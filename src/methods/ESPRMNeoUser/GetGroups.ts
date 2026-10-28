/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * Overrides base getGroups so that groups with Matter capability are returned as ESPRMNeoFabric.
 */

import {
  ESPRMNeoUser,
  ESPSigV4APIManager,
  APIPathV1,
  ESPRMNeoGroup,
  Logger,
} from "@espressif/rainmaker-neo-base-sdk";
import type { ESPNodeGroupsResponse } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import { transformGroup } from "../../utils/helpers/group";

const logger = new Logger("GetGroups");

declare module "@espressif/rainmaker-neo-base-sdk" {
  interface ESPRMNeoUser {
    /**
     * Fetches all groups from the API and returns them
     * as ESPRMNeoGroup or ESPRMNeoFabric (when Matter capability is present).
     *
     * @returns Promise resolving to array of ESPRMNeoGroup | ESPRMNeoFabric.
     */
    getGroups(): Promise<(ESPRMNeoGroup | ESPRMNeoFabric)[]>;
  }
}

(ESPRMNeoUser.prototype as unknown as Record<string, unknown>).getGroups =
  async function (): Promise<(ESPRMNeoGroup | ESPRMNeoFabric)[]> {
    logger.debug("getGroups called");
    const api = ESPSigV4APIManager.getInstance();
    const response = await api.request<ESPNodeGroupsResponse>(
      "GET",
      APIPathV1.GROUPS
    );
    const groups = (response?.groups?.map(transformGroup) ?? []) as (
      | ESPRMNeoGroup
      | ESPRMNeoFabric
    )[];

    logger.debug("getGroups completed", `${groups.length} groups`);
    return groups;
  };
