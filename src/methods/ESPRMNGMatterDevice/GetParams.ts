/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGMatterDevice } from "../../ESPRMNGMatterDevice";
import { ESPRMNGMatterDeviceParam } from "../../ESPRMNGMatterDeviceParam";

declare module "../../ESPRMNGMatterDevice" {
  interface ESPRMNGMatterDevice {
    getParams(): Promise<ESPRMNGMatterDeviceParam[]>;
  }
}

ESPRMNGMatterDevice.prototype.getParams = async function (): Promise<
  ESPRMNGMatterDeviceParam[]
> {
  return this.params ?? [];
};
