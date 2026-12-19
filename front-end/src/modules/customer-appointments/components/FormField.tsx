import type { InputHTMLAttributes, Ref } from 'react';
import type { FieldError } from 'react-hook-form';

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: string;
  error?: FieldError;
  ref?: Ref<HTMLInputElement>;
}

export function FormField({ id, label, hint, error, ref, ...inputProps }: FormFieldProps) {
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
        className="rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-stone-950 aria-invalid:border-red-600"
        {...inputProps}
      />
      {hint ? <p id={hintId} className="text-xs text-stone-600">{hint}</p> : null}
      {error ? <p id={errorId} className="text-sm font-medium text-red-700">{error.message}</p> : null}
    </div>
  );
}

export const SUBMIT_BUTTON_CLASS =
  'inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 font-semibold text-stone-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600 sm:w-auto';
