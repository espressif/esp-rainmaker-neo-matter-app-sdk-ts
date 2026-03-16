/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGMatterNode } from "../../ESPRMNGMatterNode";
import { Logger } from "@espressif/rmng-base-sdk";
import { MatterClusterType } from "../../utils/constants";
import { getClustersForEndpoint } from "../../utils/helpers/matterNode";

const logger = new Logger("GetServerClusters");

declare module "../../ESPRMNGMatterNode" {
  interface ESPRMNGMatterNode {
    /**
     * Gets the server clusters available on a specific endpoint.
     *
     * @param endpointId - The endpoint ID to query.
     * @returns Array of server cluster IDs.
     */
    getServerClusters(endpointId: number): number[];
  }
}

ESPRMNGMatterNode.prototype.getServerClusters = function (
  endpointId: number
): number[] {
  logger.debug("getServerClusters called", { endpointId });
  const clusters = getClustersForEndpoint(
    this.endpoints,
    endpointId,
    MatterClusterType.SERVER
  );
  logger.debug("getServerClusters completed", `${clusters.length} clusters`);
  return clusters;
};
