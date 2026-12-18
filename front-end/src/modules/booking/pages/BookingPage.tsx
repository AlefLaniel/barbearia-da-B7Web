import { CalendarCheck } from 'lucide-react';
import { useState } from 'react';
import {
  getUserFacingErrorMessage,
  isApiClientError,
} from '../../../infra/http/api-client';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';
import { toIsoDateString } from '../../../shared/formatters/datetime-formatter';
import { APPOINTMENT_CONFLICT_CODE } from '../booking.api';
import type { CustomerDetailsFormValues } from '../booking.schema';
import type { Appointment, AvailabilitySlot } from '../booking.types';
import { BookingConfirmation } from '../components/BookingConfirmation';
import { BookingDatePicker } from '../components/BookingDatePicker';
import { BookingStep } from '../components/BookingStep';
import { CustomerDetailsForm } from '../components/CustomerDetailsForm';
import { ServiceSelector } from '../components/ServiceSelector';
import { TimeSlotGrid } from '../components/TimeSlotGrid';
import {
  useActiveServices,
  useCreateAppointment,
  useDayAvailability,
} from '../hooks/useBookingQueries';

interface SubmitFeedback {
  title: string;
  message: string;
}

function buildSubmitFeedback(error: unknown): SubmitFeedback {
  if (isApiClientError(error) && error.code === APPOINTMENT_CONFLICT_CODE) {
    return {
      title: 'Horário acabou de ser ocupado',
      message: 'Outra pessoa reservou este horário. A grade foi atualizada; escolha um novo horário.',
    };
  }
  return { title: 'Não foi possível confirmar', message: getUserFacingErrorMessage(error) };
}

export function BookingPage() {
  const today = toIsoDateString(new Date());
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(today);
  const [selectedSlot, setSelectedSlot] = useState<AvailabilitySlot | null>(null);
  const [submitFeedback, setSubmitFeedback] = useState<SubmitFeedback | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] = useState<Appointment | null>(null);

  const servicesQuery = useActiveServices();
  const availabilityQuery = useDayAvailability(selectedDate, selectedServiceId);
  const createAppointment = useCreateAppointment();

  function handleServiceChange(serviceId: string) {
    setSelectedServiceId(serviceId);
    setSelectedSlot(null);
  }

  function handleDateChange(date: string) {
    setSelectedDate(date);
    setSelectedSlot(null);
  }

  function handleSubmit(values: CustomerDetailsFormValues) {
    if (!selectedServiceId || !selectedSlot) {
      return;
    }
    setSubmitFeedback(null);
    createAppointment.mutate(
      {
        serviceId: selectedServiceId,
        startAt: selectedSlot.startAt,
        customerName: values.customerName,
        customerPhone: values.customerPhone,
        customerEmail: values.customerEmail || null,
      },
      {
        onSuccess: setConfirmedAppointment,
        onError: (error) => {
          setSubmitFeedback(buildSubmitFeedback(error));
          setSelectedSlot(null);
        },
      },
    );
  }

  function handleNewBooking() {
    setConfirmedAppointment(null);
    setSelectedSlot(null);
    setSubmitFeedback(null);
    createAppointment.reset();
  }

  if (confirmedAppointment) {
    return <BookingConfirmation appointment={confirmedAppointment} onNewBooking={handleNewBooking} />;
  }

  const services = servicesQuery.data ?? [];

  return (
    <section aria-labelledby="booking-page-heading" className="space-y-6">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
          <CalendarCheck aria-hidden="true" className="h-3.5 w-3.5" />
          Área do Cliente
        </span>
        <h1 id="booking-page-heading" className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl">
          Agendar Horário
        </h1>
        <p className="max-w-2xl text-sm text-stone-600 sm:text-base">
          Escolha o serviço, a data e um horário livre. Depois, informe seus dados para confirmar.
        </p>
      </header>

      <BookingStep stepNumber={1} title="Escolha o serviço">
        {servicesQuery.isPending ? (
          <p role="status" className="text-sm text-stone-700">Carregando serviços...</p>
        ) : null}
        {servicesQuery.isError ? (
          <FeedbackBanner
            variant="error"
            title="Erro ao carregar serviços"
            message={getUserFacingErrorMessage(servicesQuery.error)}
          />
        ) : null}
        {servicesQuery.isSuccess && services.length === 0 ? (
          <FeedbackBanner variant="info" message="Nenhum serviço disponível para agendamento no momento." />
        ) : null}
        {services.length > 0 ? (
          <ServiceSelector
            services={services}
            selectedServiceId={selectedServiceId}
            onSelect={handleServiceChange}
          />
        ) : null}
      </BookingStep>

      <BookingStep stepNumber={2} title="Escolha a data e o horário">
        <BookingDatePicker value={selectedDate} minDate={today} onChange={handleDateChange} />
        {selectedServiceId ? (
          <TimeSlotGrid
            availability={availabilityQuery.data}
            isLoading={availabilityQuery.isFetching && !availabilityQuery.data}
            errorMessage={availabilityQuery.isError ? getUserFacingErrorMessage(availabilityQuery.error) : null}
            selectedStartAt={selectedSlot?.startAt ?? null}
            onSelect={setSelectedSlot}
          />
        ) : (
          <p className="text-sm text-stone-600">Selecione um serviço para ver os horários livres.</p>
        )}
      </BookingStep>

      <BookingStep stepNumber={3} title="Seus dados">
        {submitFeedback ? (
          <FeedbackBanner
            variant="error"
            title={submitFeedback.title}
            message={submitFeedback.message}
            onDismiss={() => setSubmitFeedback(null)}
          />
        ) : null}
        <CustomerDetailsForm
          isSubmitting={createAppointment.isPending}
          isSubmitDisabled={!selectedServiceId || !selectedSlot}
          onSubmit={handleSubmit}
        />
      </BookingStep>
    </section>
  );
}
