/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Native Matter control bridge contract — identical shape to the classic
 * RainMaker Matter SDK's `ESPMatterControlAdapterInterface`, so an app can
 * pass the same adapter object to either stack.
 */

export interface ESPMatterInitConfig {
  fabricId: string;
  groupId: string;
  rootCa?: string;
  ipk?: string;
  groupCatIdOperate?: string;
}

export interface ESPMatterControlResult {
  success: boolean;
  error?: string;
  data?: Record<string, unknown>;
}

export interface ESPMatterAttributeReadResult extends ESPMatterControlResult {
  value?: unknown;
}

export interface ESPMatterSubscribeAttribute {
  endpoint: number;
  clusterId: number;
  attributeId: number;
}

export interface ESPMatterAttributeReport {
  endpoint: number;
  clusterId: number;
  attributeId: number;
  value: unknown;
}

export interface ESPMatterSubscribeResult extends ESPMatterControlResult {
  unsubscribe?: () => void;
}

/** Native Matter control bridge — one controller per fabric. */
export interface ESPRMNeoMatterControlAdapterInterface {
  init?(config: ESPMatterInitConfig): Promise<ESPMatterControlResult>;
  shutdown?(): Promise<ESPMatterControlResult>;

  read(
    matterNodeId: string,
    endpoint: number,
    clusterId: number,
    attributeId: number
  ): Promise<ESPMatterAttributeReadResult>;

  write(
    matterNodeId: string,
    endpoint: number,
    clusterId: number,
    attributeId: number,
    value: unknown
  ): Promise<ESPMatterControlResult>;

  invoke(
    matterNodeId: string,
    endpoint: number,
    clusterId: number,
    commandId: number,
    payload?: Record<string, unknown>
  ): Promise<ESPMatterControlResult>;

  /**
   * Attribute subscriptions on the control bridge. The SDK subscribes through
   * `ESPRMNeoMatterSubscriptionAdapterInterface` instead and never calls this;
   * it stays in the contract for shape-compatibility with the classic SDK.
   */
  subscribe?(
    matterNodeId: string,
    attributes: ESPMatterSubscribeAttribute[],
    callback: (report: ESPMatterAttributeReport) => void
  ): Promise<ESPMatterSubscribeResult>;
}
