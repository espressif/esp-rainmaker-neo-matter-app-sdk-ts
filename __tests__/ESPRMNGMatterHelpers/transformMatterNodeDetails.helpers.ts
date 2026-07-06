/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export type MatterMappedDeviceLike = {
  id: string;
  type: string;
  params?: { type: string; id: string; clusterId?: number; value?: unknown }[];
};

export type MatterMappedServiceParamLike = {
  type: string;
  id: string;
  clusterId?: number;
  serviceName?: string;
  value?: unknown;
};

export function asMatterDevice(device: unknown): MatterMappedDeviceLike {
  return device as MatterMappedDeviceLike;
}

export function asMatterServiceParams(
  params: unknown
): MatterMappedServiceParamLike[] {
  return (params ?? []) as MatterMappedServiceParamLike[];
}
