import type { ReactNode } from 'react';

interface BookingStepProps {
  stepNumber: number;
  title: string;
  description?: string;
  children: ReactNode;
}

/** Agrupa um passo do fluxo em `fieldset`/`legend` para leitores de tela. */
export function BookingStep({ stepNumber, title, description, children }: BookingStepProps) {
  return (
    <fieldset className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-6">
      <legend className="sr-only">{`Passo ${stepNumber}: ${title}`}</legend>
      <div className="flex items-start gap-3" aria-hidden="true">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-950 text-sm font-bold text-amber-400">
          {stepNumber}
        </span>
        <div>
          <p className="text-base font-semibold text-stone-950 sm:text-lg">{title}</p>
          {description ? <p className="text-sm text-stone-600">{description}</p> : null}
        </div>
      </div>
      {children}
    </fieldset>
  );
}
