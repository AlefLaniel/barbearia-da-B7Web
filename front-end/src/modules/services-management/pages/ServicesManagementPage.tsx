import { Sparkles } from 'lucide-react';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';

export function ServicesManagementPage() {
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

      <FeedbackBanner
        variant="info"
        title="Módulo previsto para a Etapa F4"
        message="A listagem completa (ativos e inativos), criação, edição e ativação/desativação de serviços serão implementadas na Etapa F4."
      />
    </section>
  );
}
