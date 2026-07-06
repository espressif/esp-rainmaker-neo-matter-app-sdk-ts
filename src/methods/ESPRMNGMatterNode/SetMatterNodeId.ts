/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGMatterNode } from "../../ESPRMNGMatterNode";
import { Logger } from "@espressif/rmng-base-sdk";

const logger = new Logger("SetMatterNodeId");

declare module "../../ESPRMNGMatterNode" {
  interface ESPRMNGMatterNode {
    /**
     * Sets the Matter Node ID (e.g. from fabric node list / commissioning).
     *
     * @param matterNodeId - The Matter Node ID (hex string).
     */
    setMatterNodeId(matterNodeId: string): void;
  }
}

ESPRMNGMatterNode.prototype.setMatterNodeId = function (
  matterNodeId: string
): void {
  logger.debug("setMatterNodeId called", { matterNodeId });
  this.matterNodeId = matterNodeId;
  logger.debug("setMatterNodeId completed");
};
