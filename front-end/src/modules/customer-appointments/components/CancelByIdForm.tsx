import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  cancelByIdSchema,
  EMPTY_CANCEL_BY_ID,
  type CancelByIdFormValues,
} from '../customer-appointments.schema';
import { FormField, SUBMIT_BUTTON_CLASS } from './FormField';

interface CancelByIdFormProps {
  isDisabled: boolean;
  onSubmit: (values: CancelByIdFormValues) => void;
}

export function CancelByIdForm({ isDisabled, onSubmit }: CancelByIdFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CancelByIdFormValues>({
    resolver: zodResolver(cancelByIdSchema),
    defaultValues: EMPTY_CANCEL_BY_ID,
  });

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4" aria-label="Cancelar por ID do agendamento">
      <FormField
        id="cancelAppointmentId"
        label="ID do agendamento *"
        autoComplete="off"
        spellCheck={false}
        hint="O ID é exibido na confirmação do agendamento."
        error={errors.appointmentId}
        {...register('appointmentId')}
      />
      <button type="submit" disabled={isDisabled} className={SUBMIT_BUTTON_CLASS}>
        Localizar e cancelar
      </button>
    </form>
  );
}
