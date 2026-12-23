import { Plus, Search, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getUserFacingErrorMessage } from '../../../infra/http/api-client';
import { FeedbackBanner } from '../../../shared/components/FeedbackBanner';
import { extractPhoneDigits } from '../../../shared/formatters/phone-formatter';
import { useAuth } from '../../auth/AuthContext';
import type { UserRole } from '../../auth/auth.types';
import { UserForm } from '../components/UserForm';
import { UserListItem } from '../components/UserListItem';
import {
  useCreateUser,
  useToggleUserStatus,
  useUpdateUser,
  useUsers,
} from '../hooks/useUsersManagement';
import type { ManagedUser } from '../users-management.api';
import {
  toCreateUserInput,
  toEditUserFormValues,
  toUpdateUserInput,
  type CreateUserFormValues,
  type EditUserFormValues,
} from '../users-management.schema';

const USERS_SEARCH_DEBOUNCE_MS = 300;
const PHONE_LIKE_SEARCH_PATTERN = /^[+\d()\s.-]+$/;

type RoleFilter = 'ALL' | UserRole;
type StatusFilter = 'all' | 'active' | 'inactive';

const ROLE_FILTER_OPTIONS: readonly { value: RoleFilter; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'EMPLOYEE', label: 'Funcionários' },
  { value: 'ADMIN', label: 'Administradores' },
  { value: 'CUSTOMER', label: 'Clientes' },
];

const STATUS_FILTER_OPTIONS: readonly { value: StatusFilter; label: string }[] =
  [
    { value: 'all', label: 'Todos' },
    { value: 'active', label: 'Ativos' },
    { value: 'inactive', label: 'Inativos' },
  ];

type EditorState =
  | { mode: 'closed' }
  | { mode: 'create' }
  | { mode: 'edit'; user: ManagedUser };

interface FeedbackState {
  variant: 'success' | 'error';
  message: string;
}

function matchesSearchTerm(user: ManagedUser, rawSearchTerm: string): boolean {
  const normalizedTerm = rawSearchTerm.trim().toLocaleLowerCase('pt-BR');
  if (normalizedTerm.length === 0) {
    return true;
  }

  if (user.name.toLocaleLowerCase('pt-BR').includes(normalizedTerm)) {
    return true;
  }

  if (user.email.toLocaleLowerCase('pt-BR').includes(normalizedTerm)) {
    return true;
  }

  if (!PHONE_LIKE_SEARCH_PATTERN.test(rawSearchTerm.trim())) {
    return false;
  }

  const digits = extractPhoneDigits(rawSearchTerm);
  return digits.length > 0 && user.phone.includes(digits);
}

function matchesUserFilters(
  user: ManagedUser,
  roleFilter: RoleFilter,
  statusFilter: StatusFilter,
  debouncedSearch: string,
): boolean {
  if (roleFilter !== 'ALL' && user.role !== roleFilter) {
    return false;
  }

  if (statusFilter === 'active' && !user.isActive) {
    return false;
  }

  if (statusFilter === 'inactive' && user.isActive) {
    return false;
  }

  return matchesSearchTerm(user, debouncedSearch);
}

