/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ESPRMNGMatterControlAdapterInterface,
  ESPRMNGMatterAttributeReadResult,
  ESPRMNGMatterControlResult,
} from "../../services/ESPRMNGMatterTransport/ESPRMNGMatterControlAdapterInterface";

export async function readMatterAttribute(
  adapter: ESPRMNGMatterControlAdapterInterface,
  matterNodeId: string,
  endpoint: number,
  clusterId: number,
  attributeId: number
): Promise<ESPRMNGMatterAttributeReadResult> {
  return adapter.read(matterNodeId, endpoint, clusterId, attributeId);
}

export async function writeMatterAttribute(
  adapter: ESPRMNGMatterControlAdapterInterface,
  matterNodeId: string,
  endpoint: number,
  clusterId: number,
  attributeId: number,
  value: unknown
): Promise<ESPRMNGMatterControlResult> {
  return adapter.write(matterNodeId, endpoint, clusterId, attributeId, value);
}

export async function invokeMatterCommand(
  adapter: ESPRMNGMatterControlAdapterInterface,
  matterNodeId: string,
  endpoint: number,
  clusterId: number,
  commandId: number,
  payload?: Record<string, unknown>
): Promise<ESPRMNGMatterControlResult> {
  return adapter.invoke(matterNodeId, endpoint, clusterId, commandId, payload);
}
