/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  buildESPRMNGMatterNodeDevices,
  buildNodeConfig,
  buildESPRMNGMatterNodeServices,
  buildCdfPayloadFromMatterMetadata,
} from "../../src/services/ESPRMNGMatterHelpers/TransformMatterNodeDetails";
import * as MatterParamCommon from "../../src/services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/MatterParamCommon";
import * as TransformDevice from "../../src/services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/TransformDevice";
import * as TransformService from "../../src/services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/TransformService";
import { buildESPRMNGMatterNode } from "../../src/services/ESPRMNGMatterHelpers/BuildMatterNode";
import { ESPRMNGMatterNode } from "../../src/ESPRMNGMatterNode";
import { ESPRMNGNode } from "@espressif/rmng-base-sdk";
import {
  MatterMetadataServiceName,
  MatterMetadataServiceType,
  MatterTransformErrorCodes,
  RMNG_MATTER_SDK_NODE_IDENTIFIER,
} from "../../src/utils/constants";
import { matterTransformErrorMessages } from "../../src/utils/error/errorMessages";
import { matterAccessoryDeviceNodeDetails } from "../fixtures/matterAccessoryDevice";
import { nodeMatterOnOffDeviceNodeDetails } from "../fixtures/nodeMatterOnOffDevice";
import {
  asMatterDevice,
  asMatterServiceParams,
} from "./transformMatterNodeDetails.helpers";

const ENDPOINT_1_ID = "0x1";
const MATTER_DEVICE_TYPE = "matter:256";

function findEndpoint1Device<T extends { id: string }>(devices: T[]): T | undefined {
  return devices.find((device) => device.id === ENDPOINT_1_ID);
}

describe("[Unit Test]: TransformMatterNodeDetails — node-matter OnOff device", () => {
  const matterMeta = nodeMatterOnOffDeviceNodeDetails.metadata.Matter;

  test("maps endpoint 1 OnOff cluster to param shell without cloud param values", () => {
    const nodeConfig = buildNodeConfig(matterMeta);
    const endpoint1 = asMatterDevice(findEndpoint1Device(nodeConfig!.devices));

    expect(endpoint1).toBeDefined();
    expect(endpoint1.id).toBe(ENDPOINT_1_ID);
    expect(endpoint1.type).toBe(MATTER_DEVICE_TYPE);
    expect(endpoint1.params).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "server:0x6", id: "" }),
      ])
    );

    const onOffParam = endpoint1.params!.find((p) => p.type === "server:0x6");
    expect(onOffParam?.value).toBeUndefined();
  });

  test("maps root endpoint 0 utility clusters to node services (not devices)", () => {
    const nodeConfig = buildNodeConfig(matterMeta);

    expect(nodeConfig!.devices).toHaveLength(1);
    expect(nodeConfig!.devices[0]).toEqual(
      expect.objectContaining({
        type: MATTER_DEVICE_TYPE,
        id: ENDPOINT_1_ID,
      })
    );

    expect(nodeConfig!.services).toHaveLength(1);
    const metadataService = nodeConfig!.services![0];
    expect(metadataService.id).toBe(MatterMetadataServiceName);
    expect(metadataService.type).toBe(MatterMetadataServiceType);
    expect(
      asMatterServiceParams(metadataService.params)
        .map((p) => p.clusterId)
        .filter((id): id is number => id !== undefined)
        .sort((a, b) => a - b)
    ).toEqual([29, 31, 40, 48, 51, 60, 62, 63]);
  });

  test("buildNodeConfig sets node info from matter metadata", () => {
    const nodeConfig = buildNodeConfig(matterMeta);

    expect(nodeConfig?.info).toEqual({
      name: "node-matter OnOff-Device 2",
      type: "pure_matter",
      model: "256",
      firmwareVersion: "",
    });
    expect(nodeConfig?.devices).toHaveLength(1);
    expect(nodeConfig?.services).toHaveLength(1);
  });
});

