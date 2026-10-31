/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoGroup } from "@espressif/rainmaker-neo-base-sdk";
import type { ESPRMNeoMatterCapabilityResponse } from "./types/io/output";
import type { ESPRMNeoFabricInterface } from "./types/fabric";
import { GroupAccessTypes } from "./utils/constants";

/**
 * Represents a Matter-capable fabric backed by an RMNeo group.
 *
 * This is a subclass of ESPRMNeoGroup that adds optional
 * Matter fabric details (fabric_id, root_ca, ipk, CATs, etc.).
 *
 * All group behavior remains the same; the only addition is the
 * fabricDetails property for Matter-specific metadata.
 */
export class ESPRMNeoFabric
  extends ESPRMNeoGroup
  implements ESPRMNeoFabricInterface
{
  /**
   * Optional Matter fabric capability details for this fabric.
   */
  public readonly fabricDetails?: ESPRMNeoMatterCapabilityResponse;

  constructor(
    groupData: ConstructorParameters<typeof ESPRMNeoGroup>[0],
    fabricDetails?: ESPRMNeoMatterCapabilityResponse
  ) {
    super(groupData);
    this.fabricDetails = fabricDetails;
  }

  /**
   * Whether the current user holds primary access on this fabric.
   *
   * Shared (secondary/subgroup) members receive an operate-CAT NOC from the
   * cloud and cannot administer the fabric; use this to gate primary-only
   * flows such as device commissioning.
   *
   * A missing `accessType` is treated as primary: fabrics constructed locally
   * (createNewFabric, lightweight fallbacks) omit the field, and those paths
   * only exist for groups the user owns.
   *
   * @returns `true` when the user is the fabric's primary (or access is unknown).
   */
  public get isPrimaryUser(): boolean {
    return this.accessType === undefined
      ? true
      : this.accessType === GroupAccessTypes.PRIMARY;
  }
}
