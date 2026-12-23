import { zodResolver } from '@hookform/resolvers/zod';
import {
  Controller,
  useForm,
  type Control,
  type FieldError,
  type UseFormRegister,
} from 'react-hook-form';
import { formatPhoneInput } from '../../../shared/formatters/phone-formatter';
import type { UserRole } from '../../auth/auth.types';
import { FormField } from '../../customer-appointments/components/FormField';
import {
  createUserFormSchema,
  editUserFormSchema,
  EMPTY_CREATE_USER_FORM,
  type CreateUserFormValues,
  type EditUserFormValues,
} from '../users-management.schema';

type SharedFormValues = {
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  password: string;
};

interface UserFormErrorMap {
  name?: FieldError;
  email?: FieldError;
  phone?: FieldError;
  role?: FieldError;
  password?: FieldError;
}

interface UserFormFieldsProps<TValues extends SharedFormValues> {
  isEditing: boolean;
  isSelf: boolean;
  allowCustomerRole: boolean;
  isSubmitting: boolean;
  register: UseFormRegister<TValues>;
  control: Control<TValues>;
  errors: UserFormErrorMap;
  onCancel: () => void;
}

function UserFormFields<TValues extends SharedFormValues>({
  isEditing,
  isSelf,
  allowCustomerRole,
  isSubmitting,
  register,
  control,
  errors,
  onCancel,
}: UserFormFieldsProps<TValues>) {
  const roleHintId = isSelf ? 'user-role-self-hint' : undefined;
  const roleErrorId = errors.role ? 'user-role-error' : undefined;
  const roleDescribedBy =
    [roleHintId, roleErrorId].filter(Boolean).join(' ') || undefined;

  return (
    <>
      <h2 className="text-lg font-semibold text-stone-950">
        {isEditing ? 'Editar usuário' : 'Novo membro da equipe'}
      </h2>

      <FormField
        id="user-name"
        label="Nome completo *"
        autoComplete="name"
        placeholder="Ex.: Marcos Barbeiro"
        error={errors.name}
        {...register('name' as never)}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="user-email"
          label="E-mail *"
          type="email"
          autoComplete="email"
          placeholder="equipe@barbeariab7.local"
          error={errors.email}
          {...register('email' as never)}
        />

        <Controller
          control={control}
          name={'phone' as never}
          render={({ field }) => (
            <FormField
              id="user-phone"
              label="Telefone (WhatsApp) *"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="(11) 99999-8888"
              error={errors.phone}
              name={field.name}
              ref={field.ref}
              value={field.value as string}
              onBlur={field.onBlur}
              onChange={(event) =>
                field.onChange(formatPhoneInput(event.target.value))
              }
            />
          )}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="user-role"
            className="text-sm font-medium text-stone-800"
          >
            Perfil de acesso *
          </label>
          <select
            id="user-role"
            disabled={isSelf}
            aria-invalid={errors.role ? true : undefined}
            aria-describedby={roleDescribedBy}
            className="rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-stone-950 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-600 aria-invalid:border-red-600"
            {...register('role' as never)}
          >
            <option value="EMPLOYEE">Funcionário</option>
            <option value="ADMIN">Administrador</option>
            {allowCustomerRole ? (
              <option value="CUSTOMER">Cliente</option>
            ) : null}
          </select>
          {isSelf ? (
            <p
              id="user-role-self-hint"
              className="text-xs font-medium text-amber-800"
            >
              Por segurança, você não pode alterar o perfil da sua própria conta
              de administrador.
            </p>
          ) : null}
          {errors.role ? (
            <p
              id="user-role-error"
              className="text-sm font-medium text-red-700"
            >
              {errors.role.message}
            </p>
          ) : null}
        </div>

        <FormField
          id="user-password"
          label={isEditing ? 'Nova senha (opcional)' : 'Senha inicial *'}
          type="password"
          autoComplete="new-password"
          placeholder={
            isEditing
              ? 'Deixe em branco para manter a atual'
              : 'Mínimo de 6 caracteres'
          }
          hint={
            isEditing
              ? 'Preencha apenas se desejar redefinir a senha (mínimo de 6 caracteres).'
              : 'Mínimo de 6 caracteres.'
          }
          error={errors.password}
          {...register('password' as never)}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-stone-950 px-4 py-2.5 text-sm font-semibold text-stone-50 hover:bg-stone-800 disabled:opacity-60"
        >
          {isSubmitting
            ? 'Salvando...'
            : isEditing
              ? 'Salvar alterações'
              : 'Cadastrar membro'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-100"
        >
          Cancelar
        </button>
      </div>
    </>
  );
}

interface CreateUserFormProps {
  initialValues?: CreateUserFormValues;
  isSubmitting: boolean;
  onSubmit: (values: CreateUserFormValues) => void;
  onCancel: () => void;
}

function CreateUserForm({
  initialValues = EMPTY_CREATE_USER_FORM,
  isSubmitting,
  onSubmit,
  onCancel,
}: CreateUserFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserFormSchema),
    defaultValues: initialValues,
  });

  return (
    <form
      noValidate
      aria-label="Novo membro da equipe"
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 shadow-xs sm:p-6"
    >
      <UserFormFields
        isEditing={false}
        isSelf={false}
        allowCustomerRole={false}
        isSubmitting={isSubmitting}
        register={register}
        control={control}
        errors={errors}
        onCancel={onCancel}
      />
    </form>
  );
}

interface EditUserFormProps {
  initialValues: EditUserFormValues;
  isSelf: boolean;
  isSubmitting: boolean;
  onSubmit: (values: EditUserFormValues) => void;
  onCancel: () => void;
}

function EditUserForm({
  initialValues,
  isSelf,
  isSubmitting,
  onSubmit,
  onCancel,
}: EditUserFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<EditUserFormValues>({
    resolver: zodResolver(editUserFormSchema),
    defaultValues: initialValues,
  });

  return (
    <form
      noValidate
      aria-label="Editar usuário"
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 shadow-xs sm:p-6"
    >
      <UserFormFields
        isEditing={true}
        isSelf={isSelf}
        allowCustomerRole={initialValues.role === 'CUSTOMER'}
        isSubmitting={isSubmitting}
        register={register}
        control={control}
        errors={errors}
        onCancel={onCancel}
      />
    </form>
  );
}

export type UserFormProps =
  | ({ mode: 'create' } & CreateUserFormProps)
  | ({ mode: 'edit' } & EditUserFormProps);

export function UserForm(props: UserFormProps) {
  if (props.mode === 'create') {
    return (
      <CreateUserForm
        initialValues={props.initialValues}
        isSubmitting={props.isSubmitting}
        onSubmit={props.onSubmit}
        onCancel={props.onCancel}
      />
    );
  }

  return (
    <EditUserForm
      initialValues={props.initialValues}
      isSelf={props.isSelf}
      isSubmitting={props.isSubmitting}
      onSubmit={props.onSubmit}
      onCancel={props.onCancel}
    />
  );
}
