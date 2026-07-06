/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGStorageAdapterInterface } from "@espressif/rmng-base-sdk";
import type { ESPRMNGMatterStoredNodeRecord } from "../types/node/stored";

const MATTER_NODES_STORAGE_KEY = "espressif.matter.stored_nodes";

/**
 * Persists commissioned Matter node records via the injected storage adaptor.
 *
 * @example
 * ```typescript
 * const storage = new ESPRMNGMatterNodeStorage(customStorageAdapter);
 * await storage.saveNode({ matterNodeId: "abc123", rmngNodeId: "node-1" });
 * const nodes = await storage.loadNodes();
 * await storage.removeNode("abc123");
 * ```
 */
class ESPRMNGMatterNodeStorage {
  private readonly storage: ESPRMNGStorageAdapterInterface;

  /**
   * @param storage - Platform storage adaptor from SDK config
   */
  constructor(storage: ESPRMNGStorageAdapterInterface) {
    this.storage = storage;
  }

  /**
   * Saves or updates a commissioned Matter node record.
   * @param record - Node snapshot to persist
   */
  async saveNode(record: ESPRMNGMatterStoredNodeRecord): Promise<void> {
    const nodes = await this.loadNodes();
    const index = nodes.findIndex(
      (node) => node.matterNodeId === record.matterNodeId
    );
    if (index >= 0) {
      nodes[index] = record;
    } else {
      nodes.push(record);
    }
    await this.storage.setItem(
      MATTER_NODES_STORAGE_KEY,
      JSON.stringify(nodes)
    );
  }

  /**
   * Loads all persisted Matter node records.
   * @returns Array of stored node records
   */
  async loadNodes(): Promise<ESPRMNGMatterStoredNodeRecord[]> {
    const raw = await this.storage.getItem(MATTER_NODES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw) as ESPRMNGMatterStoredNodeRecord[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /**
   * Removes a node record by Matter node ID.
   * @param matterNodeId - Matter operational node ID
   */
  async removeNode(matterNodeId: string): Promise<void> {
    const nodes = await this.loadNodes();
    const filtered = nodes.filter((node) => node.matterNodeId !== matterNodeId);
    await this.storage.setItem(
      MATTER_NODES_STORAGE_KEY,
      JSON.stringify(filtered)
    );
  }
}

export { ESPRMNGMatterNodeStorage, MATTER_NODES_STORAGE_KEY };
