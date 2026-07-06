/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGUser, ESPRMNGNode } from "@espressif/rmng-base-sdk";
import * as TransformMatterNodeDetails from "../../src/services/ESPRMNGMatterHelpers/TransformMatterNodeDetails";
import "../../src/methods/ESPRMNGUser/GetNodeDetails";

jest.mock("@espressif/rmng-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rmng-base-sdk");
  return {
    ...actual,
    ESPRMNGUser: class MockESPRMNGUser {},
  };
});

describe("[Unit Test]: ESPRMNGUser - getNodeDetails()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should throw when nodeId is missing", async () => {
    const user = new (ESPRMNGUser as any)();
    await expect((user as any).getNodeDetails("")).rejects.toThrow(
      "nodeId is required for getNodeDetails"
    );
  });

  test("should return ESPRMNGMatterNode when group resolves a Matter node", async () => {
    const user = new (ESPRMNGUser as any)();
    const rmngNode = {
      nodeId: "node-1",
      groupId: "g1",
      config: {},
    } as ESPRMNGNode;
    const matterNode = {
      nodeId: "node-1",
      groupId: "g1",
    };

    const group = {
      groupId: "g1",
      groupName: "Home",
      subgroups: [],
      nodeDetails: {
        "node-1": {
          capabilities: {
            matter: { matter_node_id: "ABC123" },
          },
        },
      },
      getNode: jest.fn().mockResolvedValue(rmngNode),
    };

    (user as any).getGroups = jest.fn().mockResolvedValue([group]);
    jest
      .spyOn(TransformMatterNodeDetails, "buildMatterNodeFromGroupContext")
      .mockReturnValue(matterNode as ESPRMNGNode);

    const result = await (user as any).getNodeDetails("node-1");

    expect(result).toBe(matterNode);
    expect(group.getNode).toHaveBeenCalledWith("node-1", true);
    expect(
      TransformMatterNodeDetails.buildMatterNodeFromGroupContext
    ).toHaveBeenCalledWith(
      rmngNode,
      expect.objectContaining({ matterNodeId: "ABC123" }),
      "g1",
      undefined
    );
  });

  test("should throw when node is not found in any group", async () => {
    const user = new (ESPRMNGUser as any)();
    const group = {
      groupId: "g1",
      groupName: "Home",
      subgroups: [],
      getNode: jest.fn().mockRejectedValue(new Error("not found")),
    };

    (user as any).getGroups = jest.fn().mockResolvedValue([group]);

    await expect((user as any).getNodeDetails("missing-node")).rejects.toThrow(
      "Node missing-node not found in any group"
    );
  });
});
