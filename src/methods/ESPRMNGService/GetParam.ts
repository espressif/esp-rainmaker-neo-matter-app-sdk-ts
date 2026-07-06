/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */
// @ts-nocheck — Matter SDK replaces base sync getParam(id) with async getParam(type).

import { ESPRMNGService, ESPRMNGServiceParam } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterNode } from "../../ESPRMNGMatterNode";
import type { MatterDeviceParamFields } from "../../services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/MatterParamCommon";
import { readDecodedMatterAttribute } from "../../utils/helpers/matterDeviceParamControl";

declare module "@espressif/rmng-base-sdk" {
  interface ESPRMNGService {
    getParam(type: string): Promise<ESPRMNGServiceParam | undefined>;
  }
}

ESPRMNGService.prototype.getParam = async function (
  type: string
): Promise<ESPRMNGServiceParam | undefined> {
  const param = this.params?.find((entry) => entry.type === type) as
    | (ESPRMNGServiceParam & MatterDeviceParamFields)
    | undefined;
  if (!param) {
    return undefined;
  }

  const node = this._nodeRef.deref();
  if (!node) {
    throw new Error("Node reference is no longer valid. Refresh the device list.");
  }

  const matterNodeId = (node as ESPRMNGMatterNode).matterNodeId;
  const { clusterId, endpointId } = param;
  if (!matterNodeId || endpointId === undefined || clusterId === undefined) {
    return param;
  }

  param.value = await readDecodedMatterAttribute(matterNodeId, param);

  return param;
};
