/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { readMatterEndpointTopology } from "../../src/services/ESPRMNeoMatterHelpers/ReadMatterEndpointTopology";
import { ESPRMNeoMatterBase } from "../../src/ESPRMNeoMatterBase";

const DESCRIPTOR = 0x1d;
const PARTS_LIST = 0x3;
const SERVER_LIST = 0x1;
const DEVICE_TYPE_LIST = 0x0;
const ATTRIBUTE_LIST = 0xfffb;
const COLOR_CONTROL = 0x300;

const MATTER_NODE_ID = "3063613764386463";

/** Descriptor responses as the ESP32-C3 matter_light actually answers them. */
const DEVICE: Record<string, unknown> = {
  [`0/${DESCRIPTOR}/${PARTS_LIST}`]: [1],
  [`0/${DESCRIPTOR}/${SERVER_LIST}`]: [
    29, 31, 40, 48, 49, 51, 60, 62, 63, 54, 101,
  ],
  [`1/${DESCRIPTOR}/${SERVER_LIST}`]: [29, 3, 4, 64, 6, 8, 768],
  // DeviceTypeList carries structs; both bridges key them by context tag.
  [`1/${DESCRIPTOR}/${DEVICE_TYPE_LIST}`]: [{ "0": 269, "1": 4 }],
  [`1/${COLOR_CONTROL}/${ATTRIBUTE_LIST}`]: [
    65532, 65533, 8, 15, 16385, 16394, 16, 2, 7, 0, 1, 3, 4,
  ],
};

describe("[Unit Test]: readMatterEndpointTopology", () => {
  const adapter = {
    read: jest.fn(),
    write: jest.fn(),
    invoke: jest.fn(),
    subscribe: jest.fn(),
  };

  beforeEach(() => {
    adapter.read
      .mockReset()
      .mockImplementation(
        async (
          _nodeId: string,
          endpoint: number,
          clusterId: number,
          attributeId: number
        ) => {
          const value = DEVICE[`${endpoint}/${clusterId}/${attributeId}`];
          return value === undefined
            ? { success: false, error: "UNSUPPORTED_ATTRIBUTE" }
            : { success: true, value };
        }
      );
    ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter = adapter as never;
  });

  afterEach(() => {
    ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter = undefined;
  });

  test("reads topology in the shape the commissioning metadata carries", async () => {
    const topology = await readMatterEndpointTopology(MATTER_NODE_ID);

    expect(topology).toEqual({
      endpoints: {
        "0x0": {
          clusters: {
            servers: {
              "0x1d": {},
              "0x1f": {},
              "0x28": {},
              "0x30": {},
              "0x31": {},
              "0x33": {},
              "0x36": {},
              "0x3c": {},
              "0x3e": {},
              "0x3f": {},
              "0x65": {},
            },
          },
        },
        "0x1": {
          // Unwrapped out of the DeviceTypeList struct's context tag "0".
          deviceType: 269,
          clusters: {
            servers: {
              "0x1d": {},
              "0x3": {},
              "0x4": {},
              "0x40": {},
              "0x6": {},
              "0x8": {},
              "0x300": {
                attributes: DEVICE[`1/${COLOR_CONTROL}/${ATTRIBUTE_LIST}`],
              },
            },
          },
        },
      },
    });
  });

  test("reads AttributeList only for attribute-gated clusters", async () => {
    await readMatterEndpointTopology(MATTER_NODE_ID);

    const attributeListReads = adapter.read.mock.calls.filter(
      (call) => call[3] === ATTRIBUTE_LIST
    );
    // ColorControl only — never for OnOff/LevelControl, nor for the root's 11
    // clusters, which is what keeps this to five reads instead of forty.
    expect(attributeListReads).toEqual([
      [MATTER_NODE_ID, 1, COLOR_CONTROL, ATTRIBUTE_LIST],
    ]);
    expect(adapter.read).toHaveBeenCalledTimes(5);
  });

  test("never reads the root's device type", async () => {
    await readMatterEndpointTopology(MATTER_NODE_ID);

    // The root is skipped when devices are built, so its device type is dead
    // weight — one read saved per node.
    expect(adapter.read).not.toHaveBeenCalledWith(
      MATTER_NODE_ID,
      0,
      DESCRIPTOR,
      DEVICE_TYPE_LIST
    );
  });

  test("returns null when PartsList is unreadable", async () => {
    adapter.read.mockResolvedValue({ success: false, error: "Timeout" });

    // Descriptor is mandatory on every endpoint, so this means unreachable —
    // not a node without endpoints.
    expect(await readMatterEndpointTopology(MATTER_NODE_ID)).toBeNull();
  });

  test("skips an endpoint whose ServerList is unreadable", async () => {
    adapter.read.mockImplementation(
      async (
        _nodeId: string,
        endpoint: number,
        clusterId: number,
        attributeId: number
      ) => {
        if (endpoint === 1 && attributeId === SERVER_LIST) {
          return { success: false, error: "Timeout" };
        }
        const value = DEVICE[`${endpoint}/${clusterId}/${attributeId}`];
        return value === undefined
          ? { success: false }
          : { success: true, value };
      }
    );

    const topology = (await readMatterEndpointTopology(MATTER_NODE_ID)) as {
      endpoints: Record<string, unknown>;
    };
    expect(Object.keys(topology.endpoints)).toEqual(["0x0"]);
  });

  test("returns null when the control adapter is not configured", async () => {
    ESPRMNeoMatterBase.ESPRMNeoMatterControlAdapter = undefined;

    expect(await readMatterEndpointTopology(MATTER_NODE_ID)).toBeNull();
    expect(adapter.read).not.toHaveBeenCalled();
  });

  test("collapses concurrent walks for one node into a single read set", async () => {
    const [first, second] = await Promise.all([
      readMatterEndpointTopology(MATTER_NODE_ID),
      readMatterEndpointTopology(MATTER_NODE_ID.toLowerCase()),
    ]);

    // Discovery re-resolves the same node several times per browse; without
    // this each event would walk Descriptor again.
    expect(first).toEqual(second);
    expect(adapter.read).toHaveBeenCalledTimes(5);
  });

  test("gives up on a read that never answers", async () => {
    jest.useFakeTimers();
    try {
      adapter.read.mockReturnValue(new Promise(() => {}));

      const walk = readMatterEndpointTopology(MATTER_NODE_ID);
      await jest.advanceTimersByTimeAsync(10_000);

      expect(await walk).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
