import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { getUserFacingErrorMessage } from '../../../infra/http/api-client';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';
import { formatPhoneInput } from '../../../shared/formatters/phone-formatter';
import { useAuth } from '../AuthContext';
import {
  EMPTY_REGISTER_FORM_VALUES,
  registerFormSchema,
  type RegisterFormValues,
} from '../auth.schema';
import { getHomePathForRole } from '../auth.types';
import { AuthFormField, AuthPageShell } from '../components/AuthPageShell';

export function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: EMPTY_REGISTER_FORM_VALUES,
  });

  async function onSubmit(values: RegisterFormValues) {
    setSubmitError(null);

    try {
      const session = await registerAccount(values);
      navigate(getHomePathForRole(session.user.role), { replace: true });
    } catch (error) {
      setSubmitError(getUserFacingErrorMessage(error));
    }
  }

  return (
    <AuthPageShell
      headingId="register-page-heading"
      title="Criar Conta de Cliente"
      subtitle="Cadastre-se gratuitamente para agendar seus horários com dados salvos e acompanhar seus atendimentos."
      footer={
        <p>
          Já possui uma conta?{' '}
          <Link
            to="/login"
            className="font-semibold text-amber-700 underline decoration-amber-500/60 underline-offset-4 transition-colors hover:text-amber-800"
          >
            Entrar agora
          </Link>
        </p>
      }
    >
      <div className="space-y-4">
        {submitError ? (
          <FeedbackBanner
            variant="error"
            title="Não foi possível concluir o cadastro"
            message={submitError}
            onDismiss={() => setSubmitError(null)}
          />
        ) : null}

        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
          aria-label="Formulário de cadastro"
        >
          <AuthFormField
            id="register-name"
            label="Nome completo *"
            autoComplete="name"
            placeholder="Ex.: Carlos Pereira"
            error={errors.name}
            {...register('name')}
          />

          <AuthFormField
            id="register-email"
            label="E-mail *"
            type="email"
            autoComplete="email"
            placeholder="voce@email.com"
            error={errors.email}
            {...register('email')}
          />

          <Controller
            control={control}
            name="phone"
            render={({ field }) => (
              <AuthFormField
                id="register-phone"
                label="Telefone (WhatsApp) *"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="(11) 99999-8888"
                error={errors.phone}
                name={field.name}
                ref={field.ref}
                value={field.value}
                onBlur={field.onBlur}
                onChange={(event) =>
                  field.onChange(formatPhoneInput(event.target.value))
                }
              />
            )}
          />

          <AuthFormField
            id="register-password"
            label="Senha *"
            type="password"
            autoComplete="new-password"
            placeholder="Crie uma senha segura"
            hint="Mínimo de 6 caracteres."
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
              <UserPlus aria-hidden="true" className="h-4 w-4" />
            )}
            {isSubmitting ? 'Criando conta...' : 'Criar conta'}
          </button>
        </form>
      </div>
    </AuthPageShell>
  );
}