describe("[Unit Test]: buildESPRMNGMatterNodeDevices (direct)", () => {
  test("returns empty array when endpoints are missing", () => {
    expect(buildESPRMNGMatterNodeDevices({ deviceName: "No endpoints" })).toEqual([]);
  });

  test("skips root endpoint 0 — only application endpoints become devices", () => {
    const devices = buildESPRMNGMatterNodeDevices(
      matterAccessoryDeviceNodeDetails.metadata.Matter
    );

    expect(devices).toHaveLength(1);
    expect(devices.map((d) => d.type)).toEqual([MATTER_DEVICE_TYPE]);
  });

  test("maps endpoint id/displayName and matter device type", () => {
    const devices = buildESPRMNGMatterNodeDevices(
      matterAccessoryDeviceNodeDetails.metadata.Matter
    );
    const endpoint1 = findEndpoint1Device(devices)!;

    expect(endpoint1.id).toBe(ENDPOINT_1_ID);
    expect(endpoint1.displayName).toBe("Matter Accessory");
    expect(endpoint1.type).toBe(MATTER_DEVICE_TYPE);
  });

  test("builds services from root endpoint 0 metadata clusters", () => {
    const services = buildESPRMNGMatterNodeServices(
      matterAccessoryDeviceNodeDetails.metadata.Matter
    );

    expect(services).toHaveLength(1);
    expect(services[0].id).toBe(MatterMetadataServiceName);
    expect(services[0].type).toBe(MatterMetadataServiceType);
    expect(
      asMatterServiceParams(services[0].params)
        .map((p) => p.clusterId)
        .sort((a, b) => (a ?? 0) - (b ?? 0))
    ).toEqual([29, 31, 40, 48, 51, 60, 62, 63]);
    expect(asMatterServiceParams(services[0].params)[0]).toEqual(
      expect.objectContaining({
        serviceName: MatterMetadataServiceName,
        type: "server:0x1d",
        id: "",
      })
    );
  });

  test("returns empty services when root endpoint is missing", () => {
    expect(
      buildESPRMNGMatterNodeServices({ deviceName: "No endpoints" })
    ).toEqual([]);
  });

  test("matches devices produced by buildNodeConfig", () => {
    const matterMeta = nodeMatterOnOffDeviceNodeDetails.metadata.Matter;

    const direct = buildESPRMNGMatterNodeDevices(matterMeta);
    const viaConfig = buildNodeConfig(matterMeta)!.devices;

    expect(direct).toEqual(viaConfig);
  });
});

describe("[Unit Test]: TransformMatterNodeDetails — Matter Accessory (API node_details)", () => {
  const matterMeta = matterAccessoryDeviceNodeDetails.metadata.Matter;

  test("builds one application device and one metadata service", () => {
    const nodeConfig = buildNodeConfig(matterMeta);
    expect(nodeConfig?.devices).toHaveLength(1);
    expect(nodeConfig?.services).toHaveLength(1);

    const light = asMatterDevice(findEndpoint1Device(nodeConfig!.devices));
    const metadataService = nodeConfig!.services![0];
    const metadataParams = asMatterServiceParams(metadataService.params);

    expect(
      metadataParams
        .map((p) => p.clusterId)
        .sort((a, b) => (a ?? 0) - (b ?? 0))
    ).toEqual([29, 31, 40, 48, 51, 60, 62, 63]);
    expect(
      light.params
        ?.map((p) => (p as { clusterId?: number }).clusterId)
        .sort((a, b) => (a ?? 0) - (b ?? 0))
    ).toEqual([3, 4, 6, 29, 98]);

    for (const param of [...metadataParams, ...(light.params ?? [])]) {
      expect(param.value).toBeUndefined();
    }
  });

  test("creates cluster params with type as cluster id", () => {
    const nodeConfig = buildNodeConfig(matterMeta);
    const onOff = asMatterDevice(findEndpoint1Device(nodeConfig!.devices))
      .params?.find((p) => p.type === "server:0x6");

    expect(onOff).toEqual(
      expect.objectContaining({
        type: "server:0x6",
        id: "",
        deviceName: "0x1",
        clusterType: "server",
        clusterId: 6,
        endpointId: 1,
        value: undefined,
      })
    );
  });
});

