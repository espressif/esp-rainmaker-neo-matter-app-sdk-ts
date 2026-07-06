/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ESPRMNGServiceParamInterface } from "@espressif/rmng-base-sdk";
import {
  MatterClusterSide,
  MatterParamDataType,
  MatterParamProperty,
  MatterTransformErrorCodes,
} from "../../../utils/constants";
import { failSafeBuildAll } from "../../../utils/transformErrorHandling";
import {
  clusterType,
  MatterDeviceParamFields,
  parseAttributeIds,
  parseHexId,
} from "./MatterParamCommon";

interface MatterMappedServiceParam
  extends ESPRMNGServiceParamInterface,
    MatterDeviceParamFields {
  clusterSide: MatterClusterSide;
  serviceName: string;
}

function clustersToServiceParams(
  clusters: Record<string, { attributes?: string[] | null }> | undefined,
  clusterSide: MatterClusterSide,
  endpointId: number,
  serviceName: string
): MatterMappedServiceParam[] {
  if (!clusters) {
    return [];
  }

  return failSafeBuildAll(
    MatterTransformErrorCodes.SERVICE_PARAM_TRANSFORM_FAILURE,
    Object.entries(clusters),
    ([clusterKey, clusterData]) => {
      const clusterId = parseHexId(clusterKey);
      if (clusterId === undefined) {
        return undefined;
      }

      const attributeIds = parseAttributeIds(clusterData?.attributes);
      const type = clusterType(clusterId, clusterSide);

      return {
        clusterSide,
        serviceName,
        id: "",
        type,
        dataType:
          attributeIds.length <= 1
            ? MatterParamDataType.JSON
            : MatterParamDataType.OBJECT,
        properties:
          clusterSide === MatterClusterSide.SERVER
            ? [MatterParamProperty.READ, MatterParamProperty.WRITE]
            : [MatterParamProperty.READ],
        serviceId: serviceName,
        value: undefined,
        clusterId,
        clusterType: clusterSide,
        endpointId,
      };
    },
    ([clusterKey]) => ({
      clusterKey,
      endpointId,
      serviceName,
      clusterSide,
    })
  );
}

export { MatterMappedServiceParam, clustersToServiceParams };
