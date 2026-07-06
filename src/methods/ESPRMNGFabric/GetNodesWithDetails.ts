/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rmng-base-sdk";
import { ESPRMNGNode } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import { ESPRMNGMatterNode } from "../../ESPRMNGMatterNode";
import {
  registerMatterNodes,
} from "../../services/ESPRMNGMatterHelpers/MatterNodeRegistry";
import { transformGroupNodes } from "../../services/ESPRMNGMatterHelpers/TransformMatterNodeDetails";

const logger = new Logger("GetNodesWithDetails");

declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
    /**
     * Loads nodes for this fabric with Matter-aware recovery when cloud config is missing.
     * Pure Matter nodes return {@link ESPRMNGMatterNode}; RMNG nodes return {@link ESPRMNGNode}.
     */
    getNodesWithDetails(): Promise<(ESPRMNGNode | ESPRMNGMatterNode)[]>;
  }
}

ESPRMNGFabric.prototype.getNodesWithDetails = async function (): Promise<
  (ESPRMNGNode | ESPRMNGMatterNode)[]
> {
  logger.debug("getNodesWithDetails called", { groupId: this.groupId });
  const nodes = await transformGroupNodes(this, { fromCloud: true });
  registerMatterNodes(nodes);
  logger.debug("getNodesWithDetails completed", {
    groupId: this.groupId,
    count: nodes.length,
  });
  return nodes;
};
