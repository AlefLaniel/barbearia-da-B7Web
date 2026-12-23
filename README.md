# Sistema de Barbearia B7Web

Aplicação 100% local para agendamento de serviços, autoatendimento de clientes, operação de recepção e gestão administrativa de uma barbearia. O monorepo contém uma API REST em Fastify/Prisma/SQLite com autenticação JWT (`HS256` nativo via `node:crypto`) e controle de acesso por perfil (**RBAC**), integrada a uma SPA em React/Vite.

## Requisitos

- Node.js 24.x (compatível com `v20+`) e npm.
- Não é necessário Docker, banco externo nem provedor de identidade em nuvem: o SQLite e a criptografia (`scrypt` + JWT `HS256`) rodam localmente.

## Estrutura

- [`back-end/`](./back-end/): API REST, autenticação JWT/RBAC, banco SQLite, migrations, seed e suíte de testes.
- [`front-end/`](./front-end/): interface web autenticada com visão por perfil (`CUSTOMER`, `EMPLOYEE` e `ADMIN`).
- [`.docs/prd.md`](./.docs/prd.md): especificação da Fase 1 (catálogo, disponibilidade, agendamento e agenda).
- [`.docs/prd2.md`](./.docs/prd2.md): especificação da Fase 2 (autenticação JWT, RBAC, Meus Agendamentos e Gestão de Equipe).

## Executar localmente do zero

Abra dois terminais na raiz do repositório, um para cada aplicação.

### 1. Preparar e iniciar a API (`back-end/`)

No primeiro terminal:

```powershell
cd back-end
npm ci
Copy-Item .env.example .env
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

No macOS/Linux, substitua `Copy-Item .env.example .env` por `cp .env.example .env`.
O seed configura o expediente de segunda a sábado (`09:00` às `19:00`, intervalos de `30` min), domingo fechado, quatro serviços iniciais e três contas locais prontas para teste.

- API: `http://localhost:3333`
- Healthcheck: `http://localhost:3333/api/health`
- Swagger UI: `http://localhost:3333/docs`
- Especificação OpenAPI em JSON: `http://localhost:3333/docs/json`

### 2. Preparar e iniciar a interface (`front-end/`)

No segundo terminal, a partir da raiz:

```powershell
cd front-end
npm ci
Copy-Item .env.example .env
npm run dev
```

No macOS/Linux, use `cp .env.example .env` no lugar de `Copy-Item`.
Abra `http://localhost:5173`. Mantenha o host `localhost` nos dois endereços para que a origem do navegador corresponda ao `CORS_ORIGIN` configurado na API.

### Variáveis de ambiente principais

| Configuração | Padrão (`.env.example`) | Arquivo |
| --- | --- | --- |
| Porta HTTP da API | `3333` | `back-end/.env` (`PORT`) |
| Origem permitida pelo CORS | `http://localhost:5173` | `back-end/.env` (`CORS_ORIGIN`) |
| Banco SQLite local | `file:./dev.db` | `back-end/.env` (`DATABASE_URL`, relativo a `back-end/prisma/`) |
| Fuso horário da barbearia | `America/Sao_Paulo` | `back-end/.env` (`BARBERSHOP_TIMEZONE`) |
| Segredo HMAC do JWT (`HS256`) | String local com mín. 32 caracteres | `back-end/.env` (`JWT_SECRET`) |
| Expiração do token JWT (segundos) | `86400` (24 horas) | `back-end/.env` (`JWT_EXPIRES_IN_SECONDS`) |
| URL base consumida pela SPA | `http://localhost:3333/api` | `front-end/.env` (`VITE_API_BASE_URL`) |

## Contas locais de teste (Seed)

Ao rodar `npm run prisma:seed` em `back-end/`, as três contas abaixo ficam disponíveis para login imediato tanto na SPA (`http://localhost:5173/login`) quanto na API:

| Perfil (`role`) | Papel no Sistema | E-mail | Senha Local (Seed) | Telefone | Rota Inicial Pós-Login |
| --- | --- | --- | --- | --- | --- |
| `ADMIN` | Controle total (agenda, serviços, expediente, equipe e modo recepção) | `admin@barbeariab7.local` | `Admin@123` | `11999990001` | `/admin/agenda` |
| `EMPLOYEE` | Operação da agenda única da barbearia e agendamento em modo recepção | `funcionario@barbeariab7.local` | `Func@123` | `11999990002` | `/admin/agenda` |
| `CUSTOMER` | Autoatendimento, agendamento com pré-preenchimento e gestão dos próprios horários | `cliente@barbeariab7.local` | `Cliente@123` | `11999990003` | `/` |

> **Nota de segurança:** As credenciais acima e o `JWT_SECRET` de `.env.example` são exclusivamente fictícios para desenvolvimento e testes locais. Em produção, defina segredos fortes via variáveis de ambiente.

## Como autenticar no Swagger (`/docs`) com `Bearer <token>`

