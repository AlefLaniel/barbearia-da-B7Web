import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import type { InputHTMLAttributes, Ref } from 'react';
import { Controller, useForm, type FieldError } from 'react-hook-form';
import { formatPhoneInput } from '../../../shared/formatters/phone-formatter';
import {
  customerDetailsSchema,
  EMPTY_CUSTOMER_DETAILS,
  type CustomerDetailsFormValues,
} from '../booking.schema';

interface CustomerDetailsFormProps {
  initialValues?: CustomerDetailsFormValues;
  isSubmitting: boolean;
  isSubmitDisabled: boolean;
  onSubmit: (values: CustomerDetailsFormValues) => void;
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: string;
  error?: FieldError;
  ref?: Ref<HTMLInputElement>;
}

function TextField({ id, label, hint, error, ref, ...inputProps }: TextFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-stone-800">
        {label}
      </label>
      <input
        id={id}
        ref={ref}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-stone-950 aria-invalid:border-red-600"
        {...inputProps}
      />
      {hint ? <p id={hintId} className="text-xs text-stone-600">{hint}</p> : null}
      {error ? <p id={errorId} className="text-sm font-medium text-red-700">{error.message}</p> : null}
    </div>
  );
}

export function CustomerDetailsForm({
  initialValues = EMPTY_CUSTOMER_DETAILS,
  isSubmitting,
  isSubmitDisabled,
  onSubmit,
}: CustomerDetailsFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomerDetailsFormValues>({
    resolver: zodResolver(customerDetailsSchema),
    defaultValues: initialValues,
  });

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4" aria-label="Dados do cliente">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="customerName"
          label="Nome completo *"
          autoComplete="name"
          error={errors.customerName}
          {...register('customerName')}
        />
        <Controller
          control={control}
          name="customerPhone"
          render={({ field }) => (
            <TextField
              id="customerPhone"
              label="Telefone (WhatsApp) *"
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
      </div>
      <TextField
        id="customerEmail"
        label="E-mail (opcional)"
        type="email"
        autoComplete="email"
        error={errors.customerEmail}
        {...register('customerEmail')}
      />
      <button
        type="submit"
        disabled={isSubmitDisabled || isSubmitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 font-semibold text-stone-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600 sm:w-auto"
      >
        {isSubmitting ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
        {isSubmitting ? 'Confirmando...' : 'Confirmar agendamento'}
      </button>
      {isSubmitDisabled ? (
        <p className="text-xs text-stone-600">Selecione um serviço e um horário para confirmar.</p>
      ) : null}
    </form>
  );
}
