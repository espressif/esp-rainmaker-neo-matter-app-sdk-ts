/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGMatterNode } from "../../src/ESPRMNGMatterNode";
import { ESPRMNGMatterNodeType } from "../../src/utils/constants";
import { nodeMatterOnOffDeviceNodeDetails } from "../fixtures/nodeMatterOnOffDevice";
import "../../src/methods/ESPRMNGMatterNode";

describe("[Unit Test]: ESPRMNGMatterNode — construction inventory", () => {
  test("exposes RainMaker-parity factory and build entry points", () => {
    expect(typeof ESPRMNGMatterNode.fromMatterMetaData).toBe("function");
    expect(typeof ESPRMNGMatterNode.buildFrom).toBe("function");
  });
});

describe("[Unit Test]: ESPRMNGMatterNode.fromMatterMetaData()", () => {
  test("builds Matter node with devices, endpoints, and metadata from API details", () => {
    const node = ESPRMNGMatterNode.fromMatterMetaData(
      nodeMatterOnOffDeviceNodeDetails,
      { groupId: "fabric-1" }
    );

    expect(node.isMatter).toBe(true);
    expect(node.nodeType).toBe(ESPRMNGMatterNodeType.pureMatter);
    expect(node.matterNodeId).toBe(nodeMatterOnOffDeviceNodeDetails.matter_node_id);
    expect(node.matterDeviceName).toBe("node-matter OnOff-Device 2");
    expect(node.matterDeviceType).toBe(256);
    expect(node.fabricId).toBe("fabric-1");
    expect(node.devices.length).toBeGreaterThan(0);
    expect(node.endpoints.length).toBeGreaterThan(0);
    expect(node.endpoints.some((ep) => ep.serverClusters?.includes(6))).toBe(true);
    expect(node.getCDFPayload().id).toBe(nodeMatterOnOffDeviceNodeDetails.node_id);
    expect(node.subscriptionConfig?.channelOrder).toEqual(["matter"]);
  });

  test("classifies hybrid RMNG Matter when node_type is not pure_matter", () => {
    const node = ESPRMNGMatterNode.fromMatterMetaData({
      ...nodeMatterOnOffDeviceNodeDetails,
      node_type: "rmng_matter",
      metadata: {
        Matter: {
          ...nodeMatterOnOffDeviceNodeDetails.metadata.Matter,
          isRainmaker: true,
        },
      },
    });

    expect(node.nodeType).toBe(ESPRMNGMatterNodeType.rmngMatter);
  });
});
