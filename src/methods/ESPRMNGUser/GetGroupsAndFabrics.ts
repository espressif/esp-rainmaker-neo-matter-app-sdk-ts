/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ESPRMNGUser,
  ESPRMNGGroup,
  Logger,
} from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { partitionGroupsAndFabrics } from "../../utils/helpers/group";

const logger = new Logger("GetGroupsAndFabrics");

export interface GetGroupsAndFabricsResult {
  groups: ESPRMNGGroup[];
  fabrics: ESPRMNGFabric[];
}

declare module "@espressif/rmng-base-sdk" {
  interface ESPRMNGUser {
    /**
     * Returns all groups and fabrics in two separate arrays.
     * Uses getGroups() and partitions by instanceof ESPRMNGFabric.
     *
     * @returns Promise resolving to { groups, fabrics }.
     */
    getGroupsAndFabrics(): Promise<GetGroupsAndFabricsResult>;
  }
}

(ESPRMNGUser.prototype as unknown as Record<string, unknown>).getGroupsAndFabrics = async function (): Promise<
  GetGroupsAndFabricsResult
> {
  logger.debug("getGroupsAndFabrics called");
  const all = await (this as unknown as ESPRMNGUser).getGroups();
  const { groups, fabrics } = partitionGroupsAndFabrics(all);
  logger.debug("getGroupsAndFabrics completed", {
    groupsCount: groups.length,
    fabricsCount: fabrics.length,
  });
  return { groups, fabrics };
};
