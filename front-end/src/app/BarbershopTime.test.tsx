import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { apiClient } from '../infra/http/api-client';
import { AppProviders } from './providers';
import { BarbershopTimeProvider, useBarbershopTime } from './BarbershopTime';

function AppointmentTimes() {
  const clock = useBarbershopTime();
  const instant = '2030-01-08T03:15:00Z';
  return (
    <div>
      <p>{clock.today()}</p>
      <p>{clock.formatDateTime(instant)}</p>
      <p>{clock.formatLongDate(instant)}</p>
      <p>{clock.formatDate(instant)}</p>
      <p>{clock.formatTime('2030-01-07T12:00:00Z')}</p>
    </div>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('usa o fuso da API para o calendário e as reservas mesmo na virada do dia', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2030-01-08T03:15:00Z'));
  const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ timezone: 'America/Manaus' });
  render(
    <AppProviders>
      <BarbershopTimeProvider>
        <AppointmentTimes />
      </BarbershopTimeProvider>
    </AppProviders>,
  );
  expect(await screen.findByText('2030-01-07')).toBeInTheDocument();
  expect(get).toHaveBeenCalledWith('/health', expect.anything());
  expect(screen.getByText('07/01/2030 às 23:15')).toBeInTheDocument();
  expect(screen.getByText('7 de janeiro de 2030')).toBeInTheDocument();
  expect(screen.getByText('07/01/2030')).toBeInTheDocument();
  expect(screen.getByText('08:00')).toBeInTheDocument();
});
