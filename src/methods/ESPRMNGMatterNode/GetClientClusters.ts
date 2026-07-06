/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGMatterNode } from "../../ESPRMNGMatterNode";
import { Logger } from "@espressif/rmng-base-sdk";
import { MatterClusterType } from "../../utils/constants";
import { getClustersForEndpoint } from "../../utils/helpers/matterNode";

const logger = new Logger("GetClientClusters");

declare module "../../ESPRMNGMatterNode" {
  interface ESPRMNGMatterNode {
    /**
     * Gets the client clusters available on a specific endpoint.
     *
     * @param endpointId - The endpoint ID to query.
     * @returns Array of client cluster IDs.
     */
    getClientClusters(endpointId: number): number[];
  }
}

ESPRMNGMatterNode.prototype.getClientClusters = function (
  endpointId: number
): number[] {
  logger.debug("getClientClusters called", { endpointId });
  const clusters = getClustersForEndpoint(
    this.endpoints,
    endpointId,
    MatterClusterType.CLIENT
  );
  logger.debug("getClientClusters completed", `${clusters.length} clusters`);
  return clusters;
};
