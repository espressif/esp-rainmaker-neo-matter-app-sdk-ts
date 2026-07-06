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

/** @deprecated Use `ESPRMNGMatterAdapter` from MatterSubscriptionChannel. */
export type { ESPRMNGMatterSubscriptionAdapter } from "../../services/ESPRMNGMatterSubscriptionChannel/MatterSubscriptionChannel";

/** Matter SDK event types emitted through `ESPRMNGUser.subscribe`. */
export const ESPRMNGMatterEventType = {
  matterLocalDiscovery: "com.espressif.event.matterLocalDiscovery",
  matterLocalDiscoveryLost: "com.espressif.event.matterLocalDiscoveryLost",
} as const;

export type ESPRMNGMatterEventType =
  (typeof ESPRMNGMatterEventType)[keyof typeof ESPRMNGMatterEventType];

export interface ESPRMNGMatterLocalTransportMetadata {
  host?: string;
  port?: number;
  fabricId?: string;
  compressedFabricId?: string;
  matterNodeId?: string;
}

export interface ESPRMNGMatterLocalDiscoveryEventData {
  nodeId?: string;
  matterNodeId?: string;
  fabricId?: string;
  compressedFabricId?: string;
  host?: string;
  port?: number;
  transportDetails: {
    type: string;
    metadata: ESPRMNGMatterLocalTransportMetadata;
  };
  raw: Record<string, unknown>;
}
