/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGMatterNode } from "../../ESPRMNGMatterNode";
import { Logger } from "@espressif/rmng-base-sdk";
import type { ESPRMNGMatterClusterId } from "../../types/ESPRMNGMatterNode";
import { MatterClusterType } from "../../utils/constants";

const logger = new Logger("HasCluster");

declare module "../../ESPRMNGMatterNode" {
  interface ESPRMNGMatterNode {
    /**
     * Checks if a specific cluster is available on an endpoint.
     *
     * @param endpointId - The endpoint ID to check.
     * @param clusterId - The cluster ID to look for.
     * @param clusterType - Whether to check server or client clusters.
     * @returns True if the cluster is available.
     */
    hasCluster(
      endpointId: number,
      clusterId: ESPRMNGMatterClusterId | number,
      clusterType?: "server" | "client"
    ): boolean;
  }
}

ESPRMNGMatterNode.prototype.hasCluster = function (
  endpointId: number,
  clusterId: ESPRMNGMatterClusterId | number,
  clusterType: "server" | "client" = MatterClusterType.SERVER
): boolean {
  logger.debug("hasCluster called", { endpointId, clusterId, clusterType });
  const clusters =
    clusterType === MatterClusterType.SERVER
      ? this.getServerClusters(endpointId)
      : this.getClientClusters(endpointId);
  const result = clusters.includes(clusterId);
  logger.debug("hasCluster completed", result ? "found" : "not found");
  return result;
};
