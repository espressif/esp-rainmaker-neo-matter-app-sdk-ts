/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPAPIResponse } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterDeviceParam } from "../../ESPRMNGMatterDeviceParam";
import { setMatterDeviceParamValue } from "../../utils/helpers/matterDeviceParamControl";

declare module "../../ESPRMNGMatterDeviceParam" {
  interface ESPRMNGMatterDeviceParam {
    setValue(value: unknown): Promise<ESPAPIResponse>;
  }
}

ESPRMNGMatterDeviceParam.prototype.setValue = function (
  value: unknown
): Promise<ESPAPIResponse> {
  return setMatterDeviceParamValue(this, value);
};
