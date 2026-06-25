/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */
// @ts-nocheck

import { ESPRMNGMatterBase } from "../src/ESPRMNGMatterBase";
import type { ESPRMNGMatterCommissioningAdaptorInterface } from "../src/types/io/input";

jest.mock("@espressif/rmng-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rmng-base-sdk");
  return {
    ...actual,
    ESPRMNGBase: class MockESPRMNGBase extends actual.ESPRMNGBase {
      static configure = jest.fn();
      static init = jest.fn((config: unknown) => {
        MockESPRMNGBase.configure(config);
      });
    },
  };
});

describe("[Unit Test]: ESPRMNGMatterBase", () => {
  let originalAdapter: ESPRMNGMatterCommissioningAdaptorInterface | null | undefined;
  let originalVendorId: string | undefined;

  beforeEach(() => {
    originalAdapter = ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor;
    originalVendorId = ESPRMNGMatterBase.matterVendorId;
  });

  afterEach(() => {
    ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor = originalAdapter;
    if (originalVendorId !== undefined) {
      ESPRMNGMatterBase.matterVendorId = originalVendorId;
    }
  });

  describe("Static properties", () => {
    test("should expose ESPRMNGMatterCommissioningAdaptor and matterVendorId", () => {
      expect("ESPRMNGMatterCommissioningAdaptor" in ESPRMNGMatterBase).toBe(true);
      expect("matterVendorId" in ESPRMNGMatterBase).toBe(true);
    });

    test("should allow setting matterVendorId", () => {
      ESPRMNGMatterBase.matterVendorId = "0x1234";
      expect(ESPRMNGMatterBase.matterVendorId).toBe("0x1234");
    });

    test("should allow setting ESPRMNGMatterCommissioningAdaptor", () => {
      const mockAdapter: ESPRMNGMatterCommissioningAdaptorInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(),
        postMessage: jest.fn(),
      };

      ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor = mockAdapter;
      expect(ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor).toBe(mockAdapter);
    });
  });

  describe("configure()", () => {
    test("should configure matterVendorId and commissioning adaptor and call super.configure", () => {
      const { ESPRMNGBase } = require("@espressif/rmng-base-sdk");

      const mockAdapter: ESPRMNGMatterCommissioningAdaptorInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(),
        postMessage: jest.fn(),
      };

      const config = {
        baseUrl: "https://api.rmng.example.com",
        awsRegion: "us-east-1",
        userPoolId: "pool",
        userClientId: "client",
        identityId: "identity",
        iotEndpoint: "iot.example.com",
        matterVendorId: "0x131B",
        matterCommissioningAdaptor: mockAdapter,
      } as any;

      ESPRMNGMatterBase.configure(config);

      expect(ESPRMNGMatterBase.matterVendorId).toBe("0x131B");
      expect(ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor).toBe(mockAdapter);
      expect(ESPRMNGBase.configure).toHaveBeenCalledWith(config);
    });

    test("should extend ESPRMNGBase", () => {
      const { ESPRMNGBase } = require("@espressif/rmng-base-sdk");
      expect(ESPRMNGMatterBase.prototype).toBeInstanceOf(ESPRMNGBase);
    });

    test("should accept deprecated matterAdapter config key", () => {
      const mockAdapter: ESPRMNGMatterCommissioningAdaptorInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(),
        postMessage: jest.fn(),
      };

      ESPRMNGMatterBase.configure({
        baseUrl: "https://api.rmng.example.com",
        awsRegion: "us-east-1",
        userPoolId: "pool",
        userClientId: "client",
        matterVendorId: "0x131B",
        matterAdapter: mockAdapter,
      } as any);

      expect(ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor).toBe(mockAdapter);
    });

    test("should throw when matterVendorId is missing or empty", () => {
      const baseConfig: any = {
        baseUrl: "https://api.rmng.example.com",
        awsRegion: "us-east-1",
        userPoolId: "pool",
        userClientId: "client",
      };

      expect(() =>
        ESPRMNGMatterBase.configure({ ...baseConfig, matterVendorId: "" })
      ).toThrow();

      expect(() =>
        // @ts-expect-error testing runtime validation
        ESPRMNGMatterBase.configure({ ...baseConfig })
      ).toThrow();
    });
  });

  describe("requireMatterCommissioningAdaptor()", () => {
    test("should throw when adaptor is not configured", () => {
      ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor = null;
      expect(() => ESPRMNGMatterBase.requireMatterCommissioningAdaptor()).toThrow();
    });

    test("should not throw when adaptor is configured with generateCSR", () => {
      const mockAdapter: ESPRMNGMatterCommissioningAdaptorInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(),
        postMessage: jest.fn(),
      };
      ESPRMNGMatterBase.ESPRMNGMatterCommissioningAdaptor = mockAdapter;

      expect(() => ESPRMNGMatterBase.requireMatterCommissioningAdaptor()).not.toThrow();
    });
  });
});
