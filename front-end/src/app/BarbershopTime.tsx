import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, type ReactNode } from 'react';
import { apiClient } from '../infra/http/api-client';
import { FeedbackBanner } from '../shared/components/FeedbackBanner';

function createFormatters(timeZone: string) {
  const date = new Intl.DateTimeFormat('pt-BR', { timeZone, dateStyle: 'short' });
  const longDate = new Intl.DateTimeFormat('pt-BR', { timeZone, dateStyle: 'long' });
  const time = new Intl.DateTimeFormat('pt-BR', {
    timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  return {
    formatDate: (iso: string) => date.format(new Date(iso)),
    formatLongDate: (iso: string) => longDate.format(new Date(iso)),
    formatTime: (iso: string) => time.format(new Date(iso)),
    formatDateTime(iso: string) {
      const instant = new Date(iso);
      return `${date.format(instant)} às ${time.format(instant)}`;
    },
    today() {
      const parts = date.formatToParts(new Date());
      const part = (type: string) => parts.find((item) => item.type === type)?.value;
      return `${part('year')}-${part('month')}-${part('day')}`;
    },
  };
}

const TimeContext = createContext(createFormatters('America/Sao_Paulo'));

export function useBarbershopTime() {
  return useContext(TimeContext);
}

export function BarbershopTimeProvider({ children }: { children: ReactNode }) {
  const query = useQuery({
    queryKey: ['barbershop-timezone'],
    staleTime: Infinity,
    queryFn: async ({ signal }) => {
      const { timezone } = await apiClient.get<{ timezone: string }>('/health', { signal });
      if (!timezone) throw new Error('Fuso horário ausente.');
      return createFormatters(timezone);
    },
  });

  if (query.isError) {
    return (
      <FeedbackBanner
        variant="error"
        title="Não foi possível consultar o fuso horário da barbearia."
        action={<button onClick={() => void query.refetch()}>Tentar novamente</button>}
      />
    );
  }
  if (!query.data) return <p role="status">Carregando horários da barbearia…</p>;
  return <TimeContext.Provider value={query.data}>{children}</TimeContext.Provider>;
}
