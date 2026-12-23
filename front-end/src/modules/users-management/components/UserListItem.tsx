import { formatPhoneInput } from '../../../shared/formatters/phone-formatter';
import type { UserRole } from '../../auth/auth.types';
import type { ManagedUser } from '../users-management.api';

export const USER_MANAGEMENT_ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrador',
  EMPLOYEE: 'Funcionário',
  CUSTOMER: 'Cliente',
};

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  ADMIN: 'border border-amber-300 bg-amber-100 text-amber-900',
  EMPLOYEE: 'bg-stone-200 text-stone-800',
  CUSTOMER: 'border border-stone-300 bg-stone-100 text-stone-700',
};

interface UserListItemProps {
  user: ManagedUser;
  isCurrentUser: boolean;
  isTogglingStatus: boolean;
  onEdit: (user: ManagedUser) => void;
  onToggleStatus: (user: ManagedUser) => void;
}

export function UserListItem({
  user,
  isCurrentUser,
  isTogglingStatus,
  onEdit,
  onToggleStatus,
}: UserListItemProps) {
  const containerClass = user.isActive
    ? 'border-stone-200 bg-white'
    : 'border-dashed border-stone-300 bg-stone-100 opacity-80';
  const isSelfDeactivationBlocked = isCurrentUser && user.isActive;
  const selfProtectionNoticeId = `self-protection-${user.id}`;
  const formattedPhone = formatPhoneInput(user.phone) || user.phone;

  return (
    <li
      aria-label={user.name}
      className={`flex flex-col gap-3 rounded-xl border p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between ${containerClass}`}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-stone-950">{user.name}</h3>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ROLE_BADGE_STYLES[user.role]}`}
          >
            {USER_MANAGEMENT_ROLE_LABELS[user.role]}
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              user.isActive
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-stone-300 text-stone-800'
            }`}
          >
            {user.isActive ? 'Ativo' : 'Inativo'}
          </span>
          {isCurrentUser ? (
            <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-semibold text-stone-950">
              Sua conta
            </span>
          ) : null}
        </div>

        <p className="break-all text-sm text-stone-700">
          {user.email} · {formattedPhone}
        </p>

        {isSelfDeactivationBlocked ? (
          <p
            id={selfProtectionNoticeId}
            className="text-xs font-medium text-amber-800"
          >
            Você não pode desativar a própria conta de administrador.
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={() => onEdit(user)}
          aria-label={`Editar ${user.name}`}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-100"
        >
          Editar
        </button>
        <button
          type="button"
          disabled={isTogglingStatus || isSelfDeactivationBlocked}
          aria-describedby={
            isSelfDeactivationBlocked ? selfProtectionNoticeId : undefined
          }
          onClick={() => onToggleStatus(user)}
          aria-label={`${user.isActive ? 'Desativar' : 'Reativar'} ${user.name}`}
          className="rounded-lg bg-stone-950 px-3 py-2 text-sm font-semibold text-stone-50 hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {user.isActive ? 'Desativar' : 'Reativar'}
        </button>
      </div>
    </li>
  );
}
