/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGStorage } from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterNode } from "../../src/ESPRMNGMatterNode";
import { nodeMatterOnOffDeviceNodeDetails } from "../fixtures/nodeMatterOnOffDevice";
import { MATTER_LOCAL_METADATA_STORAGE_SUFFIX } from "../../src/storage/ESPRMNGMatterLocalMetadataStorage";
import "../../src/methods/ESPRMNGMatterNode";

describe("[Unit Test]: ESPRMNGMatterNode - getMatterMetadata()", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("returns metadata.Matter from API-backed node", async () => {
    const node = ESPRMNGMatterNode.fromMatterMetaData(
      nodeMatterOnOffDeviceNodeDetails
    );

    const metadata = await node.getMatterMetadata();

    expect(metadata).toEqual(nodeMatterOnOffDeviceNodeDetails.metadata.Matter);
    expect(metadata?.isRainmaker).toBe(false);
  });

  test("returns metadata converted from persisted matter_data", async () => {
    const nodeId = "pure-matter-local-1";
    const matterData = {
      data_model: "matter",
      info: { name: "Local Light", type: 256 },
      endpoints: {
        "0x1": {
          clusters: {
            servers: {
              "0x6": { attributes: { "0x0": true } },
            },
          },
        },
      },
    };

    jest.spyOn(ESPRMNGStorage, "getItem").mockResolvedValue(
      JSON.stringify({ matter_data: matterData })
    );

    const node = new ESPRMNGMatterNode(
      { node_id: nodeId, devices: [], services: [] } as never,
      "group-1",
      undefined,
      { cdfPayload: {} as never, endpoints: [] }
    );

    const metadata = await node.getMatterMetadata();

    expect(ESPRMNGStorage.getItem).toHaveBeenCalledWith(
      `matter.${nodeId}.${MATTER_LOCAL_METADATA_STORAGE_SUFFIX}`
    );
    expect(metadata?.deviceName).toBe("Local Light");
    expect(metadata?.deviceType).toBe(256);
    expect(metadata?.endpoints?.["0x1"]?.clusters?.servers?.["0x6"]).toEqual({
      attributes: ["0x0"],
    });
  });

  test("prefers local matter_data over empty in-memory matterMetadata", async () => {
    const nodeId = "pure-matter-local-2";
    const matterData = {
      endpoints: {
        "0x1": {
          c: {
            s: {
              "0x6": { a: { "0x0": false } },
            },
          },
        },
      },
    };

    jest.spyOn(ESPRMNGStorage, "getItem").mockResolvedValue(
      JSON.stringify({ matter_data: matterData })
    );

    const node = new ESPRMNGMatterNode(
      { node_id: nodeId, devices: [], services: [] } as never,
      "group-1",
      undefined,
      { cdfPayload: {} as never, endpoints: [] }
    );
    node.matterMetadata = { deviceName: "Stale" };

    const metadata = await node.getMatterMetadata();

    expect(metadata?.endpoints?.["0x1"]?.clusters?.servers?.["0x6"]).toEqual({
      attributes: ["0x0"],
    });
  });
});
