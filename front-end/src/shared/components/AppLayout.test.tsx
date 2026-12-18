import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { AppRouter } from '../../app/router';
import { FeedbackBanner } from './FeedbackBanner';

function renderWithRouter(initialEntries: string[] = ['/']) {
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={initialEntries}>
        <AppRouter />
      </MemoryRouter>
    </AppProviders>,
  );
}

describe('AppLayout e roteamento principal', () => {
  it('renderiza identidade da barbearia e separa navegação do cliente e da gestão', () => {
    renderWithRouter(['/']);

    expect(
      screen.getByRole('link', { name: /Barbearia B7Web/i }),
    ).toBeInTheDocument();

    const customerNav = screen.getByRole('navigation', {
      name: 'Área do Cliente',
    });
    expect(
      within(customerNav).getByRole('link', { name: 'Agendar' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(customerNav).getByRole('link', { name: 'Cancelar Agendamento' }),
    ).toBeInTheDocument();

    const adminNav = screen.getByRole('navigation', {
      name: 'Gestão da Barbearia',
    });
    expect(
      within(adminNav).getByRole('link', { name: 'Agenda' }),
    ).toBeInTheDocument();
    expect(
      within(adminNav).getByRole('link', { name: 'Serviços' }),
    ).toBeInTheDocument();
    expect(
      within(adminNav).getByRole('link', { name: 'Expediente' }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Agendar Horário' }),
    ).toBeInTheDocument();
  });

  it('navega entre as páginas do cliente e do painel administrativo', async () => {
    const user = userEvent.setup();
    renderWithRouter(['/']);

    const customerNav = screen.getByRole('navigation', {
      name: 'Área do Cliente',
    });
    const adminNav = screen.getByRole('navigation', {
      name: 'Gestão da Barbearia',
    });

    await user.click(
      within(customerNav).getByRole('link', { name: 'Cancelar Agendamento' }),
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Cancelar Agendamento' }),
    ).toBeInTheDocument();

    await user.click(within(adminNav).getByRole('link', { name: 'Agenda' }));
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Agenda de Atendimentos',
      }),
    ).toBeInTheDocument();

    await user.click(within(adminNav).getByRole('link', { name: 'Serviços' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Catálogo de Serviços' }),
    ).toBeInTheDocument();

    await user.click(
      within(adminNav).getByRole('link', { name: 'Expediente' }),
    );
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Horário de Expediente',
      }),
    ).toBeInTheDocument();
  });

  it('redireciona /admin para /admin/agenda e exibe página 404 para rotas inexistentes', () => {
    const { unmount } = renderWithRouter(['/admin']);
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Agenda de Atendimentos',
      }),
    ).toBeInTheDocument();
    unmount();

    renderWithRouter(['/rota-inexistente']);
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Página não encontrada',
      }),
    ).toBeInTheDocument();
  });

  it('abre e fecha o menu mobile de forma acessível pelo botão e pela tecla Escape', async () => {
    const user = userEvent.setup();
    renderWithRouter(['/']);

    const openButton = screen.getByRole('button', {
      name: 'Abrir menu de navegação',
    });
    expect(openButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(openButton);

    const closeButton = screen.getByRole('button', {
      name: 'Fechar menu de navegação',
    });
    expect(closeButton).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('navigation', { name: 'Área do Cliente Mobile' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Gestão da Barbearia Mobile' }),
    ).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(
      screen.getByRole('button', { name: 'Abrir menu de navegação' }),
    ).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('FeedbackBanner', () => {
  it('usa role="alert" para erros e aciona callback ao fechar aviso', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();

    render(
      <FeedbackBanner
        variant="error"
        title="Falha de conexão"
        message="Não foi possível carregar os serviços."
        onDismiss={onDismiss}
      />,
    );

    const alertElement = screen.getByRole('alert');
    expect(alertElement).toHaveTextContent('Falha de conexão');
    expect(alertElement).toHaveTextContent(
      'Não foi possível carregar os serviços.',
    );

    await user.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
