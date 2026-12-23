import { Scissors } from 'lucide-react';
import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import type { FieldError } from 'react-hook-form';

export interface AuthPageShellProps {
  headingId: string;
  title: string;
  subtitle: string;
  footer: ReactNode;
  children: ReactNode;
}

export function AuthPageShell({
  headingId,
  title,
  subtitle,
  footer,
  children,
}: AuthPageShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-stone-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-amber-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-stone-950 focus:shadow-lg"
      >
        Pular para o conteúdo principal
      </a>

      <header className="border-b border-stone-800 bg-stone-950 text-stone-50 shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-stone-950 shadow-xs">
              <Scissors aria-hidden="true" className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-base font-bold tracking-tight text-stone-50">
                Barbearia B7Web
              </span>
              <span className="block text-xs font-medium text-amber-400">
                Corte clássico &amp; cuidado moderno
              </span>
            </span>
          </div>

          <span className="hidden text-xs font-medium text-stone-400 sm:inline">
            Acesso seguro • Ambiente 100% local
          </span>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 outline-none sm:px-6"
      >
        <section
          aria-labelledby={headingId}
          className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8"
        >
          <header className="space-y-1.5">
            <h1
              id={headingId}
              className="text-2xl font-bold tracking-tight text-stone-950"
            >
              {title}
            </h1>
            <p className="text-sm leading-relaxed text-stone-600">{subtitle}</p>
          </header>

          <div className="mt-6">{children}</div>

          <div className="mt-6 border-t border-stone-200 pt-5 text-center text-sm text-stone-600">
            {footer}
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-stone-600 sm:flex-row sm:px-6 lg:px-8">
          <p className="font-medium text-stone-700">
            Barbearia B7Web — Sistema de Agendamento &amp; Gestão
          </p>
          <p>Atendimento com hora marcada • Ambiente 100% local</p>
        </div>
      </footer>
    </div>
  );
}

export interface AuthFormFieldProps
  extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: string;
  error?: FieldError;
  ref?: Ref<HTMLInputElement>;
}

export function AuthFormField({
  id,
  label,
  hint,
  error,
  ref,
  ...inputProps
}: AuthFormFieldProps) {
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
        className="rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-950 transition-colors placeholder:text-stone-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/25 focus:outline-none aria-invalid:border-red-600"
        {...inputProps}
      />
      {hint ? (
        <p id={hintId} className="text-xs text-stone-600">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-red-700">
          {error.message}
        </p>
      ) : null}
    </div>
  );
}
