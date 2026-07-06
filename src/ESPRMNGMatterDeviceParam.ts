/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPAPIResponse } from "@espressif/rmng-base-sdk";
import { ESPRMNGDeviceParam, ESPRMNGNode } from "@espressif/rmng-base-sdk";
import type { ClusterParamResolver } from "./config/cluster.types";
import type { MatterDeviceParamFields } from "./services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/MatterParamCommon";
import {
  getMatterDeviceParamValue,
  setMatterDeviceParamValue,
} from "./utils/helpers/matterDeviceParamControl";

/**
 * Matter cluster parameter — extends {@link ESPRMNGDeviceParam} with endpoint/cluster metadata.
 */
export class ESPRMNGMatterDeviceParam
  extends ESPRMNGDeviceParam
  implements MatterDeviceParamFields
{
  clusterId?: number;
  clusterType?: MatterDeviceParamFields["clusterType"];
  endpointId?: number;
  matterAttributeId?: number;
  writeAsCommand?: boolean;
  matterCommandId?: number;
  labels?: Record<string, string>;
  rawModes?: Record<string, number>;
  resolver?: ClusterParamResolver;

  constructor(
    data: ConstructorParameters<typeof ESPRMNGDeviceParam>[0] &
      Partial<MatterDeviceParamFields>,
    nodeRef: WeakRef<ESPRMNGNode>
  ) {
    super(data, nodeRef);

    this.clusterId = data.clusterId;
    this.clusterType = data.clusterType;
    this.endpointId = data.endpointId;
    this.matterAttributeId = data.matterAttributeId;
    this.writeAsCommand = data.writeAsCommand;
    this.matterCommandId = data.matterCommandId;
    this.labels = data.labels;
    this.rawModes = data.rawModes;
    this.resolver = data.resolver;
  }

  override setValue(value: unknown): Promise<ESPAPIResponse> {
    return setMatterDeviceParamValue(this, value);
  }

  getValue(): Promise<ESPRMNGMatterDeviceParam> {
    return getMatterDeviceParamValue(this);
  }
}
