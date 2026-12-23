import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, LogIn } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { getUserFacingErrorMessage } from '../../../infra/http/api-client';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';
import { useAuth } from '../AuthContext';
import {
  EMPTY_LOGIN_FORM_VALUES,
  loginFormSchema,
  type LoginFormValues,
} from '../auth.schema';
import { getHomePathForRole } from '../auth.types';
import { AuthFormField, AuthPageShell } from '../components/AuthPageShell';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: EMPTY_LOGIN_FORM_VALUES,
  });

  async function onSubmit(values: LoginFormValues) {
    setSubmitError(null);

    try {
      const session = await login(values);
      navigate(getHomePathForRole(session.user.role), { replace: true });
    } catch (error) {
      setSubmitError(getUserFacingErrorMessage(error));
    }
  }

  return (
    <AuthPageShell
      headingId="login-page-heading"
      title="Entrar na Barbearia"
      subtitle="Acesse sua conta para agendar horários, consultar seus atendimentos ou operar a agenda."
      footer={
        <p>
          Ainda não possui cadastro?{' '}
          <Link
            to="/cadastro"
            className="font-semibold text-amber-700 underline decoration-amber-500/60 underline-offset-4 transition-colors hover:text-amber-800"
          >
            Criar conta de cliente
          </Link>
        </p>
      }
    >
      <div className="space-y-4">
        {submitError ? (
          <FeedbackBanner
            variant="error"
            title="Não foi possível entrar"
            message={submitError}
            onDismiss={() => setSubmitError(null)}
          />
        ) : null}

        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
          aria-label="Formulário de login"
        >
          <AuthFormField
            id="login-email"
            label="E-mail *"
            type="email"
            autoComplete="email"
            placeholder="voce@email.com"
            error={errors.email}
            {...register('email')}
          />

          <AuthFormField
            id="login-password"
            label="Senha *"
            type="password"
            autoComplete="current-password"
            placeholder="Digite sua senha"
            error={errors.password}
            {...register('password')}
          />

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-semibold text-stone-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
          >
            {isSubmitting ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : (
              <LogIn aria-hidden="true" className="h-4 w-4" />
            )}
            {isSubmitting ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </div>
    </AuthPageShell>
  );
}