export function UsersManagementPage() {
  const { user: currentUser } = useAuth();
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [editor, setEditor] = useState<EditorState>({ mode: 'closed' });
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  useEffect(() => {
    const timeoutId = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      USERS_SEARCH_DEBOUNCE_MS,
    );

    return () => window.clearTimeout(timeoutId);
  }, [search]);

  const usersQuery = useUsers({
    role: roleFilter === 'ALL' ? undefined : roleFilter,
    includeInactive: true,
    search: debouncedSearch || undefined,
  });
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const toggleStatus = useToggleUserStatus();

  const users = usersQuery.data ?? [];
  const visibleUsers = users.filter((candidate) =>
    matchesUserFilters(candidate, roleFilter, statusFilter, debouncedSearch),
  );

  const hasFormFilters =
    roleFilter !== 'ALL' ||
    statusFilter !== 'all' ||
    Boolean(search.trim());
  const isFiltered =
    roleFilter !== 'ALL' ||
    statusFilter !== 'all' ||
    Boolean(debouncedSearch);

  function clearFilters() {
    setRoleFilter('ALL');
    setStatusFilter('all');
    setSearch('');
    setDebouncedSearch('');
  }

  function handleCreateSubmit(values: CreateUserFormValues) {
    setFeedback(null);
    createUser.mutate(toCreateUserInput(values), {
      onSuccess: (created) => {
        setEditor({ mode: 'closed' });
        setFeedback({
          variant: 'success',
          message: `Usuário "${created.name}" cadastrado com sucesso.`,
        });
      },
      onError: (error) =>
        setFeedback({
          variant: 'error',
          message: getUserFacingErrorMessage(error),
        }),
    });
  }

  function handleEditSubmit(
    targetUser: ManagedUser,
    values: EditUserFormValues,
  ) {
    setFeedback(null);
    const isSelf = currentUser?.id === targetUser.id;
    updateUser.mutate(
      {
        id: targetUser.id,
        input: toUpdateUserInput(values, { isSelf }),
      },
      {
        onSuccess: (updated) => {
          setEditor({ mode: 'closed' });
          setFeedback({
            variant: 'success',
            message: `Usuário "${updated.name}" atualizado com sucesso.`,
          });
        },
        onError: (error) =>
          setFeedback({
            variant: 'error',
            message: getUserFacingErrorMessage(error),
          }),
      },
    );
  }

  function handleToggleStatus(targetUser: ManagedUser) {
    setFeedback(null);
    toggleStatus.mutate(
      { id: targetUser.id, activate: !targetUser.isActive },
      {
        onSuccess: (updated) =>
          setFeedback({
            variant: 'success',
            message: `Usuário "${updated.name}" ${updated.isActive ? 'reativado' : 'desativado'} com sucesso.`,
          }),
        onError: (error) =>
          setFeedback({
            variant: 'error',
            message: getUserFacingErrorMessage(error),
          }),
      },
    );
  }

  return (
    <section aria-labelledby="users-admin-heading" className="space-y-6">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-200 px-3 py-1 text-xs font-semibold text-stone-800">
          <Users aria-hidden="true" className="h-3.5 w-3.5 text-amber-700" />
          Gestão da Barbearia
        </span>
        <h1
          id="users-admin-heading"
          className="text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl"
        >
          Gestão de Equipe
        </h1>
        <p className="max-w-2xl text-sm text-stone-600 sm:text-base">
          Cadastre funcionários e administradores, atualize dados de acesso,
          redefina senhas e controle a ativação das contas do sistema.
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
          onClick={() => {
            setFeedback(null);
            setEditor({ mode: 'create' });
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-stone-950 px-4 py-2.5 text-sm font-semibold text-stone-50 hover:bg-stone-800"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          Novo membro
        </button>
      ) : editor.mode === 'create' ? (
        <UserForm
          key="new-user"
          mode="create"
          isSubmitting={createUser.isPending}
          onSubmit={handleCreateSubmit}
          onCancel={() => setEditor({ mode: 'closed' })}
        />
      ) : (
        <UserForm
          key={editor.user.id}
          mode="edit"
          initialValues={toEditUserFormValues(editor.user)}
          isSelf={currentUser?.id === editor.user.id}
          isSubmitting={updateUser.isPending}
          onSubmit={(values) => handleEditSubmit(editor.user, values)}
          onCancel={() => setEditor({ mode: 'closed' })}
        />
      )}

      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <label
              htmlFor="users-search-filter"
              className="text-sm font-semibold text-stone-800"
            >
              Buscar usuário
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-stone-500"
              />
              <input
                id="users-search-filter"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Nome, e-mail ou telefone"
                className="w-full rounded-lg border border-stone-300 bg-white py-2.5 pr-3 pl-10 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-amber-600 focus:ring-2 focus:ring-amber-200"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={clearFilters}
            disabled={!hasFormFilters}
            className="rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Limpar filtros
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold tracking-wide text-stone-600 uppercase">
              Perfil
            </span>
            <div
              role="group"
              aria-label="Filtrar por perfil"
              className="flex flex-wrap gap-2"
            >
              {ROLE_FILTER_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={roleFilter === option.value}
                  onClick={() => setRoleFilter(option.value)}
                  className="rounded-full border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-800 aria-pressed:border-stone-950 aria-pressed:bg-stone-950 aria-pressed:text-stone-50"
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold tracking-wide text-stone-600 uppercase">
              Status
            </span>
            <div
              role="group"
              aria-label="Filtrar por status"
              className="flex flex-wrap gap-2"
            >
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
          </div>
        </div>
      </div>

      {usersQuery.isPending ? (
        <p role="status" className="text-sm text-stone-600">
          Carregando usuários...
        </p>
      ) : usersQuery.isError ? (
        <FeedbackBanner
          variant="error"
          title="Não foi possível carregar a equipe"
          message={getUserFacingErrorMessage(usersQuery.error)}
        />
      ) : visibleUsers.length === 0 ? (
        <FeedbackBanner
          variant="info"
          title={
            isFiltered
              ? 'Nenhum resultado para o filtro'
              : 'Nenhum usuário cadastrado'
          }
          message={
            isFiltered
              ? 'Nenhum usuário corresponde aos filtros selecionados. Ajuste ou limpe os filtros para tentar novamente.'
              : 'Ainda não há usuários cadastrados no sistema.'
          }
        />
      ) : (
        <ul aria-label="Usuários cadastrados" className="space-y-3">
          {visibleUsers.map((managedUser) => (
            <UserListItem
              key={managedUser.id}
              user={managedUser}
              isCurrentUser={currentUser?.id === managedUser.id}
              isTogglingStatus={
                toggleStatus.isPending &&
                toggleStatus.variables?.id === managedUser.id
              }
              onEdit={(selected) => {
                setFeedback(null);
                setEditor({ mode: 'edit', user: selected });
              }}
              onToggleStatus={handleToggleStatus}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
