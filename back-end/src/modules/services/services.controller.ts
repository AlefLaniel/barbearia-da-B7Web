import type { FastifyReply, FastifyRequest } from 'fastify';
import { HTTP_STATUS } from '../../shared/errors/app-error.js';
import type { ServicesService } from './services.service.js';
import type {
  CreateServiceInput,
  ServiceRecord,
  ServiceResponseDto,
  UpdateServiceInput,
} from './services.types.js';

function toServiceResponseDto(service: ServiceRecord): ServiceResponseDto {
  return {
    id: service.id,
    name: service.name,
    durationMinutes: service.durationMinutes,
    priceInCents: service.priceInCents,
    description: service.description,
    isActive: service.isActive,
    createdAt: service.createdAt.toISOString(),
    updatedAt: service.updatedAt.toISOString(),
  };
}

export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  public list = async (
    request: FastifyRequest<{ Querystring: { includeInactive: boolean } }>,
    reply: FastifyReply,
  ): Promise<ServiceResponseDto[]> => {
    const services = await this.servicesService.listServices({
      includeInactive: request.query.includeInactive,
    });

    reply.status(HTTP_STATUS.OK);
    return services.map(toServiceResponseDto);
  };

  public create = async (
    request: FastifyRequest<{ Body: CreateServiceInput }>,
    reply: FastifyReply,
  ): Promise<ServiceResponseDto> => {
    const createdService = await this.servicesService.createService(request.body);

    reply.status(HTTP_STATUS.CREATED);
    return toServiceResponseDto(createdService);
  };

  public update = async (
    request: FastifyRequest<{
      Params: { id: string };
      Body: UpdateServiceInput;
    }>,
    reply: FastifyReply,
  ): Promise<ServiceResponseDto> => {
    const updatedService = await this.servicesService.updateService(
      request.params.id,
      request.body,
    );

    reply.status(HTTP_STATUS.OK);
    return toServiceResponseDto(updatedService);
  };

  public deactivate = async (
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ): Promise<ServiceResponseDto> => {
    const deactivatedService = await this.servicesService.deactivateService(
      request.params.id,
    );

    reply.status(HTTP_STATUS.OK);
    return toServiceResponseDto(deactivatedService);
  };

  public activate = async (
    request: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ): Promise<ServiceResponseDto> => {
    const activatedService = await this.servicesService.activateService(
      request.params.id,
    );

    reply.status(HTTP_STATUS.OK);
    return toServiceResponseDto(activatedService);
  };
}
