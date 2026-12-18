import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';

export type FeedbackVariant = 'info' | 'success' | 'warning' | 'error';

export interface FeedbackBannerProps {
  variant?: FeedbackVariant;
  title?: string;
  message?: ReactNode;
  children?: ReactNode;
  onDismiss?: () => void;
  action?: ReactNode;
  className?: string;
}

interface VariantStyleConfig {
  containerClass: string;
  iconClass: string;
  titleClass: string;
  bodyClass: string;
  dismissButtonClass: string;
  role: 'alert' | 'status';
  ariaLive: 'assertive' | 'polite';
  Icon: typeof Info;
}

const VARIANT_STYLES: Record<FeedbackVariant, VariantStyleConfig> = {
  info: {
    containerClass: 'border-stone-300 bg-stone-100 text-stone-900',
    iconClass: 'text-amber-700',
    titleClass: 'text-stone-950',
    bodyClass: 'text-stone-700',
    dismissButtonClass:
      'text-stone-600 hover:bg-stone-200 hover:text-stone-900',
    role: 'status',
    ariaLive: 'polite',
    Icon: Info,
  },
  success: {
    containerClass: 'border-emerald-300 bg-emerald-50 text-emerald-950',
    iconClass: 'text-emerald-700',
    titleClass: 'text-emerald-950',
    bodyClass: 'text-emerald-900',
    dismissButtonClass:
      'text-emerald-700 hover:bg-emerald-100 hover:text-emerald-950',
    role: 'status',
    ariaLive: 'polite',
    Icon: CheckCircle2,
  },
  warning: {
    containerClass: 'border-amber-300 bg-amber-50 text-amber-950',
    iconClass: 'text-amber-700',
    titleClass: 'text-amber-950',
    bodyClass: 'text-amber-900',
    dismissButtonClass:
      'text-amber-800 hover:bg-amber-100 hover:text-amber-950',
    role: 'alert',
    ariaLive: 'assertive',
    Icon: AlertTriangle,
  },
  error: {
    containerClass: 'border-red-300 bg-red-50 text-red-950',
    iconClass: 'text-red-700',
    titleClass: 'text-red-950',
    bodyClass: 'text-red-900',
    dismissButtonClass: 'text-red-700 hover:bg-red-100 hover:text-red-950',
    role: 'alert',
    ariaLive: 'assertive',
    Icon: AlertCircle,
  },
};

export function FeedbackBanner({
  variant = 'info',
  title,
  message,
  children,
  onDismiss,
  action,
  className = '',
}: FeedbackBannerProps) {
  const style = VARIANT_STYLES[variant];
  const IconComponent = style.Icon;
  const content = children ?? message;

  return (
    <div
      role={style.role}
      aria-live={style.ariaLive}
      className={`flex items-start gap-3 rounded-xl border p-4 shadow-xs ${style.containerClass} ${className}`.trim()}
    >
      <IconComponent
        aria-hidden="true"
        className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`}
      />

      <div className="min-w-0 flex-1 space-y-1">
        {title ? (
          <p className={`text-sm font-semibold ${style.titleClass}`}>{title}</p>
        ) : null}

        {content ? (
          <div className={`text-sm leading-relaxed ${style.bodyClass}`}>
            {content}
          </div>
        ) : null}

        {action ? <div className="pt-2">{action}</div> : null}
      </div>

      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fechar aviso"
          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${style.dismissButtonClass}`}
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
