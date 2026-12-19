import { Plus, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { getUserFacingErrorMessage } from '../../../infra/http/api-client';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';
import { ServiceForm } from '../components/ServiceForm';
import { ServiceListItem } from '../components/ServiceListItem';
import {
  useAllServices,
  useSaveService,
  useToggleServiceStatus,
} from '../hooks/useServicesManagement';
import type { ManagedService } from '../services-management.api';
import {
  EMPTY_SERVICE_FORM,
  toServiceFormValues,
  toServiceInput,
  type ServiceFormValues,
} from '../services-management.schema';

type StatusFilter = 'all' | 'active' | 'inactive';

const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Ativos' },
  { value: 'inactive', label: 'Desativados' },
];

type EditorState = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; service: ManagedService };

interface Feedback {
  variant: 'success' | 'error';
  message: string;
}

function matchesFilter(service: ManagedService, filter: StatusFilter): boolean {
  if (filter === 'all') {
    return true;
  }
  return filter === 'active' ? service.isActive : !service.isActive;
}

export function ServicesManagementPage() {
  const servicesQuery = useAllServices();
  const saveService = useSaveService();
  const toggleStatus = useToggleServiceStatus();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [editor, setEditor] = useState<EditorState>({ mode: 'closed' });
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const services = servicesQuery.data ?? [];
  const visibleServices = services.filter((service) => matchesFilter(service, statusFilter));
  const editingService = editor.mode === 'edit' ? editor.service : null;

  function handleSubmit(values: ServiceFormValues) {
    setFeedback(null);
    saveService.mutate(
      { id: editingService?.id ?? null, input: toServiceInput(values) },
      {
        onSuccess: (saved) => {
          setEditor({ mode: 'closed' });
          setFeedback({
            variant: 'success',
            message: `Serviço "${saved.name}" ${editingService ? 'atualizado' : 'cadastrado'} com sucesso.`,
          });
        },
        onError: (error) => setFeedback({ variant: 'error', message: getUserFacingErrorMessage(error) }),
      },
    );
  }

  function handleToggleStatus(service: ManagedService) {
    setFeedback(null);
    toggleStatus.mutate(
      { id: service.id, activate: !service.isActive },
      {
        onSuccess: (updated) =>
          setFeedback({
            variant: 'success',
            message: `Serviço "${updated.name}" ${updated.isActive ? 'reativado' : 'desativado'} com sucesso.`,
          }),
        onError: (error) => setFeedback({ variant: 'error', message: getUserFacingErrorMessage(error) }),
      },
    );
  }

  return (
    <section aria-labelledby="services-admin-heading" className="space-y-6">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-200 px-3 py-1 text-xs font-semibold text-stone-800">
          <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-amber-700" />
          Gestão da Barbearia
        </span>
        <h1
          id="services-admin-heading"
          className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl"
        >
          Catálogo de Serviços
        </h1>
        <p className="max-w-2xl text-sm text-stone-600 sm:text-base">
          Cadastre novos serviços, atualize preços e durações ou gerencie a
          ativação e desativação lógica do catálogo.
        </p>
      </header>

      {feedback ? (
        <FeedbackBanner
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      ) : null}

      {editor.mode === 'closed' ? (
        <button
          type="button"
          onClick={() => setEditor({ mode: 'create' })}
          className="inline-flex items-center gap-2 rounded-lg bg-stone-950 px-4 py-2.5 text-sm font-semibold text-stone-50 hover:bg-stone-800"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          Novo serviço
        </button>
      ) : (
        <ServiceForm
          key={editingService?.id ?? 'new'}
          initialValues={editingService ? toServiceFormValues(editingService) : EMPTY_SERVICE_FORM}
          isEditing={editingService !== null}
          isSubmitting={saveService.isPending}
          onSubmit={handleSubmit}
          onCancel={() => setEditor({ mode: 'closed' })}
        />
      )}

      <div role="group" aria-label="Filtrar por status" className="flex flex-wrap gap-2">
        {STATUS_FILTER_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={statusFilter === option.value}
            onClick={() => setStatusFilter(option.value)}
            className="rounded-full border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-800 aria-pressed:border-stone-950 aria-pressed:bg-stone-950 aria-pressed:text-stone-50"
          >
            {option.label}
          </button>
        ))}
      </div>

      {servicesQuery.isPending ? (
        <p role="status" className="text-sm text-stone-600">Carregando serviços...</p>
      ) : servicesQuery.isError ? (
        <FeedbackBanner
          variant="error"
          title="Não foi possível carregar os serviços"
          message={getUserFacingErrorMessage(servicesQuery.error)}
        />
      ) : visibleServices.length === 0 ? (
        <FeedbackBanner variant="info" message="Nenhum serviço encontrado para o filtro selecionado." />
      ) : (
        <ul aria-label="Serviços cadastrados" className="space-y-3">
          {visibleServices.map((service) => (
            <ServiceListItem
              key={service.id}
              service={service}
              isTogglingStatus={toggleStatus.isPending && toggleStatus.variables?.id === service.id}
              onEdit={(selected) => setEditor({ mode: 'edit', service: selected })}
              onToggleStatus={handleToggleStatus}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
