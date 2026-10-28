/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNeoGroup } from "@espressif/rainmaker-neo-base-sdk";
import type { ESPRMNeoMatterCapabilityResponse } from "../io/output";

/** Matter fabric security and configuration details (camelCase SDK shape). */
interface ESPRMNeoFabricDetails {
  rootCa: string;
  groupCatIdAdmin: string;
  groupCatIdOperate: string;
  matterUserId?: string;
  userCatId?: string;
  ipk: string;
  fabricId?: string;
}

/** Matter-capable RMNeo group / fabric. */
interface ESPRMNeoFabricInterface extends ESPRMNeoGroup {
  fabricDetails?: ESPRMNeoMatterCapabilityResponse;
}

/** Cloud node-association request returned after device NOC issuance. */
interface ESPRMNeoMatterCommissioningRequestInterface {
  requestId: string;
  groupId: string;
  status: string;
  description: string;
  certificates?: unknown[];
}

export {
  ESPRMNeoFabricInterface,
  ESPRMNeoFabricDetails,
  ESPRMNeoMatterCommissioningRequestInterface,
};
