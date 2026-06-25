/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNGNode, ESPRMNGService, ESPRMNGServiceParam } from "@espressif/rmng-base-sdk";
import type { ESPRMNGMatterMetadataInterface } from "../../../types/node/api";
import {
  MatterClusterSide,
  MatterMetadataServiceName,
  MatterMetadataServiceType,
  MatterTransformErrorCodes,
} from "../../../utils/constants";
import { failSafeBuild, failSafeBuildAll } from "../../../utils/transformErrorHandling";
import {
  MatterMappedServiceParam,
  clustersToServiceParams,
} from "./TransformServiceParam";
import type { MatterDeviceParamFields } from "./MatterParamCommon";

interface MatterMappedService {
  id: string;
  type: string;
  params?: MatterMappedServiceParam[];
}

function getRootEndpoint(
  matterMeta: ESPRMNGMatterMetadataInterface
): {
  clusters?: {
    servers?: Record<string, { attributes?: string[] | null }>;
    clients?: Record<string, { attributes?: string[] | null }>;
  };
} | undefined {
  return matterMeta.endpoints?.["0x0"] ?? matterMeta.endpoints?.["0"];
}

function buildESPRMNGMatterNodeService(
  matterMeta: ESPRMNGMatterMetadataInterface
): MatterMappedService | undefined {
  const rootEndpoint = getRootEndpoint(matterMeta);
  if (!rootEndpoint) {
    return undefined;
  }

  const serviceParams = [
    ...clustersToServiceParams(
      rootEndpoint.clusters?.servers,
      MatterClusterSide.SERVER,
      0,
      MatterMetadataServiceName
    ),
    ...clustersToServiceParams(
      rootEndpoint.clusters?.clients,
      MatterClusterSide.CLIENT,
      0,
      MatterMetadataServiceName
    ),
  ];

  if (serviceParams.length === 0) {
    return undefined;
  }

  return {
    id: MatterMetadataServiceName,
    type: MatterMetadataServiceType,
    params: serviceParams,
  };
}

function buildESPRMNGMatterNodeServices(
  matterMeta: ESPRMNGMatterMetadataInterface
): MatterMappedService[] {
  const service = failSafeBuild(
    MatterTransformErrorCodes.SERVICE_TRANSFORM_FAILURE,
    { deviceName: matterMeta.deviceName },
    () => buildESPRMNGMatterNodeService(matterMeta)
  );
  return service ? [service] : [];
}

function buildESPRMNGMatterNodeServiceInstance(
  node: ESPRMNGNode,
  service: MatterMappedService
): ESPRMNGService {
  const nodeRef = new WeakRef(node);
  const instance = new ESPRMNGService(
    {
      id: service.id,
      type: service.type,
      params: (service.params ?? []).map((param) => ({
        id: param.id || param.type,
        type: param.type,
        properties: param.properties,
        dataType: param.dataType,
        serviceId: service.id,
      })),
    },
    nodeRef
  );

  instance.params.forEach((param, index) => {
    const mapped = service.params?.[index];
    if (!mapped) return;
    const matterParam = param as ESPRMNGServiceParam & MatterDeviceParamFields;
    matterParam.clusterId = mapped.clusterId;
    matterParam.clusterType = mapped.clusterType;
    matterParam.endpointId = mapped.endpointId;
    matterParam.matterAttributeId = mapped.matterAttributeId;
  });

  return instance;
}

function transformMatterNodeServices(
  node: ESPRMNGNode,
  matterMeta?: ESPRMNGMatterMetadataInterface,
  registryServices?: MatterMappedService[],
): void {
  const services =
    registryServices ?? buildESPRMNGMatterNodeServices(matterMeta ?? {});
  if (services.length === 0) {
    return;
  }

  node.services = failSafeBuildAll(
    MatterTransformErrorCodes.SERVICE_TRANSFORM_FAILURE,
    services,
    (service) => buildESPRMNGMatterNodeServiceInstance(node, service),
    (service) => ({ serviceId: service.id, serviceType: service.type })
  );
}

export {
  MatterMappedService,
  buildESPRMNGMatterNodeService,
  buildESPRMNGMatterNodeServices,
  transformMatterNodeServices,
};
