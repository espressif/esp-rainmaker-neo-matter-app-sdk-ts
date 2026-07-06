/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGGroup, ESPRMNGNode } from "@espressif/rmng-base-sdk";
import { ESPRMNGFabric } from "../../src/ESPRMNGFabric";
import { ESPRMNGMatterNode } from "../../src/ESPRMNGMatterNode";
import {
  buildMatterStubsFromNodeDetails,
  resolveRmngNodeCapabilityContext,
  transformGroupNodeDetails,
  transformGroupNodes,
} from "../../src/services/ESPRMNGMatterHelpers/TransformMatterNodeDetails";

jest.mock("@espressif/rmng-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rmng-base-sdk");
  return {
    ...actual,
    ESPRMNGNode: class MockNode {
      nodeId: string;
      config: unknown;
      groupId: string;
      constructor(config: { node_id?: string }, groupId: string) {
        this.nodeId = config.node_id ?? "";
        this.config = config;
        this.groupId = groupId;
      }
    },
  };
});

describe("[Unit Test]: ESPRMNGMatterHelpers - node capabilities", () => {
  test("resolveRmngNodeCapabilityContext reads matter_node_id from matter capability", () => {
    const ctx = resolveRmngNodeCapabilityContext({
      capabilities: {
        matter: { matter_node_id: "ABC123" },
      },
    });
    expect(ctx.hasMatter).toBe(true);
    expect(ctx.matterNodeId).toBe("ABC123");
  });
});

describe("[Unit Test]: ESPRMNGMatterHelpers - transformGroupNodes", () => {
  test("recovers pure Matter node when getNode fails", async () => {
    const fabric = new ESPRMNGFabric(
      {
        groupId: "fabric-1",
        groupName: "Home",
        nodeIds: ["thing-1"],
        nodeDetails: {
          "thing-1": {
            capabilities: {
              matter: { matter_node_id: "MATTER01" },
            },
          },
        },
      },
      { fabric_id: "fab-1", root_ca: "ca" }
    );

    fabric.getNode = jest.fn().mockRejectedValue(new Error("Node has no config"));

    const nodes = await transformGroupNodes(fabric, { fromCloud: true });

    expect(nodes).toHaveLength(1);
    expect(nodes[0]).toBeInstanceOf(ESPRMNGMatterNode);
    expect((nodes[0] as ESPRMNGMatterNode).matterNodeId).toBe("MATTER01");
    expect((nodes[0] as ESPRMNGMatterNode).fabricId).toBe("fab-1");
  });

  test("returns plain ESPRMNGNode when node is not Matter-capable", async () => {
    const group = new ESPRMNGGroup({
      groupId: "group-1",
      groupName: "Plain",
      nodeIds: ["node-1"],
    });

    const rmngNode = new ESPRMNGNode(
      {
        node_id: "node-1",
        devices: [{ name: "Light", type: "esp.device.light" }],
        services: [],
      },
      "group-1"
    );

    group.getNode = jest.fn().mockResolvedValue(rmngNode);

    const nodes = await transformGroupNodes(group, { fromCloud: true });

    expect(nodes).toHaveLength(1);
    expect(nodes[0]).toBeInstanceOf(ESPRMNGNode);
    expect(nodes[0]).not.toBeInstanceOf(ESPRMNGMatterNode);
  });
});

describe("[Unit Test]: ESPRMNGMatterHelpers - buildMatterStubsFromNodeDetails", () => {
  test("builds registry-ready stubs from inline node_details", () => {
    const fabric = new ESPRMNGFabric(
      {
        groupId: "fabric-2",
        groupName: "Fabric",
        nodeIds: ["thing-2"],
        nodeDetails: {
          "thing-2": {
            capabilities: {
              matter: { matter_node_id: "DEADBEEF" },
            },
          },
        },
      },
      { fabric_id: "fab-2", root_ca: "ca" }
    );

    const stubs = buildMatterStubsFromNodeDetails(fabric);
    expect(stubs).toHaveLength(1);
    expect(stubs[0].matterNodeId).toBe("DEADBEEF");
    expect(stubs[0].fabricId).toBe("fab-2");
  });

  test("transformGroupNodeDetails matches buildMatterStubsFromNodeDetails", () => {
    const fabric = new ESPRMNGFabric(
      {
        groupId: "fabric-3",
        groupName: "Fabric",
        nodeIds: ["thing-3"],
        nodeDetails: {
          "thing-3": {
            capabilities: {
              matter: { matter_node_id: "BEEF" },
            },
          },
        },
      },
      { fabric_id: "fab-3", root_ca: "ca" }
    );

    const fromHelper = buildMatterStubsFromNodeDetails(fabric);
    const fromDetails = transformGroupNodeDetails(
      fabric.groupId,
      fabric.nodeDetails!,
      fabric.fabricDetails?.fabric_id
    );

    expect(fromDetails).toHaveLength(fromHelper.length);
    expect(fromDetails[0]?.matterNodeId).toBe(fromHelper[0]?.matterNodeId);
    expect(fromDetails[0]?.fabricId).toBe(fromHelper[0]?.fabricId);
  });
});
