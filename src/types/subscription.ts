/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/** Raw Matter attribute update from platform adapter. */
export interface MatterDeviceUpdate {
  endpointId: number;
  clusterId: number;
  attributeId: number;
  value: unknown;
  timestamp?: number;
  metadata?: Record<string, unknown>;
}

/** Resolver for fabric ID from node ID. */
export type FabricIdResolver = (nodeId: string) => Promise<string>;

/** Matter subscription adapter – platform implements this for local Matter attribute subscriptions. */
export interface ESPRMNGMatterSubscriptionAdapter {
  subscribeToDevice(
    nodeId: string,
    fabricId: string,
    callback: (update: MatterDeviceUpdate) => void
  ): Promise<void>;
  unsubscribeFromDevice(nodeId: string, fabricId: string): Promise<void>;
  isDeviceReachable(nodeId: string, fabricId: string): Promise<boolean>;
  initialize(): Promise<void>;
  dispose(): Promise<void>;
}
