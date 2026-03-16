/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGMatterNode } from "../../ESPRMNGMatterNode";
import { Logger } from "@espressif/rmng-base-sdk";
import type {
  ESPRMNGMatterClusterId,
  ESPRMNGMatterEndpointInterface,
} from "../../types/ESPRMNGMatterNode";
import { MatterClusterType } from "../../utils/constants";
import { findEndpointWithCluster } from "../../utils/helpers/matterNode";

const logger = new Logger("GetEndpointWithCluster");

declare module "../../ESPRMNGMatterNode" {
  interface ESPRMNGMatterNode {
    /**
     * Gets the first endpoint that supports the given cluster.
     *
     * @param clusterId - The cluster ID to find.
     * @param clusterType - Whether to look in server or client clusters.
     * @returns The endpoint or undefined if none support the cluster.
     */
    getEndpointWithCluster(
      clusterId: ESPRMNGMatterClusterId | number,
      clusterType?: "server" | "client"
    ): ESPRMNGMatterEndpointInterface | undefined;
  }
}

ESPRMNGMatterNode.prototype.getEndpointWithCluster = function (
  clusterId: ESPRMNGMatterClusterId | number,
  clusterType: "server" | "client" = MatterClusterType.SERVER
): ESPRMNGMatterEndpointInterface | undefined {
  logger.debug("getEndpointWithCluster called", { clusterId, clusterType });
  const endpoint = findEndpointWithCluster(
    this.endpoints,
    clusterId,
    clusterType
  );
  logger.debug(
    "getEndpointWithCluster completed",
    endpoint ? `endpointId ${endpoint.endpointId}` : "no match"
  );
  return endpoint;
};
