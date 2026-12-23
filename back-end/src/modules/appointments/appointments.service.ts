import { env } from '../../config/env.js';
import {
  extractPhoneDigits,
  isPhoneLikeSearchTerm,
  normalizePhone,
} from '../../shared/contact/phone-normalizer.js';
import {
  addMinutes,
  formatInstantInTimeZone,
  getZonedDayBoundsUtc,
  hasAnyIntervalOverlap,
  zonedDateTimeToUtc,
} from '../../shared/date/time-slot.js';
import { AppError } from '../../shared/errors/app-error.js';
import {
  appointmentIdParamsSchema,
  cancelAppointmentByLookupBodySchema,
  createAppointmentBodySchema,
  listAppointmentsQuerySchema,
  listMyAppointmentsFilterSchema,
} from './appointments.schema.js';
import {
  APPOINTMENT_STATUS,
  type AppointmentActor,
  type AppointmentRecord,
  type AppointmentsRepository,
  type AppointmentsServiceOptions,
  type CancelAppointmentByLookupInput,
  type CreateAppointmentInput,
  type ListAppointmentsQueryInput,
  type ListMyAppointmentsFilter,
} from './appointments.types.js';

/**
 * Regra formal de propriedade (Seção 7.3 do PRD 2):
 * Um agendamento pertence ao usuário autenticado se `customerId === user.id`
 * ou `(customerId === null && customerPhone === user.phone)`.
 */
export function isAppointmentOwnedByUser(
  appointment: Pick<AppointmentRecord, 'customerId' | 'customerPhone'>,
  user: Pick<AppointmentActor, 'id' | 'phone'>,
): boolean {
  if (appointment.customerId === user.id) {
    return true;
  }

  const normalizedUserPhone = extractPhoneDigits(user.phone);

  return (
    appointment.customerId === null &&
    normalizedUserPhone.length > 0 &&
    appointment.customerPhone === normalizedUserPhone
  );
}

function matchesCustomerFilter(
  appointment: AppointmentRecord,
  rawCustomerTerm: string,
): boolean {
  const normalizedLowerTerm = rawCustomerTerm.trim().toLocaleLowerCase('pt-BR');

  if (normalizedLowerTerm.length === 0) {
    return true;
  }

  const nameMatches = appointment.customerName
    .toLocaleLowerCase('pt-BR')
    .includes(normalizedLowerTerm);

  if (nameMatches) {
    return true;
  }

  const emailMatches =
    appointment.customerEmail !== null &&
    appointment.customerEmail.toLocaleLowerCase('pt-BR').includes(normalizedLowerTerm);

  if (emailMatches) {
    return true;
  }

  if (!isPhoneLikeSearchTerm(rawCustomerTerm)) {
    return false;
  }

  const searchDigits = extractPhoneDigits(rawCustomerTerm);
  return searchDigits.length > 0 && appointment.customerPhone.includes(searchDigits);
}

export class AppointmentsService {
  private readonly timeZone: string;
  private readonly nowProvider: () => Date;

  constructor(
    private readonly appointmentsRepository: AppointmentsRepository,
    options: AppointmentsServiceOptions = {},
  ) {
    this.timeZone = options.timeZone ?? env.BARBERSHOP_TIMEZONE;
    this.nowProvider = options.nowProvider ?? (() => new Date());
  }

  public async createAppointment(
    input: CreateAppointmentInput,
    actor: AppointmentActor,
  ): Promise<AppointmentRecord> {
    const parsed = createAppointmentBodySchema.safeParse(input);

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('INVALID_APPOINTMENT_DATA', message);
    }

    const normalizedPhone = normalizePhone(parsed.data.customerPhone);
    const startAt = new Date(parsed.data.startAt);
    const customerId = actor.role === 'CUSTOMER' ? actor.id : null;

