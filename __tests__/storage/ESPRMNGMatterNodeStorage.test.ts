/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGStorageAdapterInterface } from "@espressif/rmng-base-sdk";
import {
  ESPRMNGMatterNodeStorage,
  MATTER_NODES_STORAGE_KEY,
} from "../../src/storage/ESPRMNGMatterNodeStorage";

function createMockStorage(): ESPRMNGStorageAdapterInterface & {
  store: Map<string, string>;
} {
  const store = new Map<string, string>();
  return {
    store,
    setItem: jest.fn(async (name: string, value: string) => {
      store.set(name, value);
    }),
    getItem: jest.fn(async (name: string) => store.get(name) ?? null),
    removeItem: jest.fn(async (name: string) => {
      store.delete(name);
    }),
    clear: jest.fn(async () => {
      store.clear();
    }),
  };
}

describe("[Unit Test]: ESPRMNGMatterNodeStorage", () => {
  test("saveNode, loadNodes, and removeNode round-trip records", async () => {
    const adapter = createMockStorage();
    const storage = new ESPRMNGMatterNodeStorage(adapter);

    await storage.saveNode({
      matterNodeId: "matter-1",
      rmngNodeId: "node-1",
      deviceName: "Light",
    });
    await storage.saveNode({
      matterNodeId: "matter-2",
      rmngNodeId: "node-2",
    });

    let nodes = await storage.loadNodes();
    expect(nodes).toHaveLength(2);
    expect(nodes[0]).toEqual(
      expect.objectContaining({ matterNodeId: "matter-1", deviceName: "Light" })
    );

    await storage.saveNode({
      matterNodeId: "matter-1",
      rmngNodeId: "node-1",
      deviceName: "Updated Light",
    });

    nodes = await storage.loadNodes();
    expect(nodes).toHaveLength(2);
    expect(nodes.find((n) => n.matterNodeId === "matter-1")?.deviceName).toBe(
      "Updated Light"
    );

    await storage.removeNode("matter-1");
    nodes = await storage.loadNodes();
    expect(nodes).toEqual([
      expect.objectContaining({ matterNodeId: "matter-2" }),
    ]);
    expect(adapter.store.get(MATTER_NODES_STORAGE_KEY)).toBe(
      JSON.stringify([{ matterNodeId: "matter-2", rmngNodeId: "node-2" }])
    );
  });

  test("loadNodes returns empty array for missing or invalid payload", async () => {
    const adapter = createMockStorage();
    const storage = new ESPRMNGMatterNodeStorage(adapter);

    expect(await storage.loadNodes()).toEqual([]);

    await adapter.setItem(MATTER_NODES_STORAGE_KEY, "{not-json");
    expect(await storage.loadNodes()).toEqual([]);

    await adapter.setItem(MATTER_NODES_STORAGE_KEY, JSON.stringify({ bad: true }));
    expect(await storage.loadNodes()).toEqual([]);
  });
});
