/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNeoMatterNode } from "../../ESPRMNeoMatterNode";

/** The live param instance for `(deviceId, paramId)` on a node, when it exists. */
export function findLiveParam(
  node: Pick<ESPRMNeoMatterNode, "devices">,
  deviceId: string,
  paramId: string
): { value?: unknown } | undefined {
  const device = node.devices?.find((entry) => entry.name === deviceId);
  return device?.params?.find((entry) => entry.id === paramId);
}

/**
 * Writes a decoded value onto the live param instance so UI reading the node
 * model sees it at once. A missing device or param is left alone: the caller
 * already has the value in its own payload.
 */
export function setLiveParamValue(
  node: Pick<ESPRMNeoMatterNode, "devices">,
  deviceId: string,
  paramId: string,
  value: unknown
): void {
  const param = findLiveParam(node, deviceId, paramId);
  if (param) {
    param.value = value;
  }
}
