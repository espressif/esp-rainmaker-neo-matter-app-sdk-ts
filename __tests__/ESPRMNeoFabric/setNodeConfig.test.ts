/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPSigV4APIManager } from "@espressif/rainmaker-neo-base-sdk";
import { ESPRMNeoFabric } from "../../src/ESPRMNeoFabric";
import type { ESPRMNeoMatterNodeConfigPayload } from "../../src/types/io/input";
import "../../src/methods/ESPRMNeoFabric/SetNodeConfig";

const PAYLOAD: ESPRMNeoMatterNodeConfigPayload = {
  data_model: "matter",
  info: { name: "Light" },
  endpoints: { "0x1": { dt: "0x010d", c: { s: { "0x6": {} } } } },
};

describe("[Unit Test]: ESPRMNeoFabric setNodeConfig/getNodeConfig", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function mockApi(requestImpl: jest.Mock) {
    jest
      .spyOn(ESPSigV4APIManager, "getInstance")
      .mockReturnValue({ request: requestImpl } as never);
  }

  test("setNodeConfig PUTs the payload to the node config path", async () => {
    const request = jest.fn().mockResolvedValue({ message: "success" });
    mockApi(request);

    const fabric = new ESPRMNeoFabric({ groupId: "grp-1", groupName: "Home" });
    const result = await fabric.setNodeConfig("A1B2C3D4E5F60718", PAYLOAD);

    expect(result).toEqual({ message: "success" });
    expect(request).toHaveBeenCalledWith(
      "PUT",
      expect.stringContaining("/groups/grp-1/nodes/A1B2C3D4E5F60718/config"),
      PAYLOAD
    );
  });

  test("setNodeConfig rejects when nodeId missing", async () => {
    const fabric = new ESPRMNeoFabric({ groupId: "grp-1", groupName: "Home" });
    await expect(fabric.setNodeConfig("", PAYLOAD)).rejects.toThrow(
      "nodeId is required"
    );
  });

  test("getNodeConfig returns the stored payload", async () => {
    const request = jest.fn().mockResolvedValue(PAYLOAD);
    mockApi(request);

    const fabric = new ESPRMNeoFabric({ groupId: "grp-1", groupName: "Home" });
    await expect(fabric.getNodeConfig("A1B2C3D4E5F60718")).resolves.toEqual(
      PAYLOAD
    );
    expect(request).toHaveBeenCalledWith(
      "GET",
      expect.stringContaining("/groups/grp-1/nodes/A1B2C3D4E5F60718/config")
    );
  });

  test("getNodeConfig maps pre-first-PUT 500 and 404 to null", async () => {
    const fabric = new ESPRMNeoFabric({ groupId: "grp-1", groupName: "Home" });

    mockApi(
      jest
        .fn()
        .mockRejectedValue(
          Object.assign(new Error("Node has no config"), { status: 500 })
        )
    );
    await expect(fabric.getNodeConfig("A1B2C3D4E5F60718")).resolves.toBeNull();

    mockApi(
      jest
        .fn()
        .mockRejectedValue(
          Object.assign(new Error("not found"), { status: 404 })
        )
    );
    await expect(fabric.getNodeConfig("A1B2C3D4E5F60718")).resolves.toBeNull();
  });

  test("getNodeConfig rethrows other errors", async () => {
    mockApi(
      jest
        .fn()
        .mockRejectedValue(
          Object.assign(new Error("forbidden"), { status: 403 })
        )
    );
    const fabric = new ESPRMNeoFabric({ groupId: "grp-1", groupName: "Home" });
    await expect(fabric.getNodeConfig("A1B2C3D4E5F60718")).rejects.toThrow(
      "forbidden"
    );
  });
});
