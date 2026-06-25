/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGMatterDeviceParam } from "../../ESPRMNGMatterDeviceParam";
import { getMatterDeviceParamValue } from "../../utils/helpers/matterDeviceParamControl";

declare module "../../ESPRMNGMatterDeviceParam" {
  interface ESPRMNGMatterDeviceParam {
    getValue(): Promise<ESPRMNGMatterDeviceParam>;
  }
}

ESPRMNGMatterDeviceParam.prototype.getValue = function (): Promise<
  ESPRMNGMatterDeviceParam
> {
  return getMatterDeviceParamValue(this);
};
