/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Logger,
  type ESPAPIResponse,
  type ESPTransportInterface,
} from "@espressif/rmng-base-sdk";
import { ESPRMNGMatterBase } from "../../ESPRMNGMatterBase";
import {
  MatterLocalTransportMessages,
  MatterLocalTransportStatus,
  MATTER_LOCAL_TRANSPORT_DEFAULT_ENDPOINT,
} from "../../utils/constants";
import {
  executeClusterCommandForParam,
  readDeviceParamsFromAdapter,
} from "../../utils/helpers/matterLocalTransport";

const logger = new Logger("ESPRMNGMatterLocalTransport");

/**
 * Matter local transport for RMNG that implements the base SDK's ESPTransportInterface.
 *
 * This mirrors the ESPRMNGMatterLocalTransport in the Rainmaker Matter SDK and allows
 * apps to register a `matter_local` transport that translates RMNG-style param
 * operations into Matter cluster commands via the configured Matter control adapter.
 *
 * Example payload mapping:
 * - { "Light": { "Power": true } } → OnOff cluster on() / off()
 * - { "Light": { "Brightness": 50 } } → LevelControl cluster setLevel()
 */
export class ESPRMNGMatterLocalTransport implements ESPTransportInterface {
  /** Matter Node ID (hex string). */
  private matterNodeId: string;

  /** Default endpoint ID for cluster operations. */
  private endpoint: number;

  /**
   * Creates an instance of ESPRMNGMatterLocalTransport.
   *
   * @param matterNodeId - The Matter Node ID (hex string)
   * @param endpoint - The endpoint ID (defaults to 1)
   */
  constructor(
    matterNodeId: string,
    endpoint: number = MATTER_LOCAL_TRANSPORT_DEFAULT_ENDPOINT
  ) {
    this.matterNodeId = matterNodeId;
    this.endpoint = endpoint;
  }

  /**
   * Sets parameter values on the Matter device.
   *
   * Translates RMNG-style param payload to Matter cluster commands using the
   * configured Matter control adapter on ESPRMNGMatterBase.
   *
   * @param payload - The payload containing parameters to set.
   *   Format: { "deviceName": { "paramName": value } }
   * @returns A promise that resolves to an ESPAPIResponse.
   */
  async setDeviceParam(
    payload: Record<string, any>
  ): Promise<ESPAPIResponse> {
    logger.debug("setDeviceParam called", {
      matterNodeId: this.matterNodeId,
      endpoint: this.endpoint,
      deviceCount: Object.keys(payload).length,
    });

    const adapter = ESPRMNGMatterBase.ESPRMNGMatterControlAdapter;
    if (!adapter) {
      logger.warn(
        "setDeviceParam: Matter control adapter not configured"
      );
      return {
        status: MatterLocalTransportStatus.FAILURE,
        description: MatterLocalTransportMessages.ADAPTER_NOT_CONFIGURED,
      };
    }

    try {
      for (const deviceName of Object.keys(payload)) {
        const deviceParams = payload[deviceName];

        for (const paramName of Object.keys(deviceParams)) {
          const value = deviceParams[paramName];

          const result = await executeClusterCommandForParam(
            paramName,
            value,
            adapter,
            this.matterNodeId,
            this.endpoint
          );

          if (!result.success) {
            logger.error("setDeviceParam failed: cluster command failed", {
              paramName,
              error: result.error,
            });
            return {
              status: MatterLocalTransportStatus.FAILURE,
              description:
                result.error || MatterLocalTransportMessages.CLUSTER_COMMAND_FAILED,
            };
          }
        }
      }

      logger.debug("setDeviceParam completed");
      return {
        status: MatterLocalTransportStatus.SUCCESS,
        description: MatterLocalTransportMessages.PARAMS_SET_SUCCESS,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);
      logger.error("setDeviceParam failed", { error: message });
      return {
        status: MatterLocalTransportStatus.FAILURE,
        description: message,
      };
    }
  }

  /**
   * Reads a basic set of parameters from the Matter device.
   *
   * This provides a minimal mapping for common light parameters (Power, Brightness).
   *
   * @param _payload - Unused for now (kept for interface compatibility).
   * @returns A promise that resolves to a param map.
   */
  async getDeviceParams(
    _payload: Record<string, any>
  ): Promise<Record<string, any>> {
    logger.debug("getDeviceParams called", {
      matterNodeId: this.matterNodeId,
      endpoint: this.endpoint,
    });

    const adapter = ESPRMNGMatterBase.ESPRMNGMatterControlAdapter;
    if (!adapter) {
      logger.warn(
        "getDeviceParams: Matter control adapter not configured, returning empty"
      );
      return {};
    }

    try {
      const result = await readDeviceParamsFromAdapter(
        adapter,
        this.matterNodeId,
        this.endpoint
      );
      logger.debug("getDeviceParams completed", {
        paramCount: Object.keys(result).length,
      });
      return result as Record<string, any>;
    } catch {
      logger.warn(
        "getDeviceParams: read failed, returning partial result",
        { paramCount: 0 }
      );
      return {};
    }
  }
}
