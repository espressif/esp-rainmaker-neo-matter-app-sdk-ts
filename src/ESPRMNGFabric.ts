/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGGroup } from "@espressif/rmng-base-sdk";
import type { ESPRMNGMatterCapabilityResponse } from "./types/io/output";
import type { ESPRMNGFabricInterface } from "./types/fabric";

/**
 * Represents a Matter-capable fabric backed by an RMNG group.
 *
 * This is a subclass of ESPRMNGGroup that adds optional
 * Matter fabric details (fabric_id, root_ca, ipk, CATs, etc.).
 *
 * All group behavior remains the same; the only addition is the
 * fabricDetails property for Matter-specific metadata.
 */
export class ESPRMNGFabric extends ESPRMNGGroup implements ESPRMNGFabricInterface {
  /**
   * Optional Matter fabric capability details for this fabric.
   */
  public readonly fabricDetails?: ESPRMNGMatterCapabilityResponse;

  constructor(
    groupData: ConstructorParameters<typeof ESPRMNGGroup>[0],
    fabricDetails?: ESPRMNGMatterCapabilityResponse
  ) {
    super(groupData);
    this.fabricDetails = fabricDetails;
  }
}
