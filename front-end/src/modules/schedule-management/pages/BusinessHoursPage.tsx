import { zodResolver } from '@hookform/resolvers/zod';
import { Clock } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { getUserFacingErrorMessage } from '../../../infra/http/api-client';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';
import {
  businessHoursFormSchema,
  toBusinessHoursFormValues,
  toUpdateBusinessHoursInput,
  type BusinessHoursFormValues,
} from '../business-hours.schema';
import { BusinessHoursDayRow } from '../components/BusinessHoursDayRow';
import { useBusinessHours, useUpdateBusinessHours } from '../hooks/useBusinessHours';

interface Feedback {
  variant: 'success' | 'error';
  message: string;
}

interface BusinessHoursFormProps {
  initialValues: BusinessHoursFormValues;
}

function BusinessHoursForm({ initialValues }: BusinessHoursFormProps) {
  const updateBusinessHours = useUpdateBusinessHours();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<BusinessHoursFormValues>({
    resolver: zodResolver(businessHoursFormSchema),
    defaultValues: initialValues,
  });

  const days = watch('days');

  function onSubmit(values: BusinessHoursFormValues) {
    setFeedback(null);
    updateBusinessHours.mutate(toUpdateBusinessHoursInput(values), {
      onSuccess: (updatedDays) => {
        reset(toBusinessHoursFormValues(updatedDays));
        setFeedback({ variant: 'success', message: 'Expediente atualizado com sucesso.' });
      },
      onError: (error) => setFeedback({ variant: 'error', message: getUserFacingErrorMessage(error) }),
    });
  }

  return (
    <form noValidate aria-label="Expediente semanal" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {feedback ? (
        <FeedbackBanner variant={feedback.variant} message={feedback.message} onDismiss={() => setFeedback(null)} />
      ) : null}

      {days.map((day, index) => (
        <BusinessHoursDayRow
          key={day.dayOfWeek}
          index={index}
          dayOfWeek={day.dayOfWeek}
          isOpen={day.isOpen}
          register={register}
          errors={errors.days?.[index]}
        />
      ))}

      <button
        type="submit"
        disabled={updateBusinessHours.isPending}
        className="rounded-lg bg-stone-950 px-4 py-2.5 text-sm font-semibold text-stone-50 hover:bg-stone-800 disabled:opacity-60"
      >
        {updateBusinessHours.isPending ? 'Salvando...' : 'Salvar expediente'}
      </button>
    </form>
  );
}

export function BusinessHoursPage() {
  const businessHoursQuery = useBusinessHours();

  return (
    <section aria-labelledby="business-hours-heading" className="space-y-6">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-200 px-3 py-1 text-xs font-semibold text-stone-800">
          <Clock aria-hidden="true" className="h-3.5 w-3.5 text-amber-700" />
          Gestão da Barbearia
        </span>
        <h1
          id="business-hours-heading"
          className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl"
        >
          Horário de Expediente
        </h1>
        <p className="max-w-2xl text-sm text-stone-600 sm:text-base">
          Configure os dias de atendimento, horários de abertura e fechamento e
          o intervalo padrão da grade de agendamentos.
        </p>
      </header>

      {businessHoursQuery.isPending ? (
        <p role="status" className="text-sm text-stone-600">Carregando expediente...</p>
      ) : businessHoursQuery.isError ? (
        <FeedbackBanner
          variant="error"
          title="Não foi possível carregar o expediente"
          message={getUserFacingErrorMessage(businessHoursQuery.error)}
        />
      ) : (
        <BusinessHoursForm initialValues={toBusinessHoursFormValues(businessHoursQuery.data)} />
      )}
    </section>
  );
}
