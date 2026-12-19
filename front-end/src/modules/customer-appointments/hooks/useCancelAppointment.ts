import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getUserFacingErrorMessage, isApiClientError } from '../../../infra/http/api-client';
import { bookingQueryKeys } from '../../booking/booking.api';
import {
  customerAppointmentsApi,
  type CancelAppointmentRequest,
} from '../customer-appointments.api';

const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

export const CANCEL_NOT_FOUND_MESSAGE =
  'Não encontramos nenhum agendamento ativo com os dados informados. Confira as informações e tente novamente.';
export const CANCEL_ALREADY_CANCELLED_MESSAGE =
  'Este agendamento já havia sido cancelado anteriormente. Nenhuma ação adicional é necessária.';

/** Traduz falhas de cancelamento em mensagens amigáveis para o cliente. */
export function getCancelErrorMessage(error: unknown): string {
  if (isApiClientError(error) && error.statusCode === HTTP_NOT_FOUND) {
    return CANCEL_NOT_FOUND_MESSAGE;
  }
  if (isApiClientError(error) && error.statusCode === HTTP_CONFLICT) {
    return CANCEL_ALREADY_CANCELLED_MESSAGE;
  }
  return getUserFacingErrorMessage(error);
}

/** Cancela por ID ou por telefone + data/hora e libera a grade invalidando os caches. */
export function useCancelAppointment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: CancelAppointmentRequest) =>
      request.mode === 'id'
        ? customerAppointmentsApi.cancelById(request.values.appointmentId)
        : customerAppointmentsApi.cancelByLookup(request.values),
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: bookingQueryKeys.availabilityRoot }),
        queryClient.invalidateQueries({ queryKey: bookingQueryKeys.appointmentsRoot }),
      ]);
    },
  });
}