    return this.appointmentsRepository.executeInTransaction(async (tx) => {
      const service = await tx.findServiceById(parsed.data.serviceId);

      if (!service) {
        throw AppError.notFound('SERVICE_NOT_FOUND', 'Serviço não encontrado.');
      }

      if (!service.isActive) {
        throw AppError.unprocessableEntity(
          'SERVICE_INACTIVE',
          'O serviço selecionado está inativo e não aceita novos agendamentos.',
        );
      }

      const now = this.nowProvider();
      if (startAt.getTime() <= now.getTime()) {
        throw AppError.unprocessableEntity(
          'APPOINTMENT_IN_PAST',
          'Não é permitido criar agendamentos em datas ou horários passados.',
        );
      }

      const endAt = addMinutes(startAt, service.durationMinutes);
      this.ensureWithinBusinessHours(
        startAt,
        endAt,
        await tx.findBusinessHoursByDayOfWeek(
          formatInstantInTimeZone(startAt, this.timeZone).dayOfWeek,
        ),
      );

      const candidateInterval = { startAt, endAt };
      const existingIntervals =
        await tx.findScheduledIntervalsInRange(candidateInterval);

      if (hasAnyIntervalOverlap(candidateInterval, existingIntervals)) {
        throw AppError.conflict(
          'APPOINTMENT_CONFLICT',
          'O horário selecionado não está mais disponível.',
        );
      }

      return tx.createAppointment({
        serviceId: service.id,
        customerId,
        customerName: parsed.data.customerName,
        customerPhone: normalizedPhone,
        customerEmail: parsed.data.customerEmail,
        startAt,
        endAt,
      });
    });
  }

  public async listMyAppointments(
    actor: AppointmentActor,
    filter: ListMyAppointmentsFilter = {},
  ): Promise<AppointmentRecord[]> {
    const parsedFilter = listMyAppointmentsFilterSchema.safeParse(filter);

    if (!parsedFilter.success) {
      const message = parsedFilter.error.issues
        .map((issue) => issue.message)
        .join('; ');
      throw AppError.badRequest('INVALID_APPOINTMENTS_QUERY', message);
    }

    const { includeHistory } = parsedFilter.data;
    const appointments = await this.appointmentsRepository.findOwnedByUser({
      userId: actor.id,
      userPhone: extractPhoneDigits(actor.phone),
      includeHistory,
      now: this.nowProvider(),
    });

    return [...appointments].sort((first, second) =>
      includeHistory
        ? second.startAt.getTime() - first.startAt.getTime()
        : first.startAt.getTime() - second.startAt.getTime(),
    );
  }

  public async listFutureAppointments(
    query: ListAppointmentsQueryInput = {},
  ): Promise<AppointmentRecord[]> {
    const parsed = listAppointmentsQuerySchema.safeParse(query);

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('INVALID_APPOINTMENTS_QUERY', message);
    }

    const now = this.nowProvider();
    const { date, customer } = parsed.data;

    let startFrom = now;
    let startBefore: Date | undefined;

    if (date !== undefined) {
      const dayBounds = getZonedDayBoundsUtc(date, this.timeZone);
      startFrom =
        dayBounds.startAt.getTime() > now.getTime() ? dayBounds.startAt : now;
      startBefore = dayBounds.endAt;
    }

    const appointments = await this.appointmentsRepository.findFutureScheduled({
      startFrom,
      startBefore,
    });

    const sorted = [...appointments].sort(
      (first, second) => first.startAt.getTime() - second.startAt.getTime(),
    );

    if (customer === undefined) {
      return sorted;
    }

    return sorted.filter((appointment) => matchesCustomerFilter(appointment, customer));
  }

  public async cancelAppointmentById(
    id: string,
    actor: AppointmentActor,
  ): Promise<AppointmentRecord> {
    const parsed = appointmentIdParamsSchema.safeParse({ id });

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('INVALID_APPOINTMENT_ID', message);
    }

    const existing = await this.appointmentsRepository.findById(parsed.data.id);

    if (!existing) {
      throw AppError.notFound('APPOINTMENT_NOT_FOUND', 'Agendamento não encontrado.');
    }

    this.ensureActorCanCancelAppointment(existing, actor);

    if (existing.status === APPOINTMENT_STATUS.CANCELLED) {
      throw AppError.conflict(
        'APPOINTMENT_ALREADY_CANCELLED',
        'Este agendamento já foi cancelado.',
      );
    }

    return this.appointmentsRepository.markAsCancelled(
      existing.id,
      this.nowProvider(),
    );
  }

  public async cancelAppointmentByLookup(
    input: CancelAppointmentByLookupInput,
    actor: AppointmentActor,
  ): Promise<AppointmentRecord> {
    const parsed = cancelAppointmentByLookupBodySchema.safeParse(input);

    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => issue.message).join('; ');
      throw AppError.badRequest('INVALID_CANCEL_LOOKUP_DATA', message);
    }

    const normalizedPhone = normalizePhone(parsed.data.customerPhone);
    const targetStartAt =
      parsed.data.startAt !== undefined
        ? new Date(parsed.data.startAt)
        : zonedDateTimeToUtc(
            parsed.data.date as string,
            parsed.data.time as string,
            this.timeZone,
          );

    const matchingAppointments =
      await this.appointmentsRepository.findByPhoneAndStartAt(
        normalizedPhone,
        targetStartAt,
      );

    if (matchingAppointments.length === 0) {
      throw AppError.notFound(
        'APPOINTMENT_NOT_FOUND',
        'Nenhum agendamento encontrado para o telefone e data/hora informados.',
      );
    }

    const activeAppointment = matchingAppointments.find(
      (appointment) => appointment.status === APPOINTMENT_STATUS.SCHEDULED,
    );

    if (!activeAppointment) {
      if (
        actor.role === 'CUSTOMER' &&
        !matchingAppointments.some((appointment) =>
          isAppointmentOwnedByUser(appointment, actor),
        )
      ) {
        throw AppError.forbidden(
          'FORBIDDEN',
          'Você não possui permissão para cancelar o agendamento de outro cliente.',
        );
      }

      throw AppError.conflict(
        'APPOINTMENT_ALREADY_CANCELLED',
        'Este agendamento já foi cancelado.',
      );
    }

    this.ensureActorCanCancelAppointment(activeAppointment, actor);

    return this.appointmentsRepository.markAsCancelled(
      activeAppointment.id,
      this.nowProvider(),
    );
  }

  private ensureActorCanCancelAppointment(
    appointment: Pick<AppointmentRecord, 'customerId' | 'customerPhone'>,
    actor: AppointmentActor,
  ): void {
    if (actor.role !== 'CUSTOMER') {
      return;
    }

    if (!isAppointmentOwnedByUser(appointment, actor)) {
      throw AppError.forbidden(
        'FORBIDDEN',
        'Você não possui permissão para cancelar o agendamento de outro cliente.',
      );
    }
  }

  private ensureWithinBusinessHours(
    startAt: Date,
    endAt: Date,
    businessHours: {
      isOpen: boolean;
      openTime: string;
      closeTime: string;
    } | null,
  ): void {
    if (!businessHours || !businessHours.isOpen) {
      throw AppError.unprocessableEntity(
        'OUTSIDE_BUSINESS_HOURS',
        'A barbearia encontra-se fechada no dia selecionado.',
      );
    }

    const zonedStart = formatInstantInTimeZone(startAt, this.timeZone);
    const openAt = zonedDateTimeToUtc(
      zonedStart.date,
      businessHours.openTime,
      this.timeZone,
    );
    const closeAt = zonedDateTimeToUtc(
      zonedStart.date,
      businessHours.closeTime,
      this.timeZone,
    );

    if (
      startAt.getTime() < openAt.getTime() ||
      endAt.getTime() > closeAt.getTime()
    ) {
      throw AppError.unprocessableEntity(
        'OUTSIDE_BUSINESS_HOURS',
        'O agendamento (incluindo a duração total do serviço) deve estar integralmente dentro do horário de funcionamento.',
      );
    }
  }
}
