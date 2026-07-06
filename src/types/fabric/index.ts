/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGGroup } from "@espressif/rmng-base-sdk";
import type { ESPRMNGMatterCapabilityResponse } from "../io/output";

/** Matter fabric security and configuration details (camelCase SDK shape). */
interface ESPRMNGFabricDetails {
  rootCa: string;
  groupCatIdAdmin: string;
  groupCatIdOperate: string;
  matterUserId?: string;
  userCatId?: string;
  ipk: string;
  fabricId?: string;
}

/** Matter-capable RMNG group / fabric. */
interface ESPRMNGFabricInterface extends ESPRMNGGroup {
  fabricDetails?: ESPRMNGMatterCapabilityResponse;
}

/** Cloud node-association request returned after device NOC issuance. */
interface ESPRMNGMatterCommissioningRequestInterface {
  requestId: string;
  groupId: string;
  status: string;
  description: string;
  certificates?: unknown[];
}

export {
  ESPRMNGFabricInterface,
  ESPRMNGFabricDetails,
  ESPRMNGMatterCommissioningRequestInterface,
};