describe("[Unit Test]: buildCdfPayloadFromMatterMetadata / buildESPRMNGMatterNode", () => {
  test("buildCdfPayloadFromMatterMetadata maps registry devices and services to CDF shape", () => {
    const matterMeta = nodeMatterOnOffDeviceNodeDetails.metadata.Matter;
    const cdf = buildCdfPayloadFromMatterMetadata(
      matterMeta,
      { identifier: RMNG_MATTER_SDK_NODE_IDENTIFIER, groupId: "g1" },
      "node-1",
      "g1"
    );

    expect(cdf.devices).toHaveLength(1);
    expect(cdf.devices[0].name).toBe(ENDPOINT_1_ID);
    expect(cdf.services).toHaveLength(1);
    expect(cdf.services[0]).toEqual(
      expect.objectContaining({ id: MatterMetadataServiceName })
    );
  });

  test("buildESPRMNGMatterNode uses registry path for matter metadata endpoints", () => {
    const payload = buildESPRMNGMatterNode(
      { nodeId: "node-1", config: {}, groupId: "g1" },
      {
        identifier: RMNG_MATTER_SDK_NODE_IDENTIFIER,
        groupId: "g1",
        matterMetadata: nodeMatterOnOffDeviceNodeDetails.metadata.Matter,
        isMatterOnlyFallback: true,
      }
    );

    expect(payload.devices).toHaveLength(1);
    expect(payload.services).toHaveLength(1);
    expect(payload.devices[0].name).toBe(ENDPOINT_1_ID);
  });

  test("buildFrom runs registry device mapping once and shares across cdfPayload and node.devices", () => {
    const matterMeta = nodeMatterOnOffDeviceNodeDetails.metadata.Matter;
    const devicesSpy = jest.spyOn(TransformDevice, "buildESPRMNGMatterNodeDevices");
    const servicesSpy = jest.spyOn(TransformService, "buildESPRMNGMatterNodeServices");

    const rmngNode = new ESPRMNGNode(
      { devices: [], services: [] } as never,
      "g1"
    );
    rmngNode.nodeId = "node-1";

    const matterNode = ESPRMNGMatterNode.buildFrom(rmngNode, {
      identifier: RMNG_MATTER_SDK_NODE_IDENTIFIER,
      groupId: "g1",
      matterMetadata: matterMeta,
      isMatterOnlyFallback: true,
    });

    expect(devicesSpy).toHaveBeenCalledTimes(1);
    expect(servicesSpy).toHaveBeenCalledTimes(1);
    expect(matterNode.cdfPayload.devices).toHaveLength(1);
    expect(matterNode.devices).toHaveLength(1);
    expect(matterNode.cdfPayload.devices[0]._raw).toEqual(
      expect.objectContaining({ id: ENDPOINT_1_ID })
    );
    expect(matterNode.devices![0].id).toBe(ENDPOINT_1_ID);

    devicesSpy.mockRestore();
    servicesSpy.mockRestore();
  });
});

describe("[Unit Test]: TransformMatterNodeDetails — partial failure isolation", () => {
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    warnSpy.mockRestore();
    jest.restoreAllMocks();
  });

  test("skips a failing cluster param without affecting sibling params", () => {
    const matterMeta = matterAccessoryDeviceNodeDetails.metadata.Matter;
    const clusterTypeSpy = jest
      .spyOn(MatterParamCommon, "clusterType")
      .mockImplementation((clusterId, side) => {
        if (clusterId === 6) {
          throw new Error("simulated OnOff cluster failure");
        }
        return `${side}:0x${clusterId.toString(16)}`;
      });

    const devices = buildESPRMNGMatterNodeDevices(matterMeta);
    const endpoint1 = findEndpoint1Device(devices)!;

    expect(endpoint1.params?.some((p) => p.type === "server:0x6")).toBe(false);
    expect(endpoint1.params?.length).toBeGreaterThan(0);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        matterTransformErrorMessages.DEVICE_PARAM_TRANSFORM_FAILURE
      ),
      expect.objectContaining({
        code: MatterTransformErrorCodes.DEVICE_PARAM_TRANSFORM_FAILURE,
        clusterKey: expect.any(String),
        reason: "simulated OnOff cluster failure",
      })
    );

    clusterTypeSpy.mockRestore();
  });

  test("buildNodeConfig still returns services when device transform fails", () => {
    const matterMeta = matterAccessoryDeviceNodeDetails.metadata.Matter;
    jest
      .spyOn(TransformDevice, "buildESPRMNGMatterNodeDevices")
      .mockImplementation(() => {
        throw new Error("simulated device transform failure");
      });

    const nodeConfig = buildNodeConfig(matterMeta);

    expect(nodeConfig?.devices).toEqual([]);
    expect(nodeConfig?.services).toHaveLength(1);
    expect(nodeConfig?.services![0].id).toBe(MatterMetadataServiceName);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        matterTransformErrorMessages.NODE_CONFIG_DEVICES_TRANSFORM_FAILURE
      ),
      expect.objectContaining({
        code: MatterTransformErrorCodes.NODE_CONFIG_DEVICES_TRANSFORM_FAILURE,
        reason: "simulated device transform failure",
      })
    );
  });

  test("buildNodeConfig still returns devices when service transform fails", () => {
    const matterMeta = matterAccessoryDeviceNodeDetails.metadata.Matter;
    jest
      .spyOn(TransformService, "buildESPRMNGMatterNodeServices")
      .mockImplementation(() => {
        throw new Error("simulated service transform failure");
      });

    const nodeConfig = buildNodeConfig(matterMeta);

    expect(nodeConfig?.devices).toHaveLength(1);
    expect(nodeConfig?.services).toEqual([]);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        matterTransformErrorMessages.NODE_CONFIG_SERVICES_TRANSFORM_FAILURE
      ),
      expect.objectContaining({
        code: MatterTransformErrorCodes.NODE_CONFIG_SERVICES_TRANSFORM_FAILURE,
        reason: "simulated service transform failure",
      })
    );
  });
});
