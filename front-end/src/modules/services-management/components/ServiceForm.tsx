import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { FormField } from '../../customer-appointments/components/FormField';
import {
  serviceFormSchema,
  type ServiceFormValues,
} from '../services-management.schema';

interface ServiceFormProps {
  initialValues: ServiceFormValues;
  isEditing: boolean;
  isSubmitting: boolean;
  onSubmit: (values: ServiceFormValues) => void;
  onCancel: () => void;
}

export function ServiceForm({
  initialValues,
  isEditing,
  isSubmitting,
  onSubmit,
  onCancel,
}: ServiceFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ServiceFormValues>({
    resolver: zodResolver(serviceFormSchema),
    defaultValues: initialValues,
  });

  const descriptionError = errors.description;

  return (
    <form
      noValidate
      aria-label={isEditing ? 'Editar serviço' : 'Novo serviço'}
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 shadow-xs sm:p-6"
    >
      <h2 className="text-lg font-semibold text-stone-950">
        {isEditing ? 'Editar serviço' : 'Novo serviço'}
      </h2>

      <FormField id="service-name" label="Nome *" error={errors.name} {...register('name')} />

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="service-duration"
          label="Duração (minutos) *"
          type="number"
          inputMode="numeric"
          error={errors.durationMinutes}
          {...register('durationMinutes', { valueAsNumber: true })}
        />
        <FormField
          id="service-price"
          label="Preço (R$) *"
          inputMode="decimal"
          placeholder="45,00"
          hint="Use vírgula para os centavos."
          error={errors.price}
          {...register('price')}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="service-description" className="text-sm font-medium text-stone-800">
          Descrição
        </label>
        <textarea
          id="service-description"
          rows={3}
          aria-invalid={descriptionError ? true : undefined}
          aria-describedby={descriptionError ? 'service-description-error' : undefined}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-stone-950 aria-invalid:border-red-600"
          {...register('description')}
        />
        {descriptionError ? (
          <p id="service-description-error" className="text-sm font-medium text-red-700">
            {descriptionError.message}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-stone-950 px-4 py-2.5 text-sm font-semibold text-stone-50 hover:bg-stone-800 disabled:opacity-60"
        >
          {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Cadastrar serviço'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-100"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
