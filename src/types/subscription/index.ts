/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/** Raw Matter attribute update from the platform subscription adapter. */
export interface MatterDeviceUpdate {
  endpointId: number;
  clusterId: number;
  attributeId: number;
  value: unknown;
  timestamp?: number;
  metadata?: Record<string, unknown>;
}

/** Resolver for fabric ID from node ID (late binding by the app adaptor). */
export type FabricIdResolver = (nodeId: string) => Promise<string>;

/**
 * Platform adapter for Matter attribute subscriptions. Shape-compatible with
 * the classic RainMaker Matter SDK's subscription adapter so an app can pass
 * the same object to either stack.
 */
export interface ESPRMNeoMatterSubscriptionAdapterInterface {
  subscribeToDevice(
    nodeId: string,
    fabricId: string,
    callback: (update: MatterDeviceUpdate) => void
  ): Promise<void>;
  unsubscribeFromDevice(nodeId: string, fabricId: string): Promise<void>;
  /** Not consulted by the SDK; kept for shape-compatibility with the classic adapter. */
  isDeviceReachable?(nodeId: string, fabricId: string): Promise<boolean>;
  initialize(): Promise<void>;
  dispose(): Promise<void>;
}

/** Matter SDK event types emitted through discovery flows. */
export const ESPRMNeoMatterEventType = {
  matterLocalDiscovery: "com.espressif.event.matterLocalDiscovery",
  matterLocalDiscoveryLost: "com.espressif.event.matterLocalDiscoveryLost",
} as const;

export type ESPRMNeoMatterEventType =
  (typeof ESPRMNeoMatterEventType)[keyof typeof ESPRMNeoMatterEventType];

/** matter_local transport metadata (mDNS discovery result). */
export interface ESPRMNeoMatterLocalTransportMetadata {
  host?: string;
  port?: number;
  fabricId?: string;
  compressedFabricId?: string;
  matterNodeId?: string;
}
