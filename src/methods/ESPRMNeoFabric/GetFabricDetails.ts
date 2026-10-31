/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Logger } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../ESPRMNeoFabric";
import type { ESPRMNeoMatterCapabilityResponse } from "../../types/io/output";
import { resolveFabricMatterDetails } from "../../utils/helpers/fabric";

const logger = new Logger("GetFabricDetails");

declare module "../../ESPRMNeoFabric" {
  interface ESPRMNeoFabric {
    /**
     * Resolves Matter fabric capability details (root CA, fabric id, IPK, CATs).
     * Uses inline fabric details when present, else local storage, else GET /v1/groups.
     */
    getFabricDetails(): Promise<ESPRMNeoMatterCapabilityResponse>;
  }
}

ESPRMNeoFabric.prototype.getFabricDetails =
  async function (): Promise<ESPRMNeoMatterCapabilityResponse> {
    const groupId = this.groupId;
    logger.debug("getFabricDetails called", { groupId });
    const details = await resolveFabricMatterDetails(this);
    logger.debug("getFabricDetails completed", { groupId });
    return details;
  };
