/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGDevice, ESPRMNGNode } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterDeviceParam } from "./ESPRMNGMatterDeviceParam";
import { parseHexId } from "./services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/MatterParamCommon";

/**
 * Matter endpoint device — extends {@link ESPRMNGDevice} for endpoint-mapped devices (e.g. `0x1`).
 */
export class ESPRMNGMatterDevice extends ESPRMNGDevice {
  /** Parsed endpoint id from device `type` / `id` (hex, e.g. `0x1` → 1). */
  endpointId?: number;

  declare params: ESPRMNGMatterDeviceParam[];
  declare primaryParam?: ESPRMNGMatterDeviceParam;

  constructor(
    data: {
      id: string;
      displayName: string;
      type: string;
      attributes?: ESPRMNGDevice["attributes"];
    },
    nodeRef: WeakRef<ESPRMNGNode>
  ) {
    super({ ...data, params: [] }, nodeRef);
    this.endpointId = parseHexId(this.type) ?? parseHexId(this.id);
  }
}
