/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGMatterClusterId } from "../../types/ESPRMNGMatterNode";

/**
 * Result of a Matter control operation (e.g. turn on/off, set level).
 */
interface ESPRMNGMatterControlResult {
  /** Whether the operation succeeded. */
  success: boolean;
  /** Error message when success is false. */
  error?: string;
  /** Optional additional response data. */
  data?: Record<string, any>;
}

/**
 * Result of reading a Matter attribute; extends control result with the read value.
 */
interface ESPRMNGMatterAttributeReadResult extends ESPRMNGMatterControlResult {
  /** The attribute value when the read succeeded. */
  value?: any;
}

/**
 * Matter control adapter for local cluster commands.
 * Same shape as Rainmaker Matter SDK so apps can use one native implementation.
 */
interface ESPRMNGMatterControlAdapterInterface {
  /**
   * Turns the device on at the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @returns Result of the operation
   */
  turnOn(matterNodeId: string, endpoint: number): Promise<ESPRMNGMatterControlResult>;

  /**
   * Turns the device off at the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @returns Result of the operation
   */
  turnOff(matterNodeId: string, endpoint: number): Promise<ESPRMNGMatterControlResult>;

  /**
   * Toggles the on/off state at the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @returns Result of the operation
   */
  toggle(matterNodeId: string, endpoint: number): Promise<ESPRMNGMatterControlResult>;

  /**
   * Reads the current on/off state at the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @returns Result containing the on/off attribute value
   */
  getOnOffState(
    matterNodeId: string,
    endpoint: number
  ): Promise<ESPRMNGMatterAttributeReadResult>;

  /**
   * Sets the level (e.g. brightness) at the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @param level - Level value (typically 0–254)
   * @param transitionTime - Optional transition time in seconds
   * @returns Result of the operation
   */
  setLevel(
    matterNodeId: string,
    endpoint: number,
    level: number,
    transitionTime?: number
  ): Promise<ESPRMNGMatterControlResult>;

  /**
   * Reads the current level at the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @returns Result containing the level attribute value
   */
  getLevel(
    matterNodeId: string,
    endpoint: number
  ): Promise<ESPRMNGMatterAttributeReadResult>;

  /**
   * Sets hue and saturation for color-capable endpoints.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @param hue - Hue value (0–254)
   * @param saturation - Saturation value (0–254)
   * @param transitionTime - Optional transition time in seconds
   * @returns Result of the operation
   */
  setHueSaturation(
    matterNodeId: string,
    endpoint: number,
    hue: number,
    saturation: number,
    transitionTime?: number
  ): Promise<ESPRMNGMatterControlResult>;

  /**
   * Sets color temperature in mireds at the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @param colorTemperatureMireds - Color temperature in mireds
   * @param transitionTime - Optional transition time in seconds
   * @returns Result of the operation
   */
  setColorTemperature(
    matterNodeId: string,
    endpoint: number,
    colorTemperatureMireds: number,
    transitionTime?: number
  ): Promise<ESPRMNGMatterControlResult>;

  /**
   * Reads the current color state (level, hue, saturation, etc.) at the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @returns Result containing the color-related attribute values
   */
  getColorState(
    matterNodeId: string,
    endpoint: number
  ): Promise<ESPRMNGMatterAttributeReadResult>;

  /**
   * Reads a specific attribute from a cluster at the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @param clusterId - Cluster ID (Matter standard or custom)
   * @param attributeId - Attribute ID within the cluster
   * @returns Result containing the attribute value
   */
  readAttribute(
    matterNodeId: string,
    endpoint: number,
    clusterId: ESPRMNGMatterClusterId | number,
    attributeId: number
  ): Promise<ESPRMNGMatterAttributeReadResult>;

  /**
   * Writes a value to a specific attribute in a cluster at the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @param clusterId - Cluster ID (Matter standard or custom)
   * @param attributeId - Attribute ID within the cluster
   * @param value - Value to write
   * @returns Result of the operation
   */
  writeAttribute(
    matterNodeId: string,
    endpoint: number,
    clusterId: ESPRMNGMatterClusterId | number,
    attributeId: number,
    value: any
  ): Promise<ESPRMNGMatterControlResult>;

  /**
   * Invokes a command on a cluster at the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @param clusterId - Cluster ID (Matter standard or custom)
   * @param commandId - Command ID within the cluster
   * @param payload - Optional command arguments
   * @returns Result of the operation
   */
  invokeCommand(
    matterNodeId: string,
    endpoint: number,
    clusterId: ESPRMNGMatterClusterId | number,
    commandId: number,
    payload?: Record<string, any>
  ): Promise<ESPRMNGMatterControlResult>;

  /**
   * Checks whether the Matter node is currently connected.
   * @param matterNodeId - Matter node identifier
   * @returns True if connected, false otherwise
   */
  isConnected(matterNodeId: string): Promise<boolean>;

  /**
   * Initiates connection to the Matter node.
   * @param matterNodeId - Matter node identifier
   * @returns Result of the connection attempt
   */
  connect(matterNodeId: string): Promise<ESPRMNGMatterControlResult>;

  /**
   * Subscribes to light-related attribute updates for the given endpoint.
   * @param matterNodeId - Matter node identifier
   * @param endpoint - Endpoint number
   * @returns Result of the operation
   */
  subscribeToLightAttributes(
    matterNodeId: string,
    endpoint: number
  ): Promise<ESPRMNGMatterControlResult>;

  /**
   * Unsubscribes from all subscriptions for the given Matter node.
   * @param matterNodeId - Matter node identifier
   * @returns Result of the operation
   */
  unsubscribeFromDevice(matterNodeId: string): Promise<ESPRMNGMatterControlResult>;

  /**
   * Registers a callback for attribute update events from the given Matter node.
   * @param matterNodeId - Matter node identifier
   * @param callback - Called when an attribute update is received; receives paramName and value
   * @returns Unsubscribe function to remove the listener
   */
  onAttributeUpdate(
    matterNodeId: string,
    callback: (event: { paramName: string; value: any }) => void
  ): () => void;
}

export {
  ESPRMNGMatterControlAdapterInterface,
  ESPRMNGMatterControlResult,
  ESPRMNGMatterAttributeReadResult,
};
