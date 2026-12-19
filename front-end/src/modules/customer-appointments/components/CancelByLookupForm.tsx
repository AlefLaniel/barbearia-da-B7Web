import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { formatPhoneInput } from '../../../shared/formatters/phone-formatter';
import {
  cancelByLookupSchema,
  EMPTY_CANCEL_BY_LOOKUP,
  type CancelByLookupFormValues,
} from '../customer-appointments.schema';
import { FormField, SUBMIT_BUTTON_CLASS } from './FormField';

interface CancelByLookupFormProps {
  isDisabled: boolean;
  onSubmit: (values: CancelByLookupFormValues) => void;
}

export function CancelByLookupForm({ isDisabled, onSubmit }: CancelByLookupFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CancelByLookupFormValues>({
    resolver: zodResolver(cancelByLookupSchema),
    defaultValues: EMPTY_CANCEL_BY_LOOKUP,
  });

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4" aria-label="Cancelar por telefone e data/hora">
      <Controller
        control={control}
        name="customerPhone"
        render={({ field }) => (
          <FormField
            id="cancelCustomerPhone"
            label="Telefone usado no agendamento *"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="(11) 99999-8888"
            error={errors.customerPhone}
            name={field.name}
            ref={field.ref}
            value={field.value}
            onBlur={field.onBlur}
            onChange={(event) => field.onChange(formatPhoneInput(event.target.value))}
          />
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="cancelDate" label="Data do agendamento *" type="date" error={errors.date} {...register('date')} />
        <FormField id="cancelTime" label="Horário do agendamento *" type="time" error={errors.time} {...register('time')} />
      </div>
      <button type="submit" disabled={isDisabled} className={SUBMIT_BUTTON_CLASS}>
        Localizar e cancelar
      </button>
    </form>
  );
}
