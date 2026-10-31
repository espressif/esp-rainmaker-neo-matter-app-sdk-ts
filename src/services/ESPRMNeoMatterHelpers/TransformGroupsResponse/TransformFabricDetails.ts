/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNeoMatterCapabilityResponse } from "../../../types/io/output";

export interface ESPRMNeoNormalizedFabricDetails {
  fabricId?: string;
  rootCa?: string;
  ipk?: string;
  groupCatIdAdmin?: string;
  groupCatIdOperate?: string;
}

/**
 * Normalizes inline RMNeo `matter` capability details to a stable SDK shape.
 */
export function toFabricDetails(
  matter?: ESPRMNeoMatterCapabilityResponse
): ESPRMNeoNormalizedFabricDetails | undefined {
  if (!matter) {
    return undefined;
  }

  return {
    fabricId: matter.fabric_id,
    rootCa: matter.root_ca,
    ipk: matter.ipk,
    groupCatIdAdmin: matter.group_cat_id_admin,
    groupCatIdOperate: matter.group_cat_id_operate,
  };
}
