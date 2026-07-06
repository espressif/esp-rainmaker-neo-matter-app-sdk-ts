/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../ESPRMNGFabric";
import type { ESPRMNGMatterCapabilityResponse } from "../../types/io/output";
import { resolveFabricMatterDetails } from "../../utils/helpers/fabric";

const logger = new Logger("GetFabricDetails");

declare module "../../ESPRMNGFabric" {
  interface ESPRMNGFabric {
    /**
     * Resolves Matter fabric capability details (root CA, fabric id, IPK, CATs).
     * Uses inline fabric details when present, else local storage, else GET /v1/groups.
     */
    getFabricDetails(): Promise<ESPRMNGMatterCapabilityResponse>;
  }
}

ESPRMNGFabric.prototype.getFabricDetails =
  async function (): Promise<ESPRMNGMatterCapabilityResponse> {
    const groupId = this.groupId;
    logger.debug("getFabricDetails called", { groupId });
    const details = await resolveFabricMatterDetails(this);
    logger.debug("getFabricDetails completed", { groupId });
    return details;
  };
