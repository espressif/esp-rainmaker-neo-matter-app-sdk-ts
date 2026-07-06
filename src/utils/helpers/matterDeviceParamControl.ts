/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPAPIResponse } from "@espressif/rmng-base-sdk";
import type { ESPRMNGMatterDeviceParam } from "../../ESPRMNGMatterDeviceParam";
import { ESPRMNGMatterBase } from "../../ESPRMNGMatterBase";
import type { ESPRMNGMatterNode } from "../../ESPRMNGMatterNode";
import type { MatterDeviceParamFields } from "../../services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/MatterParamCommon";
import {
  invokeMatterCommand,
  readMatterAttribute,
  writeMatterAttribute,
} from "./matterControlAdapterOps";

function requireMatterNode(
  param: ESPRMNGMatterDeviceParam
): ESPRMNGMatterNode {
  const node = param._nodeRef.deref() as ESPRMNGMatterNode | undefined;
  if (!node?.matterNodeId) {
    throw new Error("Matter node ID is required for local Matter control.");
  }
  return node;
}

function requireControlAdapter() {
  const adapter = ESPRMNGMatterBase.ESPRMNGMatterControlAdapter;
  if (!adapter) {
    throw new Error(
      "Matter control adapter not configured. Pass matterControlAdapter in ESPRMNGMatterBase.configure()."
    );
  }
  return adapter;
}

export async function setMatterDeviceParamValue(
  param: ESPRMNGMatterDeviceParam,
  value: unknown
): Promise<ESPAPIResponse> {
  const node = requireMatterNode(param);
  const adapter = requireControlAdapter();
  const writeValue =
    param.resolver?.encodeValue(value as string, param.rawModes) ?? value;

  const invokePayload =
    writeValue !== null &&
    typeof writeValue === "object" &&
    !Array.isArray(writeValue)
      ? (writeValue as Record<string, unknown>)
      : undefined;

  const shouldInvoke =
    param.writeAsCommand || param.matterCommandId !== undefined;

  if (shouldInvoke) {
    const commandId =
      param.matterCommandId ??
      (typeof writeValue === "number" ? writeValue : undefined);
    if (commandId === undefined) {
      throw new Error(
        "Matter command invoke requires matterCommandId or a numeric command id from encodeValue."
      );
    }
    const result = await invokeMatterCommand(
      adapter,
      node.matterNodeId!,
      param.endpointId!,
      param.clusterId!,
      commandId,
      invokePayload
    );
    if (!result.success) {
      throw new Error(result.error ?? "Matter command invoke failed");
    }
  } else if (param.matterAttributeId !== undefined) {
    const result = await writeMatterAttribute(
      adapter,
      node.matterNodeId!,
      param.endpointId!,
      param.clusterId!,
      param.matterAttributeId,
      writeValue
    );
    if (!result.success) {
      throw new Error(result.error ?? "Matter attribute write failed");
    }
  } else {
    throw new Error(
      "Cannot set value: param is missing matterAttributeId, matterCommandId, or writeAsCommand metadata."
    );
  }

  param.value = value;
  return {
    message: "Matter cluster param set via Matter control adapter",
  };
}

/**
 * Single shared read path for Matter cluster params: reads the attribute named
 * by `param.matterAttributeId` (default 0) and applies the resolver decode when
 * present. Both ESPRMNGMatterDeviceParam.getValue and ESPRMNGService.getParam
 * route through here so they read the same attribute and decode identically.
 */
export async function readDecodedMatterAttribute(
  matterNodeId: string,
  param: MatterDeviceParamFields
): Promise<unknown> {
  const adapter = requireControlAdapter();

  const result = await readMatterAttribute(
    adapter,
    matterNodeId,
    param.endpointId!,
    param.clusterId!,
    param.matterAttributeId ?? 0
  );
  if (!result.success) {
    throw new Error(result.error ?? "Matter attribute read failed");
  }

  return param.resolver
    ? param.resolver.decodeValue(result.value, param.rawModes)
    : result.value;
}

export async function getMatterDeviceParamValue(
  param: ESPRMNGMatterDeviceParam
): Promise<ESPRMNGMatterDeviceParam> {
  const node = requireMatterNode(param);
  param.value = await readDecodedMatterAttribute(node.matterNodeId!, param);
  return param;
}
