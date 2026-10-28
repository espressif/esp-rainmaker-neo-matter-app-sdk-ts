/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import { ESPRMNeoMatterNode } from "../../src/ESPRMNeoMatterNode";
import "../../src/methods/ESPRMNeoFabric/GetNodesWithDetails";

const MATTER_HEX_ID = "A1B2C3D4E5F60718";
const THING_NAME = "8b6c2a1e-0f5d-4c3b-9a87-6e5d4c3b2a19";

function fabricWith(
  nodeIds: string[],
  nodeDetails: Record<string, unknown>
): ESPRMNeoFabric {
  const fabric = new ESPRMNeoFabric(
    {
      groupId: "grp-1",
      groupName: "Home",
      nodeIds,
      nodeDetails,
    } as never,
    { fabric_id: "fab-1" }
  );
  return fabric;
}

describe("[Unit Test]: ESPRMNeoFabric getNodesWithDetails", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("Matter node with EMPTY node_details still resolves into ESPRMNeoMatterNode", async () => {
    // The cloud is not guaranteed to have populated `node_details` for a node
    // the user just commissioned. `data_model` on the node's own config is the
    // contractual fallback, so the node must still build its devices.
    const getNode = jest.fn().mockResolvedValue({
      nodeId: MATTER_HEX_ID,
      devices: [],
      config: {
        node_id: MATTER_HEX_ID,
        data_model: "matter",
        info: { name: "Light", fw_version: "1.0" },
        endpoints: { "0x1": { dt: "0x010d", c: { s: { "0x6": {} } } } },
        devices: [],
        services: [],
      },
    });
    const fabric = fabricWith([MATTER_HEX_ID], {});
    (fabric as unknown as { getNode: unknown }).getNode = getNode;

    const nodes = await fabric.getNodesWithDetails();
    expect(nodes).toHaveLength(1);
    const node = nodes[0] as ESPRMNeoMatterNode;
    expect(node).toBeInstanceOf(ESPRMNeoMatterNode);
    expect(node.matterNodeId).toBe(MATTER_HEX_ID);
    // The whole point: endpoints became devices, so a card can render.
    expect(node.devices.length).toBeGreaterThan(0);
  });

  test("Matter node with no endpoints yet still becomes a Matter node", async () => {
    const getNode = jest.fn().mockResolvedValue({
      nodeId: MATTER_HEX_ID,
      devices: [],
      config: { node_id: MATTER_HEX_ID, data_model: "matter" },
    });
    const fabric = fabricWith([MATTER_HEX_ID], {});
    (fabric as unknown as { getNode: unknown }).getNode = getNode;

    const nodes = await fabric.getNodesWithDetails();
    expect(nodes[0]).toBeInstanceOf(ESPRMNeoMatterNode);
  });

  test("non-Matter data_model is returned untouched from the base path", async () => {
    const baseNode = {
      nodeId: THING_NAME,
      devices: [{ name: "Switch" }],
      config: { node_id: THING_NAME, data_model: "default" },
    };
    const getNode = jest.fn().mockResolvedValue(baseNode);
    const fabric = fabricWith([THING_NAME], {});
    (fabric as unknown as { getNode: unknown }).getNode = getNode;

    const nodes = await fabric.getNodesWithDetails();
    expect(nodes).toEqual([baseNode]);
    expect(nodes[0]).not.toBeInstanceOf(ESPRMNeoMatterNode);
  });

  test("pure Matter node resolves via GET /config into ESPRMNeoMatterNode", async () => {
    const request = jest.fn().mockResolvedValue({
      data_model: "matter",
      info: { name: "Lamp", fw_version: "1.0" },
      endpoints: { "0x1": { dt: "0x010d", c: { s: { "0x6": {} } } } },
    });
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue({ request } as never);

    const fabric = fabricWith([MATTER_HEX_ID], {
      [MATTER_HEX_ID]: {
        capabilities: ["matter"],
        capability_details: { matter: { matter_node_id: MATTER_HEX_ID } },
      },
    });

    const nodes = await fabric.getNodesWithDetails();
    expect(nodes).toHaveLength(1);
    const node = nodes[0] as ESPRMNeoMatterNode;
    expect(node).toBeInstanceOf(ESPRMNeoMatterNode);
    expect(node.matterNodeId).toBe(MATTER_HEX_ID);
    expect(node.fabricId).toBe("fab-1");
    expect(request).toHaveBeenCalledWith(
      "GET",
      expect.stringContaining(`/groups/grp-1/nodes/${MATTER_HEX_ID}/config`)
    );
    // Base getNode must never have been used for the pure node.
    expect(request).toHaveBeenCalledTimes(1);
  });

  test("pure node without config falls back to identity-only node", async () => {
    jest.spyOn(ESPSigV4APIManager, "getInstance").mockReturnValue({
      request: jest
        .fn()
        .mockRejectedValue(
          Object.assign(new Error("Node has no config"), { status: 500 })
        ),
    } as never);

    const fabric = fabricWith([MATTER_HEX_ID], {
      [MATTER_HEX_ID]: { capabilities: ["matter"] },
    });

    const nodes = await fabric.getNodesWithDetails();
    expect(nodes).toHaveLength(1);
    expect(nodes[0]).toBeInstanceOf(ESPRMNeoMatterNode);
    expect((nodes[0] as ESPRMNeoMatterNode).devices).toHaveLength(0);
  });

  test("hybrid node routes to base getNode; matter-hex alias skipped", async () => {
    const baseNode = { nodeId: THING_NAME } as never;
    const fabric = fabricWith([THING_NAME, MATTER_HEX_ID], {
      [THING_NAME]: {
        capabilities: ["rmng", "matter"],
        capability_details: { matter: { matter_node_id: MATTER_HEX_ID } },
      },
    });
    const getNode = jest.fn().mockResolvedValue(baseNode);
    (fabric as unknown as { getNode: unknown }).getNode = getNode;

    const nodes = await fabric.getNodesWithDetails({ cache: false });
    expect(nodes).toEqual([baseNode]);
    expect(getNode).toHaveBeenCalledWith(THING_NAME, { cache: false });
    expect(getNode).toHaveBeenCalledTimes(1);
    // The base instance is returned as-is, plus the operational id the cloud
    // already named — without it mDNS hits cannot resolve to this node.
    expect(nodes[0]).toBe(baseNode);
    expect((nodes[0] as { matterNodeId?: string }).matterNodeId).toBe(
      MATTER_HEX_ID
    );
    expect(nodes[0]).not.toBeInstanceOf(ESPRMNeoMatterNode);
  });

  test("hybrid without a cloud matter id is left untouched", async () => {
    const baseNode = { nodeId: THING_NAME } as never;
    const fabric = fabricWith([THING_NAME], {
      [THING_NAME]: { capabilities: ["rmng"] },
    });
    (fabric as unknown as { getNode: unknown }).getNode = jest
      .fn()
      .mockResolvedValue(baseNode);

    const nodes = await fabric.getNodesWithDetails();
    expect(
      (nodes[0] as { matterNodeId?: string }).matterNodeId
    ).toBeUndefined();
  });

  test("a node that fails to resolve is dropped, not fatal", async () => {
    const fabric = fabricWith([THING_NAME], {
      [THING_NAME]: { capabilities: ["rmng"] },
    });
    (fabric as unknown as { getNode: unknown }).getNode = jest
      .fn()
      .mockRejectedValue(new Error("boom"));

    await expect(fabric.getNodesWithDetails()).resolves.toEqual([]);
  });
});