1. Com o `back-end` em execução, abra `http://localhost:3333/docs`.
2. Na seção **Auth**, expanda `POST /api/auth/login` (ou `POST /api/auth/register`), clique em **Try it out** e envie as credenciais de um dos perfis acima (ex.: `admin@barbeariab7.local` / `Admin@123`).
3. Copie o valor do campo `token` retornado no JSON de resposta (`200 OK`).
4. Clique no botão **Authorize** no topo direito da página `/docs`.
5. No campo **`bearerAuth (http, Bearer)`**, cole **apenas o `<token>`** (sem digitar o prefixo `Bearer `, pois o Swagger UI já envia automaticamente o cabeçalho `Authorization: Bearer <token>`) e clique em **Authorize** → **Close**.
6. Agora todas as rotas protegidas exibidas com cadeado enviarão o token JWT nas chamadas de teste. Para trocar de perfil, clique novamente em **Authorize** → **Logout** e autentique outro token.

## Matriz de Permissões por Perfil (RBAC)

### API REST (`back-end/`)

Todas as rotas de domínio usam o prefixo `/api` e retornam erros padronizados `{ "error": { "code": "...", "message": "..." } }`. Em toda requisição autenticada, o `auth-guard` confirma `isActive === true` no banco — desativar um usuário revoga imediatamente o acesso de tokens já emitidos (`401 UNAUTHORIZED`).

| Endpoint | Visitante (Sem Token) | `CUSTOMER` | `EMPLOYEE` | `ADMIN` |
| :--- | :---: | :---: | :---: | :---: |
| `GET /api/health` e `GET /docs` | ✅ | ✅ | ✅ | ✅ |
| `POST /api/auth/register` | ✅ (cria `CUSTOMER`) | ✅ | ✅ | ✅ |
| `POST /api/auth/login` | ✅ | ✅ | ✅ | ✅ |
| `GET /api/auth/me` | ❌ `401` | ✅ | ✅ | ✅ |
| `GET /api/services` (somente ativos) | ✅ | ✅ | ✅ | ✅ |
| `GET /api/services?includeInactive=true` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `POST /api/services` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `PATCH /api/services/:id` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `PATCH /api/services/:id/deactivate\|activate` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `GET /api/business-hours` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `PUT /api/business-hours` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `GET /api/availability` | ✅ | ✅ | ✅ | ✅ |
| `POST /api/appointments` | ❌ `401` | ✅ (`customerId = user.id`) | ✅ (`customerId = null`) | ✅ (`customerId = null`) |
| `GET /api/appointments/me` | ❌ `401` | ✅ (próprios) | ✅ (próprios) | ✅ (próprios) |
| `GET /api/appointments` (agenda geral) | ❌ `401` | ❌ `403` | ✅ | ✅ |
| `PATCH /api/appointments/:id/cancel` | ❌ `401` | ⚠️ Somente próprios (`403` se alheio) | ✅ | ✅ |
| `POST /api/appointments/cancel` | ❌ `401` | ⚠️ Somente próprios (`403` se alheio) | ✅ | ✅ |
| `GET/POST/PATCH /api/users*` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |

> **Regra de propriedade (Anti-IDOR):** Um agendamento pertence a um `CUSTOMER` quando `customerId === user.id` ou quando foi registrado na recepção/legado (`customerId === null`) com o mesmo telefone normalizado (`customerPhone === user.phone`). Tentativas de cancelar horários de terceiros retornam `403 FORBIDDEN`.

### Rotas da Interface (`front-end/`)

Visitantes não autenticados acessam apenas `/login` e `/cadastro` (qualquer outra rota redireciona para `/login`).

| Rota | Perfis Autorizados | Finalidade |
| --- | --- | --- |
| `/login` | Visitante (`GuestOnlyRoute`) | Autenticação por e-mail e senha |
| `/cadastro` | Visitante (`GuestOnlyRoute`) | Auto-cadastro público de cliente (`CUSTOMER`) |
| `/` | `CUSTOMER`, `EMPLOYEE`, `ADMIN` | Agendamento (pré-preenchido para `CUSTOMER`; **Modo Recepção** em branco para `EMPLOYEE`/`ADMIN`) |
| `/meus-agendamentos` | `CUSTOMER` | Lista de agendamentos ativos, histórico opcional (`?includeHistory=true`) e cancelamento próprio |
| `/cancelar` | `CUSTOMER` | Cancelamento de agendamento próprio por telefone + data/hora ou por ID |
| `/admin/agenda` | `EMPLOYEE`, `ADMIN` | Agenda futura geral da barbearia, filtros por data/cliente e cancelamento operacional |
| `/admin/servicos` | `ADMIN` | Cadastro, edição e ativação/desativação lógica de serviços |
| `/admin/expediente` | `ADMIN` | Configuração do horário de funcionamento dos 7 dias da semana |
| `/admin/equipe` | `ADMIN` | Gestão de funcionários e administradores (criação, filtros, edição, senha e ativação/desativação) |

## Testes, verificação de tipos e builds

Execute os comandos na pasta de cada projeto:

| Projeto | Testes | Tipos | Build |
| --- | --- | --- | --- |
| Back-end (`back-end/`) | `npm test` | `npm run typecheck` | `npm run build` |
| Front-end (`front-end/`) | `npm test` | `npm run typecheck` | `npm run build` |

Para servir o build de produção da interface localmente, execute `npm run preview` em `front-end/` após `npm run build`.
Consulte [`back-end/README.md`](./back-end/README.md) e [`front-end/README.md`](./front-end/README.md) para detalhes específicos de cada aplicação.
