# Front-end — Barbearia B7Web

SPA em React 19, Vite, TypeScript, Tailwind CSS, React Router e TanStack Query, integrada à API local em `back-end/` com autenticação JWT (`Bearer`), separação de navegação e rotas por perfil (**RBAC**), autoatendimento do cliente, **Modo Recepção** para a equipe e painel administrativo completo.

## Requisitos

- Node.js 24.x (compatível com `v20+`) e npm.
- API iniciada em `http://localhost:3333` com migrations e seed aplicados (consulte [`back-end/README.md`](../back-end/README.md)).
- Não é necessário Docker.

## Rodar localmente do zero

1. Inicie o `back-end` em um terminal seguindo [`back-end/README.md`](../back-end/README.md) (`npm ci`, cópia do `.env`, `npm run prisma:migrate`, `npm run prisma:seed` e `npm run dev`).
2. Em outro terminal, entre em `front-end/` e instale as dependências:

   ```powershell
   cd front-end
   npm ci
   ```

3. Crie o arquivo local `.env`:

   ```powershell
   Copy-Item .env.example .env
   ```

   No macOS/Linux, use `cp .env.example .env`.
4. Confira a URL base da API em `front-end/.env`:

   ```dotenv
   VITE_API_BASE_URL=http://localhost:3333/api
   ```

5. Inicie o servidor de desenvolvimento e acesse `http://localhost:5173`:

   ```powershell
   npm run dev
   ```

Use `localhost` nos dois servidores para manter a correspondência exata com `CORS_ORIGIN="http://localhost:5173"` no `back-end/.env`. A variável `VITE_API_BASE_URL` deve apontar para o prefixo `/api` (sem barra final).

## Contas locais de teste (Seed)

Com o seed do `back-end` aplicado, utilize qualquer uma das contas abaixo em `http://localhost:5173/login` (ou crie uma nova conta de cliente em `/cadastro`):

| Perfil (`role`) | Badge na UI | E-mail | Senha Local (Seed) | Rota Inicial Pós-Login |
| --- | --- | --- | --- | --- |
| `ADMIN` | `Admin` | `admin@barbeariab7.local` | `Admin@123` | `/admin/agenda` |
| `EMPLOYEE` | `Funcionário` | `funcionario@barbeariab7.local` | `Func@123` | `/admin/agenda` |
| `CUSTOMER` | `Cliente` | `cliente@barbeariab7.local` | `Cliente@123` | `/` |

> Para inspecionar ou testar manualmente os endpoints autenticados fora da SPA, abra o Swagger em `http://localhost:3333/docs`, execute `POST /api/auth/login`, copie o `token` e clique no botão **Authorize** (`bearerAuth`, colando apenas o `<token>` para envio automático de `Authorization: Bearer <token>`).

## Matriz de Rotas e Permissões na SPA

Todas as telas internas exigem sessão autenticada (`RoleGuard`). Visitantes sem token são redirecionados para `/login`; usuários já autenticados que acessam `/login` ou `/cadastro` são redirecionados para a rota inicial do seu perfil (`GuestOnlyRoute`). Ao sair (**Sair**) ou receber `401` em uma rota protegida, o token é removido do `localStorage` e o cache do TanStack Query é limpo (`queryClient.clear()`).

| Rota | `CUSTOMER` | `EMPLOYEE` | `ADMIN` | Comportamento da Tela |
| --- | :---: | :---: | :---: | --- |
| `/login` | Redireciona p/ `/` | Redireciona p/ `/admin/agenda` | Redireciona p/ `/admin/agenda` | Login com e-mail e senha |
| `/cadastro` | Redireciona p/ `/` | Redireciona p/ `/admin/agenda` | Redireciona p/ `/admin/agenda` | Auto-cadastro público de cliente (`CUSTOMER`) |
| `/` | ✅ (Pré-preenchido) | ✅ (Modo Recepção) | ✅ (Modo Recepção) | Agendamento: pré-preenche dados da conta para `CUSTOMER` (`customerId = user.id`) e abre em branco com aviso de **Modo Recepção** para `EMPLOYEE`/`ADMIN` (`customerId = null`) |
| `/meus-agendamentos` | ✅ | ❌ (`/admin/agenda`) | ❌ (`/admin/agenda`) | Lista horários futuros confirmados do cliente, alterna histórico (`?includeHistory=true`) e permite cancelar agendamentos próprios |
| `/cancelar` | ✅ | ❌ (`/admin/agenda`) | ❌ (`/admin/agenda`) | Cancelamento de agendamento próprio por telefone + data/hora ou por UUID |
| `/admin/agenda` | ❌ (`/`) | ✅ | ✅ | Consulta da agenda futura da barbearia com filtros combináveis (`date` e `customer`) e cancelamento operacional |
| `/admin/servicos` | ❌ (`/`) | ❌ (`/admin/agenda`) | ✅ | Cadastro, edição e ativação/desativação de serviços |
| `/admin/expediente` | ❌ (`/`) | ❌ (`/admin/agenda`) | ✅ | Configuração do expediente semanal (Domingo a Sábado) |
| `/admin/equipe` | ❌ (`/`) | ❌ (`/admin/agenda`) | ✅ | Gestão de funcionários e administradores (listagem com filtros, criação, edição, redefinição de senha e ativação/desativação com bloqueio de auto-desativação) |

## Endpoints consumidos pela interface

Todos os caminhos abaixo são relativos a `VITE_API_BASE_URL` (`http://localhost:3333/api`):

| Módulo | Requisições | Autenticação / Perfil |
| --- | --- | --- |
| Sessão (`auth`) | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | Registro/login públicos; `/auth/me` exige `Bearer <token>` |
| Agendamento (`booking`) | `GET /services`, `GET /availability`, `POST /appointments` | Consulta pública; `POST /appointments` exige `CUSTOMER`, `EMPLOYEE` ou `ADMIN` |
| Área do Cliente (`customer-appointments`) | `GET /appointments/me`, `PATCH /appointments/:id/cancel`, `POST /appointments/cancel` | `CUSTOMER` (restrito aos agendamentos próprios — anti-IDOR) |
| Agenda Operacional (`schedule-management`) | `GET /appointments`, `PATCH /appointments/:id/cancel` | `EMPLOYEE` e `ADMIN` |
| Catálogo de Serviços (`services-management`) | `GET /services?includeInactive=true`, `POST /services`, `PATCH /services/:id`, `PATCH /services/:id/activate\|deactivate` | Exclusivo `ADMIN` |
| Expediente (`schedule-management`) | `GET /business-hours`, `PUT /business-hours` | Exclusivo `ADMIN` |
| Equipe (`users-management`) | `GET /users`, `POST /users`, `PATCH /users/:id`, `PATCH /users/:id/activate\|deactivate` | Exclusivo `ADMIN` |

## Comandos

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento Vite (`http://localhost:5173`) |
| `npm test` | Executa a suíte de testes automatizados (Vitest + React Testing Library) |
| `npm run typecheck` | Executa verificação estática de tipos (`tsc --noEmit`) |
| `npm run build` | Valida tipos e gera o build de produção em `dist/` |
| `npm run preview` | Serve localmente o build de produção gerado em `dist/` |
