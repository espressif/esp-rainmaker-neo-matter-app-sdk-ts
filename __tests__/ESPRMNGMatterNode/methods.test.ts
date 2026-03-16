/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

jest.mock("@espressif/rmng-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rmng-base-sdk");
  return {
    ...actual,
    ESPRMNGNode: class MockNode {
      config: unknown;
      groupId: string;
      subgroupId?: string;
      constructor(config: unknown, groupId: string, subgroupId?: string) {
        this.config = config;
        this.groupId = groupId;
        this.subgroupId = subgroupId;
      }
    },
  };
});

import { ESPRMNGMatterNode } from "../../src/ESPRMNGMatterNode";
import type { ESPRMNGMatterEndpointInterface } from "../../src/types/ESPRMNGMatterNode";
import "../../src/methods/ESPRMNGMatterNode";

function createTestNode(endpoints: ESPRMNGMatterEndpointInterface[]): ESPRMNGMatterNode {
  return new ESPRMNGMatterNode({} as any, "test-group", undefined, undefined, {
    cdfPayload: {} as any,
    endpoints,
  });
}

describe("[Unit Test]: ESPRMNGMatterNode - getServerClusters()", () => {
  test("returns server clusters for matching endpoint", () => {
    const node = createTestNode([
      { endpointId: 1, serverClusters: [6, 8, 768], clientClusters: [3] },
    ]);
    expect(node.getServerClusters(1)).toEqual([6, 8, 768]);
  });

  test("returns empty array for non-existent endpoint", () => {
    const node = createTestNode([
      { endpointId: 1, serverClusters: [6, 8] },
    ]);
    expect(node.getServerClusters(99)).toEqual([]);
  });

  test("returns empty array when endpoint has no serverClusters", () => {
    const node = createTestNode([
      { endpointId: 1, clientClusters: [3] },
    ]);
    expect(node.getServerClusters(1)).toEqual([]);
  });
});

describe("[Unit Test]: ESPRMNGMatterNode - getClientClusters()", () => {
  test("returns client clusters for matching endpoint", () => {
    const node = createTestNode([
      { endpointId: 1, serverClusters: [6], clientClusters: [3, 4, 5] },
    ]);
    expect(node.getClientClusters(1)).toEqual([3, 4, 5]);
  });

  test("returns empty array for non-existent endpoint", () => {
    const node = createTestNode([
      { endpointId: 1, clientClusters: [3, 4] },
    ]);
    expect(node.getClientClusters(99)).toEqual([]);
  });
});

describe("[Unit Test]: ESPRMNGMatterNode - hasCluster()", () => {
  test("returns true when server cluster exists (default clusterType)", () => {
    const node = createTestNode([
      { endpointId: 1, serverClusters: [6, 8], clientClusters: [3] },
    ]);
    expect(node.hasCluster(1, 6)).toBe(true);
    expect(node.hasCluster(1, 8)).toBe(true);
  });

  test("returns false when cluster not found", () => {
    const node = createTestNode([
      { endpointId: 1, serverClusters: [6, 8] },
    ]);
    expect(node.hasCluster(1, 768)).toBe(false);
    expect(node.hasCluster(99, 6)).toBe(false);
  });

  test("checks client clusters when clusterType is 'client'", () => {
    const node = createTestNode([
      { endpointId: 1, serverClusters: [6], clientClusters: [3, 4] },
    ]);
    expect(node.hasCluster(1, 3, "client")).toBe(true);
    expect(node.hasCluster(1, 4, "client")).toBe(true);
    expect(node.hasCluster(1, 6, "client")).toBe(false);
  });
});

describe("[Unit Test]: ESPRMNGMatterNode - getEndpointWithCluster()", () => {
  test("returns endpoint containing the cluster", () => {
    const node = createTestNode([
      { endpointId: 1, serverClusters: [6] },
      { endpointId: 2, serverClusters: [8, 768] },
    ]);
    const ep = node.getEndpointWithCluster(768);
    expect(ep).toBeDefined();
    expect(ep?.endpointId).toBe(2);
  });

  test("returns undefined when no endpoint has the cluster", () => {
    const node = createTestNode([
      { endpointId: 1, serverClusters: [6, 8] },
    ]);
    expect(node.getEndpointWithCluster(768)).toBeUndefined();
  });

  test("supports client cluster lookup", () => {
    const node = createTestNode([
      { endpointId: 1, clientClusters: [3, 4] },
      { endpointId: 2, clientClusters: [5] },
    ]);
    const ep = node.getEndpointWithCluster(4, "client");
    expect(ep).toBeDefined();
    expect(ep?.endpointId).toBe(1);
  });
});

describe("[Unit Test]: ESPRMNGMatterNode - setMatterNodeId()", () => {
  test("sets the matterNodeId property", () => {
    const node = createTestNode([]);
    expect(node.matterNodeId).toBeUndefined();
    node.setMatterNodeId("0x1234");
    expect(node.matterNodeId).toBe("0x1234");
  });

  test("updates existing matterNodeId", () => {
    const node = createTestNode([]);
    node.setMatterNodeId("0x1234");
    node.setMatterNodeId("0x5678");
    expect(node.matterNodeId).toBe("0x5678");
  });
});
