/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoMatterBase } from "../src/ESPRMNeoMatterBase";
import type { ESPRMNeoMatterCommissioningAdaptorInterface } from "../src/types/io/input";

jest.mock("@espressif/rainmaker-neo-base-sdk", () => {
  const actual = jest.requireActual("@espressif/rainmaker-neo-base-sdk");
  return {
    ...actual,
    ESPRMNeoBase: class MockESPRMNeoBase extends actual.ESPRMNeoBase {
      static configure = jest.fn();
      static init = jest.fn((config: unknown) => {
        MockESPRMNeoBase.configure(config);
      });
    },
  };
});

describe("[Unit Test]: ESPRMNeoMatterBase", () => {
  let originalAdapter:
    | ESPRMNeoMatterCommissioningAdaptorInterface
    | null
    | undefined;
  let originalVendorId: string | undefined;

  beforeEach(() => {
    originalAdapter = ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor;
    originalVendorId = ESPRMNeoMatterBase.matterVendorId;
  });

  afterEach(() => {
    ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor = originalAdapter;
    if (originalVendorId !== undefined) {
      ESPRMNeoMatterBase.matterVendorId = originalVendorId;
    }
  });

  describe("Static properties", () => {
    test("should expose ESPRMNeoMatterCommissioningAdaptor and matterVendorId", () => {
      expect("ESPRMNeoMatterCommissioningAdaptor" in ESPRMNeoMatterBase).toBe(
        true
      );
      expect("matterVendorId" in ESPRMNeoMatterBase).toBe(true);
    });

    test("should allow setting matterVendorId", () => {
      ESPRMNeoMatterBase.matterVendorId = "0x1234";
      expect(ESPRMNeoMatterBase.matterVendorId).toBe("0x1234");
    });

    test("should allow setting ESPRMNeoMatterCommissioningAdaptor", () => {
      const mockAdapter: ESPRMNeoMatterCommissioningAdaptorInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(),
        postMessage: jest.fn(),
      };

      ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor = mockAdapter;
      expect(ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor).toBe(
        mockAdapter
      );
    });
  });

  describe("configure()", () => {
    test("should configure matterVendorId and commissioning adaptor and call super.configure", () => {
      const { ESPRMNeoBase } = require("@espressif/rainmaker-neo-base-sdk");

      const mockAdapter: ESPRMNeoMatterCommissioningAdaptorInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(),
        postMessage: jest.fn(),
      };

      const config = {
        baseUrl: "https://api.rmneo.example.com",
        awsRegion: "us-east-1",
        userPoolId: "pool",
        userClientId: "client",
        identityId: "identity",
        iotEndpoint: "iot.example.com",
        matterVendorId: "0x131B",
        matterCommissioningAdaptor: mockAdapter,
      } as any;

      ESPRMNeoMatterBase.configure(config);

      expect(ESPRMNeoMatterBase.matterVendorId).toBe("0x131B");
      expect(ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor).toBe(
        mockAdapter
      );
      expect(ESPRMNeoBase.configure).toHaveBeenCalledWith(config);
    });

    test("should extend ESPRMNeoBase", () => {
      const { ESPRMNeoBase } = require("@espressif/rainmaker-neo-base-sdk");
      expect(ESPRMNeoMatterBase.prototype).toBeInstanceOf(ESPRMNeoBase);
    });

    test("should accept deprecated matterAdapter config key", () => {
      const mockAdapter: ESPRMNeoMatterCommissioningAdaptorInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(),
        postMessage: jest.fn(),
      };

      ESPRMNeoMatterBase.configure({
        baseUrl: "https://api.rmneo.example.com",
        awsRegion: "us-east-1",
        userPoolId: "pool",
        userClientId: "client",
        matterVendorId: "0x131B",
        matterAdapter: mockAdapter,
      } as any);

      expect(ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor).toBe(
        mockAdapter
      );
    });

    test("should throw when matterVendorId is missing or empty", () => {
      const baseConfig: any = {
        baseUrl: "https://api.rmneo.example.com",
        awsRegion: "us-east-1",
        userPoolId: "pool",
        userClientId: "client",
      };

      expect(() =>
        ESPRMNeoMatterBase.configure({ ...baseConfig, matterVendorId: "" })
      ).toThrow();

      expect(() => ESPRMNeoMatterBase.configure({ ...baseConfig })).toThrow();
    });
  });

  describe("requireMatterCommissioningAdaptor()", () => {
    test("should throw when adaptor is not configured", () => {
      ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor = null;
      expect(() =>
        ESPRMNeoMatterBase.requireMatterCommissioningAdaptor()
      ).toThrow();
    });

    test("should not throw when adaptor is configured with generateCSR", () => {
      const mockAdapter: ESPRMNeoMatterCommissioningAdaptorInterface = {
        generateCSR: jest.fn(),
        startEcosystemCommissioning: jest.fn(),
        postMessage: jest.fn(),
      };
      ESPRMNeoMatterBase.ESPRMNeoMatterCommissioningAdaptor = mockAdapter;

      expect(() =>
        ESPRMNeoMatterBase.requireMatterCommissioningAdaptor()
      ).not.toThrow();
    });
  });
});
