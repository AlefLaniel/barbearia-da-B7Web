# PRD 2 e Plano de Implementação — Autenticação JWT, RBAC e Gestão de Equipe (`barbearia-da-B7Web`)

> **Documento vivo de especificação e engenharia — Fase 2.**
> Este documento dá continuidade ao [prd.md](./prd.md) (**Fase 1**, cujas etapas `B1–B5` e `F1–F5` já estão implementadas no repositório). Aqui ficam especificados os requisitos funcionais e não funcionais, as decisões arquiteturais, a evolução da modelagem de dados, os contratos da API REST, a matriz de permissões por perfil (**RBAC**) e o plano incremental de implementação separado entre `back-end/` (`B6–B8`), `front-end/` (`F6–F8`) e integração ponta a ponta (`I2`), com prompts prontos para execução em novas sessões de chat.

---

## 1. Visão Geral da Fase 2 e Objetivos

### 1.1 Contexto e Propósito
Com a **Fase 1** concluída, o sistema já opera de ponta a ponta com catálogo de serviços, configuração de expediente, cálculo de disponibilidade, criação transacional de agendamentos, cancelamento (por ID e por telefone + data/hora) e painel de agenda futura com filtros.

A **Fase 2** introduz **autenticação JWT**, **controle de acesso por perfil (RBAC)** e **gestão de equipe**, garantindo que cada usuário acesse apenas as telas e operações correspondentes ao seu papel, sem depender de nenhum serviço externo de identidade ou infraestrutura em nuvem — mantendo execução **100% local**.

### 1.2 Objetivos Principais
1. **Autenticação JWT 100% Local**: Disponibilizar auto-cadastro de clientes, login com e-mail e senha e consulta do perfil autenticado (`GET /api/auth/me`) utilizando recursos nativos do Node.js (`node:crypto`), sem dependências externas pesadas ou serviços em nuvem.
2. **Separação de Ambientes por Perfil (RBAC)**: Exigir login nas telas do `front-end/` e exibir menus, rotas e ações específicos para **Cliente**, **Funcionário** e **Administrador**, mantendo atalho de agendamento em **modo recepção** para `EMPLOYEE` e `ADMIN`.
3. **Gestão de Equipe pelo Administrador**: Permitir ao `ADMIN` cadastrar, listar, filtrar, editar, redefinir senha e ativar/desativar contas de `EMPLOYEE` e `ADMIN` em `/admin/equipe`.
4. **Autonomia e Segurança do Cliente**: Oferecer a tela **Meus Agendamentos** (`/meus-agendamentos`), pré-preenchimento de dados no agendamento e proteção contra cancelamento de agendamentos de terceiros (**prevenção de IDOR**).
5. **Compatibilidade com Integrações de Consulta**: Manter públicos (sem JWT) apenas os endpoints essenciais de consulta (`GET /api/health`, `GET /docs`, `GET /api/services` somente ativos, `GET /api/availability`), além de `POST /api/auth/register` e `POST /api/auth/login`.

### 1.3 Perfis de Usuário

| Perfil (Negócio) | Identificador (`role`) | Papel no Sistema | Rota Inicial Pós-Login |
| :--- | :--- | :--- | :--- |
| **Cliente** | `CUSTOMER` | Auto-cadastro público, agendamento com dados pré-preenchidos, consulta e cancelamento apenas dos próprios agendamentos | `/` |
| **Funcionário** | `EMPLOYEE` | Operação da agenda única da barbearia (consultar, filtrar e cancelar atendimentos) e atalho para agendar em modo recepção | `/admin/agenda` |
| **Administrador** | `ADMIN` | Controle total: agenda, serviços, expediente, gestão de equipe/usuários e atalho para agendar em modo recepção | `/admin/agenda` |

---

## 2. Premissas e Decisões de Produto/Arquitetura

As decisões abaixo consolidam o alinhamento funcional e técnico desta Fase 2:

1. **Criptografia Nativa (`node:crypto`) para `scrypt` e JWT `HS256` (Zero Dependências Extras)**:
   - O hash de senhas utiliza `scrypt` nativo com salt aleatório de 16 bytes e comparação em tempo constante (`timingSafeEqual`), persistido no formato `scrypt$<saltHex>$<hashHex>`.
   - A geração e verificação de JWT padrão **RFC 7519** (`HS256`) utiliza `createHmac('sha256', secret)` + `timingSafeEqual` + encoding `base64url`, validando estritamente `header.alg === "HS256"`, expiração (`exp`) e o schema Zod das claims (`sub`, `role`, `email`, `name`, `iat`, `exp`).
   - Configuração via variáveis de ambiente `JWT_SECRET` (mínimo 32 caracteres) e `JWT_EXPIRES_IN_SECONDS` (padrão `86400` = 24 horas).
   - *Justificativa*: Elimina instalação de pacotes externos ou compilação de binários C++ nativos, garantindo portabilidade e execução imediata no Windows, Linux e macOS.

2. **Perfil `EMPLOYEE` em Agenda Única (Sem Multi-Barbeiro)**:
   - O perfil `EMPLOYEE` atua como operador da agenda única já existente no MVP (`Fase 1`), sem seleção de barbeiro no agendamento.
   - `EMPLOYEE` acessa `/admin/agenda` para consultar, filtrar e cancelar atendimentos e dispõe do atalho para `/` (**Agendar**), mas **não** vê nem acessa `/admin/servicos`, `/admin/expediente` ou `/admin/equipe`.
   - *Justificativa*: Mantém a evolução incremental, preserva integralmente o algoritmo de disponibilidade já validado na Fase 1 e evita complexidade prematura no schema.

3. **Login Obrigatório na SPA + Atalho de Agendamento em Modo Recepção**:
   - Visitantes não autenticados acessam exclusivamente `/login` e `/cadastro`. Qualquer outra URL redireciona automaticamente para `/login`.
   - Usuários já autenticados que acessarem `/login` ou `/cadastro` são redirecionados para a página inicial do próprio perfil (`/` para `CUSTOMER`; `/admin/agenda` para `EMPLOYEE` e `ADMIN`).
   - Na rota `/` (**Agendar**):
     - **`CUSTOMER`**: os campos `customerName`, `customerPhone` e `customerEmail` vêm pré-preenchidos com os dados da conta autenticada (editáveis se necessário) e o agendamento é vinculado a `customerId = user.id`.
     - **`EMPLOYEE` / `ADMIN` (Modo Recepção)**: o formulário inicia em branco para agendamento em nome de qualquer cliente, exibindo aviso contextual de modo recepção e gravando `customerId = null`.
   - Ao clicar em **Sair** no cabeçalho (`AppLayout.tsx`), o token é removido do armazenamento local e `queryClient.clear()` é executado imediatamente para evitar vazamento de dados em cache entre sessões.

4. **Política de Rotas Públicas vs. Protegidas na API (`back-end/`)**:
   - **Públicas (sem JWT)**: `GET /api/health`, Swagger `/docs`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/services` (apenas quando `includeInactive` for `false` ou omitido) e `GET /api/availability`.
   - **Protegidas por JWT + RBAC**: `GET /api/auth/me`, `GET /api/services?includeInactive=true` (`ADMIN`), CRUD/ativação de serviços (`ADMIN`), leitura/atualização de expediente (`ADMIN`), listagem geral de agendamentos (`EMPLOYEE`/`ADMIN`), listagem própria (`GET /api/appointments/me`), criação de agendamentos (`CUSTOMER`/`EMPLOYEE`/`ADMIN`), cancelamentos (com verificação de posse para `CUSTOMER`) e módulo completo de usuários (`/api/users`, exclusivo `ADMIN`).

5. **Desativação Lógica com Revogação Imediata e Proteção contra Auto-bloqueio**:
   - Usuários **nunca** sofrem exclusão física (`DELETE`). A desativação marca `isActive = false`, preservando integridade referencial e rastreabilidade de agendamentos vinculados.
   - Em toda requisição autenticada, o `auth-guard` consulta o usuário no banco e confirma `isActive === true`. Assim, ao desativar uma conta, mesmo tokens JWT ainda dentro da validade são rejeitados imediatamente com `401 Unauthorized` (e o `role` vigente é sempre refletido a partir do banco).
   - O `ADMIN` autenticado é impedido de desativar a própria conta ou rebaixar o próprio `role` (`422 Unprocessable Entity` com código `SELF_ACTION_FORBIDDEN`).

---

## 3. Requisitos Funcionais e Critérios de Aceite

### RF06 — Autenticação JWT e Auto-cadastro de Clientes
- **Descrição**: Permitir que visitantes criem uma conta de cliente (`CUSTOMER`), realizem login com e-mail e senha e recuperem os dados da sessão atual via token JWT.
- **Critérios de Aceite**:
  - `POST /api/auth/register` recebe `{ name, email, phone, password }`, normaliza `email` (lowercase + trim) e `phone` (apenas dígitos via `phone-normalizer.ts`), ignora/rejeita qualquer tentativa de enviar `role` no payload e cria **sempre** o usuário com `role = "CUSTOMER"` e `isActive = true`.
  - Se o `email` já estiver cadastrado, retorna `409 Conflict` (`EMAIL_ALREADY_EXISTS`).
  - `POST /api/auth/register` e `POST /api/auth/login` retornam `{ token, user }` (sem nunca expor `passwordHash`).
  - `POST /api/auth/login` retorna `401 Unauthorized` (`INVALID_CREDENTIALS`) para e-mail inexistente ou senha incorreta, sem revelar qual campo falhou; contas desativadas retornam `403 Forbidden` (`USER_INACTIVE`).
  - `GET /api/auth/me` exige header `Authorization: Bearer <token>` válido e usuário ativo, retornando os dados públicos do usuário autenticado.

### RF07 — Controle de Acesso por Perfil (RBAC) e Separação de Ambientes
- **Descrição**: Garantir isolamento de navegação, rotas e operações na API e na SPA conforme o perfil autenticado (`CUSTOMER`, `EMPLOYEE`, `ADMIN`).
- **Critérios de Aceite**:
  - Requisições sem token ou com token inválido/expirado/de usuário inativo em rotas protegidas retornam `401 Unauthorized`.
  - Requisições com token válido, porém de perfil não autorizado, retornam `403 Forbidden`.
  - No `front-end/`, `RoleGuard` bloqueia o acesso direto via URL a rotas fora do perfil do usuário, redirecionando para a rota inicial permitida.
  - O `AppLayout` renderiza somente os links autorizados para o perfil logado, exibe o nome e o badge (`Cliente`, `Funcionário` ou `Admin`) e disponibiliza o botão **Sair**.
  - `EMPLOYEE` e `ADMIN` visualizam o atalho para `/` (**Agendar**) operando em modo recepção.

### RF08 — Gestão de Equipe e Usuários (`ADMIN`)
- **Descrição**: Permitir ao administrador gerenciar usuários do sistema (especialmente `EMPLOYEE` e `ADMIN`, além de consultar `CUSTOMER`), sem exclusão física.
- **Critérios de Aceite**:
  - `GET /api/users` (exclusivo `ADMIN`) lista usuários sem `passwordHash`, ordenados alfabeticamente por `name`, com filtros combináveis `?role=CUSTOMER|EMPLOYEE|ADMIN`, `?includeInactive=true` (padrão `false`) e `?search=<termo>` (busca parcial case-insensitive em `name`/`email` ou dígitos em `phone`).
  - `POST /api/users` (exclusivo `ADMIN`) cria usuário com `role` explícito (`EMPLOYEE` ou `ADMIN`, padrão `EMPLOYEE`), validando unicidade de e-mail (`409`).
  - `PATCH /api/users/:id` permite atualizar `name`, `email`, `phone`, `role` e opcionalmente redefinir `password`.
  - `PATCH /api/users/:id/deactivate` e `PATCH /api/users/:id/activate` alternam `isActive`.
  - O `ADMIN` autenticado não pode desativar a própria conta nem alterar o próprio `role` para algo diferente de `ADMIN` (`422 SELF_ACTION_FORBIDDEN`).

### RF09 — Criação de Agendamento Autenticada (Vínculo de Cliente vs. Modo Recepção)
- **Descrição**: Exigir autenticação para `POST /api/appointments`, diferenciando o comportamento conforme o perfil de quem realiza o agendamento.
- **Critérios de Aceite**:
  - Quando `role === "CUSTOMER"`, o `back-end` vincula automaticamente `customerId = user.id` (ignorando qualquer `customerId` vindo no body).
  - Quando `role === "EMPLOYEE"` ou `role === "ADMIN"`, o `back-end` grava `customerId = null`, preservando o fluxo de agendamento para terceiros na recepção.
  - Todas as regras transacionais da Fase 1 (serviço ativo, horário futuro, expediente e não sobreposição) permanecem inalteradas.
  - Na rota `/`, o formulário pré-preenche nome, telefone e e-mail para `CUSTOMER` e abre em branco (com aviso de modo recepção) para `EMPLOYEE` e `ADMIN`.

### RF10 — Consulta "Meus Agendamentos" e Proteção de Posse no Cancelamento (Anti-IDOR)
- **Descrição**: Permitir que o cliente consulte os próprios agendamentos sem depender do painel administrativo e garantir que nenhum cliente cancele agendamentos de terceiros.
- **Critérios de Aceite**:
  - `GET /api/appointments/me` retorna os agendamentos pertencentes ao usuário autenticado segundo a regra de propriedade (`customerId === user.id` ou `(customerId === null && customerPhone === user.phone)`).
  - Por padrão, `GET /api/appointments/me` retorna apenas agendamentos futuros ativos (`startAt >= agora` e `status = "SCHEDULED"`), ordenados por `startAt ASC`; com `?includeHistory=true`, inclui também passados e cancelados ordenados por `startAt DESC`.
  - `GET /api/appointments` (listagem geral) passa a ser exclusiva de `EMPLOYEE` e `ADMIN` (`403` para `CUSTOMER`).
  - Em `PATCH /api/appointments/:id/cancel` e `POST /api/appointments/cancel`:
    - `EMPLOYEE` e `ADMIN` podem cancelar qualquer agendamento.
    - `CUSTOMER` só pode cancelar agendamentos próprios segundo a mesma regra de propriedade; caso tente cancelar um agendamento de outro cliente, recebe `403 Forbidden` (`FORBIDDEN`).
  - No `front-end/`, a rota `/meus-agendamentos` permite ao cliente visualizar horários ativos, alternar exibição do histórico e cancelar com confirmação explícita.

---

## 4. Requisitos Não-Funcionais Complementares

- **RNF06 — Segurança de Credenciais, Tokens e Cache**:
  - Senhas com no mínimo 6 caracteres (validadas com Zod no back-end e no front-end) e nunca armazenadas ou logadas em texto puro.
  - Comparações de hash (`scrypt`) e assinatura JWT (`HS256`) obrigatoriamente executadas com `crypto.timingSafeEqual`.
  - Nenhum endpoint ou resposta de erro pode expor `passwordHash`, `JWT_SECRET` ou stack trace.
  - Respostas `401` na SPA (exceto na própria tentativa de login/cadastro) limpam o token inválido e redirecionam para `/login`.
  - Logout limpa integralmente o cache do TanStack Query (`queryClient.clear()`).

- **RNF07 — Execução 100% Local e Contas de Seed**:
  - O `prisma/seed.ts` deve criar (de forma idempotente via `upsert` por `email`) 3 contas prontas para testes locais:

| Perfil | E-mail | Senha Local (Seed) | Telefone |
| :--- | :--- | :--- | :--- |
| `ADMIN` | `admin@barbeariab7.local` | `Admin@123` | `11999990001` |
| `EMPLOYEE` | `funcionario@barbeariab7.local` | `Func@123` | `11999990002` |
| `CUSTOMER` | `cliente@barbeariab7.local` | `Cliente@123` | `11999990003` |

  - As senhas acima são exclusivamente fictícias para ambiente local de desenvolvimento e devem ser documentadas nos arquivos `.md` de instrução. Em produção, `JWT_SECRET` e credenciais administrativas devem ser definidos de forma segura via ambiente.

- **RNF08 — Compatibilidade Retroativa com SQLite e Suíte de Testes**:
  - A nova migration deve ser aditiva (`CREATE TABLE "users"`, adição da coluna opcional `customerId` em `appointments` com `ON DELETE SET NULL`), compatível com o executor de migrations de `back-end/tests/support/sqlite-test-db.ts` (que divide instruções SQL por `;`).
  - Agendamentos criados antes da Fase 2 permanecem válidos com `customerId = null` e continuam conciliáveis pelo telefone normalizado.

- **RNF09 — Usabilidade, Acessibilidade e Consistência Visual**:
  - As novas telas (`/login`, `/cadastro`, `/meus-agendamentos`, `/admin/equipe`) devem preservar a paleta (`stone` + `amber`), tipografia, cards, `FeedbackBanner`, acessibilidade por teclado, rótulos semânticos e responsividade mobile-first estabelecidos nas etapas `F1–F5`.

---

## 5. Decisões Técnicas da Stack na Fase 2

| Componente | Abordagem Escolhida | Justificativa Técnica |
| :--- | :--- | :--- |
| **Hash de Senha** | `node:crypto` (`scrypt` + `randomBytes(16)` + `timingSafeEqual`) | Criptografia forte nativa do Node.js, sem dependência de binários externos ou compilação C++ no Windows. |
| **Tokens JWT** | `node:crypto` (`HS256` RFC 7519 com `base64url` + `createHmac` + `timingSafeEqual`) + validação de claims com Zod | Implementação compacta, auditável, tipada e livre de novas dependências em `package.json`. |
| **Autorização no Fastify** | Hooks `preHandler` (`authenticateJwt`, `optionalAuthenticateJwt`, `requireRoles`) | Integração natural com o ciclo de vida do Fastify e reuso direto em todas as rotas de domínio. |
| **Swagger / OpenAPI** | `components.securitySchemes.bearerAuth` em `app.ts` | Habilita o botão **Authorize** em `/docs`, mantendo testes manuais rápidos da API autenticada. |
| **Sessão no Front-end** | `AuthContext` + `token-storage.ts` (`localStorage`) + provedor de token e callback `onUnauthorized` no `apiClient` | Simples para SPA desacoplada, evita dependência de cookies cross-origin no ambiente local (`5173` -> `3333`) e mantém desacoplamento total entre infraestrutura HTTP e React. |

---

## 6. Evolução da Arquitetura e Organização de Diretórios

### 6.1 Visão Arquitetural da Fase 2

```mermaid
flowchart LR
    Spa["Front-end SPA (React + AuthContext)"] -->|"HTTP/JSON + Bearer JWT"| Api["API REST Fastify (/api + /docs)"]
    Api --> Public["Rotas Públicas (health, login, register, services ativos, availability)"]
    Api --> Guard["Auth Guard (JWT HS256 + isActive + RBAC)"]
    Guard --> Modules["Módulos Protegidos (auth/me, users, services admin, business-hours, appointments)"]
    Public --> Prisma["Prisma ORM"]
    Modules --> Prisma
    Prisma --> Db[("SQLite Local (dev.db)")]
```

### 6.2 Novos Arquivos e Alterações em `back-end/`

```text
back-end/
├── prisma/
│   ├── schema.prisma                        (alterado: model User + Appointment.customerId)
│   ├── seed.ts                              (alterado: seed idempotente dos 3 perfis)
│   └── migrations/
│       └── <timestamp>_add_users_and_auth/  (novo: migration aditiva SQLite)
├── src/
│   ├── config/
│   │   └── env.ts                           (alterado: JWT_SECRET, JWT_EXPIRES_IN_SECONDS)
│   ├── shared/
│   │   ├── errors/
│   │   │   └── app-error.ts                 (alterado: UNAUTHORIZED 401, FORBIDDEN 403)
│   │   └── security/
│   │       ├── password-hasher.ts           (novo: scrypt + salt + timingSafeEqual)
│   │       ├── password-hasher.test.ts      (novo)
│   │       ├── jwt-token.ts                 (novo: sign/verify HS256 RFC 7519)
│   │       └── jwt-token.test.ts            (novo)
│   ├── infra/
│   │   └── http/
│   │       ├── app.ts                       (alterado: bearerAuth Swagger + auth/users + guards)
│   │       └── auth-guard.ts                (novo: authenticateJwt, optionalAuthenticateJwt, requireRoles)
│   └── modules/
│       ├── auth/                            (novo)
│       │   ├── auth.types.ts
│       │   ├── auth.schema.ts
│       │   ├── auth.repository.ts
│       │   ├── auth.service.ts
│       │   ├── auth.service.test.ts
│       │   ├── auth.controller.ts
│       │   └── auth.routes.ts
│       ├── users/                           (novo)
│       │   ├── users.types.ts
│       │   ├── users.schema.ts
│       │   ├── users.repository.ts
│       │   ├── users.service.ts
│       │   ├── users.service.test.ts
│       │   ├── users.controller.ts
│       │   └── users.routes.ts
│       ├── services/
│       │   └── services.routes.ts           (alterado: guards RBAC + includeInactive restrito a ADMIN)
│       ├── business-hours/
│       │   └── business-hours.routes.ts     (alterado: guards ADMIN)
│       └── appointments/
│           ├── appointments.types.ts        (alterado: customerId + ownership)
│           ├── appointments.schema.ts       (alterado: query includeHistory para /me)
│           ├── appointments.repository.ts   (alterado: filtro por ownership + gravação de customerId)
│           ├── appointments.service.ts      (alterado: listMine + checkOwnership no cancelamento)
│           ├── appointments.controller.ts   (alterado: repasse de req.authUser)
│           └── appointments.routes.ts       (alterado: GET /api/appointments/me + guards RBAC)
├── tests/
│   ├── support/
│   │   └── auth-test-helper.ts              (novo: criação de usuários e tokens em testes)
│   └── integration/
│       ├── auth.routes.test.ts              (novo)
│       ├── users.routes.test.ts             (novo)
│       ├── auth-rbac-flow.e2e.test.ts       (novo: fluxo ponta a ponta dos 3 perfis + IDOR)
│       ├── services.routes.test.ts          (alterado na B8: autenticação ADMIN)
│       ├── business-hours.routes.test.ts    (alterado na B8: autenticação ADMIN)
│       ├── appointments.routes.test.ts      (alterado na B8: autenticação por perfil)
│       └── booking-flow.e2e.test.ts         (alterado na B8: autenticação no fluxo E2E)
└── .env.example                             (alterado: JWT_SECRET, JWT_EXPIRES_IN_SECONDS)
```

### 6.3 Novos Arquivos e Alterações em `front-end/`

```text
front-end/src/
├── infra/http/
│   ├── api-client.ts                        (alterado: token provider + callback onUnauthorized)
│   └── api-client.test.ts                   (alterado: cobertura de Authorization Bearer e 401)
├── app/
│   ├── providers.tsx                        (alterado: AuthProvider integrado ao QueryClient)
│   └── router.tsx                           (alterado: GuestOnlyRoute, RoleGuard, novas rotas)
├── shared/components/
│   ├── AppLayout.tsx                        (alterado: menu dinâmico por role + badge + Sair)
│   └── AppLayout.test.tsx                   (alterado: cenários CUSTOMER, EMPLOYEE e ADMIN)
└── modules/
    ├── auth/                                (novo)
    │   ├── token-storage.ts
    │   ├── auth.types.ts
    │   ├── auth.schema.ts
    │   ├── auth.api.ts
    │   ├── AuthContext.tsx
    │   ├── components/
    │   │   ├── GuestOnlyRoute.tsx
    │   │   └── RoleGuard.tsx
    │   └── pages/
    │       ├── LoginPage.tsx
    │       ├── LoginPage.test.tsx
    │       ├── RegisterPage.tsx
    │       └── RegisterPage.test.tsx
    ├── booking/
    │   ├── pages/BookingPage.tsx            (alterado na F7: pré-preenchimento vs modo recepção)
    │   └── components/CustomerDetailsForm.tsx
    ├── customer-appointments/
    │   ├── customer-appointments.api.ts     (alterado na F7: listMyAppointments)
    │   ├── hooks/useMyAppointments.ts       (novo na F7)
    │   └── pages/
    │       ├── MyAppointmentsPage.tsx       (novo na F7)
    │       └── MyAppointmentsPage.test.tsx  (novo na F7)
    └── users-management/                    (novo na F8)
        ├── users-management.api.ts
        ├── users-management.schema.ts
        ├── hooks/useUsersManagement.ts
        ├── components/
        │   ├── UserForm.tsx
        │   └── UserListItem.tsx
        └── pages/
            ├── UsersManagementPage.tsx
            └── UsersManagementPage.test.tsx
```

---

## 7. Evolução da Modelagem de Dados

### 7.1 Diagrama Entidade-Relacionamento Atualizado

```mermaid
erDiagram
    USER {
        string id PK
        string name
        string email UK
        string phone
        string passwordHash
        string role
        boolean isActive
        datetime createdAt
        datetime updatedAt
    }

    SERVICE {
        string id PK
        string name
        int durationMinutes
        int priceInCents
        string description
        boolean isActive
        datetime createdAt
        datetime updatedAt
    }

    BUSINESS_HOURS {
        string id PK
        int dayOfWeek UK
        boolean isOpen
        string openTime
        string closeTime
        int slotIntervalMinutes
        datetime updatedAt
    }

    APPOINTMENT {
        string id PK
        string serviceId FK
        string customerId FK
        string customerName
        string customerPhone
        string customerEmail
        datetime startAt
        datetime endAt
        string status
        datetime createdAt
        datetime cancelledAt
    }

    SERVICE ||--o{ APPOINTMENT : "possui"
    USER |o--o{ APPOINTMENT : "agenda"
```

### 7.2 Alterações Previstas em `back-end/prisma/schema.prisma`

```prisma
model User {
  id           String        @id @default(uuid())
  name         String
  email        String        @unique
  phone        String
  passwordHash String
  role         String        @default("CUSTOMER")
  isActive     Boolean       @default(true)
  createdAt    DateTime      @default(now())
  updatedAt    DateTime      @updatedAt
  appointments Appointment[]

  @@index([role, isActive])
  @@index([phone])
  @@map("users")
}

model Appointment {
  id            String    @id @default(uuid())
  serviceId     String
  customerId    String?
  customerName  String
  customerPhone String
  customerEmail String?
  startAt       DateTime
  endAt         DateTime
  status        String    @default("SCHEDULED")
  createdAt     DateTime  @default(now())
  cancelledAt   DateTime?

  service  Service @relation(fields: [serviceId], references: [id], onDelete: Restrict)
  customer User?   @relation(fields: [customerId], references: [id], onDelete: SetNull)

  @@index([startAt, status])
  @@index([customerPhone, startAt])
  @@index([customerId, startAt])
  @@map("appointments")
}
```

### 7.3 Regra Formal de Propriedade (Ownership) do Cliente
Um agendamento `appointment` pertence ao usuário autenticado `user` (`role === "CUSTOMER"`) se, e somente se:
- `appointment.customerId === user.id`, **OU**
- `appointment.customerId === null && appointment.customerPhone === user.phone`.

Essa regra garante compatibilidade tanto com agendamentos novos criados pelo próprio cliente quanto com agendamentos legados ou criados pela recepção (`customerId = null`) usando o mesmo telefone normalizado da conta do cliente, impedindo ao mesmo tempo que um cliente visualize ou cancele o agendamento de outra pessoa mesmo que possua o UUID ou tente informar outro telefone.

---

## 8. Contratos da API REST e Matriz RBAC Completa

### 8.1 Endpoints de Autenticação (`/api/auth`)

| Recurso | Método & Rota | Acesso | Entrada | Respostas Principais |
| :--- | :--- | :--- | :--- | :--- |
| **Auto-cadastro de Cliente** | `POST /api/auth/register` | Público | Body: `{ name, email, phone, password }` | `201 Created`: `{ token, user }` / `400` / `409 EMAIL_ALREADY_EXISTS` |
| **Login** | `POST /api/auth/login` | Público | Body: `{ email, password }` | `200 OK`: `{ token, user }` / `400` / `401 INVALID_CREDENTIALS` / `403 USER_INACTIVE` |
| **Usuário Autenticado** | `GET /api/auth/me` | `CUSTOMER`, `EMPLOYEE`, `ADMIN` | Header `Authorization: Bearer <token>` | `200 OK`: objeto `user` / `401` |

#### Exemplo de Payload — `POST /api/auth/register`
```json
{
  "name": "Carlos Pereira",
  "email": "carlos@email.com",
  "phone": "(11) 98888-7777",
  "password": "MinhaSenhaSegura123"
}
```

#### Exemplo de Resposta — `POST /api/auth/login` (`200 OK`)
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "2c8b4e31-0f1a-4c6e-9b2d-84a1c5e7f901",
    "name": "Carlos Pereira",
    "email": "carlos@email.com",
    "phone": "11988887777",
    "role": "CUSTOMER",
    "isActive": true,
    "createdAt": "2026-12-23T12:00:00.000Z",
    "updatedAt": "2026-12-23T12:00:00.000Z"
  }
}
```

### 8.2 Endpoints de Gestão de Equipe e Usuários (`/api/users`)

| Recurso | Método & Rota | Acesso | Entrada | Respostas Principais |
| :--- | :--- | :--- | :--- | :--- |
| **Listar Usuários** | `GET /api/users` | `ADMIN` | Query opcional: `?role=CUSTOMER\|EMPLOYEE\|ADMIN&includeInactive=true&search=<termo>` | `200 OK`: lista de usuários (sem `passwordHash`) / `401` / `403` |
| **Cadastrar Usuário** | `POST /api/users` | `ADMIN` | Body: `{ name, email, phone, password, role? }` (`EMPLOYEE` ou `ADMIN`, padrão `EMPLOYEE`) | `201 Created`: usuário criado / `400` / `401` / `403` / `409` |
| **Editar Usuário** | `PATCH /api/users/:id` | `ADMIN` | Param `:id` + Body parcial `{ name?, email?, phone?, role?, password? }` | `200 OK`: usuário atualizado / `400` / `401` / `403` / `404` / `409` / `422 SELF_ACTION_FORBIDDEN` |
| **Desativar Usuário** | `PATCH /api/users/:id/deactivate` | `ADMIN` | Param `:id` | `200 OK`: usuário com `isActive: false` / `401` / `403` / `404` / `422 SELF_ACTION_FORBIDDEN` |
| **Reativar Usuário** | `PATCH /api/users/:id/activate` | `ADMIN` | Param `:id` | `200 OK`: usuário com `isActive: true` / `401` / `403` / `404` |

#### Exemplo de Payload — `POST /api/users`
```json
{
  "name": "Marcos Barbeiro",
  "email": "marcos@barbeariab7.local",
  "phone": "(11) 97777-6666",
  "password": "SenhaInicial123",
  "role": "EMPLOYEE"
}
```

### 8.3 Novos Códigos de Erro Padronizados (`app-error.ts`)

| Status HTTP | Código (`error.code`) | Situação |
| :--- | :--- | :--- |
| `401 Unauthorized` | `UNAUTHORIZED` | Token ausente, malformado, com assinatura inválida, expirado ou pertencente a usuário inexistente/inativo |
| `401 Unauthorized` | `INVALID_CREDENTIALS` | E-mail ou senha inválidos no login |
| `403 Forbidden` | `FORBIDDEN` | Perfil sem permissão para a rota ou tentativa de cancelar agendamento de outro cliente |
| `403 Forbidden` | `USER_INACTIVE` | Tentativa de login com conta desativada |
| `409 Conflict` | `EMAIL_ALREADY_EXISTS` | Cadastro ou edição usando e-mail já pertencente a outro usuário |
| `422 Unprocessable Entity` | `SELF_ACTION_FORBIDDEN` | `ADMIN` tentando desativar a própria conta ou rebaixar o próprio `role` |

### 8.4 Matriz RBAC Consolidada (`Endpoint × Perfil`)

| Endpoint | Visitante (Sem Token) | `CUSTOMER` | `EMPLOYEE` | `ADMIN` |
| :--- | :---: | :---: | :---: | :---: |
| `GET /api/health` e `GET /docs` | ✅ | ✅ | ✅ | ✅ |
| `POST /api/auth/register` | ✅ | ✅ | ✅ | ✅ |
| `POST /api/auth/login` | ✅ | ✅ | ✅ | ✅ |
| `GET /api/auth/me` | ❌ `401` | ✅ | ✅ | ✅ |
| `GET /api/services` (ativos) | ✅ | ✅ | ✅ | ✅ |
| `GET /api/services?includeInactive=true` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `POST /api/services` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `PATCH /api/services/:id` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `PATCH /api/services/:id/deactivate\|activate` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `GET /api/business-hours` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `PUT /api/business-hours` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `GET /api/availability` | ✅ | ✅ | ✅ | ✅ |
| `POST /api/appointments` | ❌ `401` | ✅ (`customerId = user.id`) | ✅ (`customerId = null`) | ✅ (`customerId = null`) |
| `GET /api/appointments/me` | ❌ `401` | ✅ (próprios) | ✅ (próprios) | ✅ (próprios) |
| `GET /api/appointments` (geral) | ❌ `401` | ❌ `403` | ✅ | ✅ |
| `PATCH /api/appointments/:id/cancel` | ❌ `401` | ⚠️ Somente próprios (`403` se alheio) | ✅ | ✅ |
| `POST /api/appointments/cancel` | ❌ `401` | ⚠️ Somente próprios (`403` se alheio) | ✅ | ✅ |
| `GET/POST/PATCH /api/users*` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |

---

## 9. Plano de Implementação em Etapas Separadas + Prompts para Novas Sessões

Seguindo a mesma convenção do [prd.md](./prd.md), a Fase 2 está dividida em **7 etapas incrementais e independentes** que mantêm `test`, `typecheck` e `build` verdes ao término de cada uma: **Back-end (`B6` a `B8`)**, **Front-end (`F6` a `F8`)** e **Integração Final (`I2`)**.

> **Como usar os prompts abaixo:**
> Abra uma nova sessão de chat quando quiser avançar para a etapa seguinte, copie e cole o bloco do prompt correspondente e valide o relatório de entrega ao final antes de seguir.

---

### Trilha 1 — Back-end (`back-end/`)

#### Etapa B6 — Fundação de Segurança (`scrypt` + JWT), Modelagem `User`, Seed de Perfis e Módulo `auth`
- **Objetivo**: Preparar toda a infraestrutura de segurança nativa (`node:crypto`), adicionar o model `User` e a coluna opcional `Appointment.customerId` no Prisma/SQLite, popular os 3 perfis no `seed`, criar os hooks `auth-guard.ts`, configurar `bearerAuth` no Swagger e entregar o módulo `src/modules/auth/`.
- **Nota de incrementalidade**: Nesta etapa, as rotas existentes (`services`, `business-hours`, `appointments`) **ainda não** são bloqueadas, garantindo que toda a suíte de testes da Fase 1 continue 100% verde até a Etapa B8.
- **Entregáveis**:
  - `back-end/src/config/env.ts` e `.env.example` (e atualização do `.env` local se necessário) com `JWT_SECRET` e `JWT_EXPIRES_IN_SECONDS`.
  - `back-end/src/shared/errors/app-error.ts` com `UNAUTHORIZED` (`401`) e `FORBIDDEN` (`403`).
  - `back-end/src/shared/security/password-hasher.ts` + `.test.ts` (`scrypt` + salt aleatório + `timingSafeEqual`).
  - `back-end/src/shared/security/jwt-token.ts` + `.test.ts` (JWT `HS256` RFC 7519 + validação Zod de claims).
  - Migration Prisma adicionando `users` e `appointments.customerId` + atualização de `prisma/seed.ts` com as 3 contas da Seção 4 (`RNF07`).
  - `back-end/src/infra/http/auth-guard.ts` (`authenticateJwt`, `optionalAuthenticateJwt`, `requireRoles`) e `securitySchemes.bearerAuth` em `src/infra/http/app.ts`.
  - `back-end/src/modules/auth/*` (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`) + `auth.service.test.ts` + `tests/integration/auth.routes.test.ts`.
- **Critérios de Validação**:
  - `prisma migrate dev` e `prisma db seed` executam sem erros.
  - Testes unitários de hash/JWT e testes HTTP de `register`, `login`, `me` (incluindo `401`, `403 USER_INACTIVE`, `409 EMAIL_ALREADY_EXISTS`) passam.
  - Nenhum teste da Fase 1 regride; `typecheck` e `build` passam.

**Prompt para nova sessão (Etapa B6):**
```text
@Dev Leia o PRD 2 em @[.docs/prd2.md] (Seções 2, 3 RF06, 4 RNF06–RNF08, 6.2, 7 e 8.1/8.3) e inspecione `back-end/`. Implemente EXCLUSIVAMENTE a **Etapa B6 — Fundação de Segurança (`scrypt` + JWT), Modelagem `User`, Seed de Perfis e Módulo `auth`**.

Escopo obrigatório desta etapa:
1. Atualizar `src/config/env.ts`, `.env.example` (e o `.env` local se necessário para dev/test) adicionando `JWT_SECRET` (mín. 32 caracteres) e `JWT_EXPIRES_IN_SECONDS` (padrão `86400`), além de adicionar `UNAUTHORIZED` (401) e `FORBIDDEN` (403) em `src/shared/errors/app-error.ts`.
2. Criar em `src/shared/security/` usando exclusivamente `node:crypto` (ZERO novas dependências no `package.json`):
   - `password-hasher.ts` (`hashPassword` e `verifyPassword` com `scrypt`, salt aleatório de 16 bytes, formato `scrypt$<saltHex>$<hashHex>` e `timingSafeEqual`).
   - `jwt-token.ts` (`signJwt` e `verifyJwt` padrão RFC 7519 `HS256`, `base64url`, validação estrita de `header.alg === "HS256"`, `exp` e schema Zod das claims `{ sub, role, email, name, iat, exp }`).
   - Testes unitários completos para ambos (`password-hasher.test.ts` e `jwt-token.test.ts`).
3. Atualizar `prisma/schema.prisma` com o model `User` e a coluna opcional `customerId String?` (`onDelete: SetNull`) + `@@index([customerId, startAt])` em `Appointment`, gerar a migration aditiva compatível com `tests/support/sqlite-test-db.ts` e atualizar `prisma/seed.ts` para criar via `upsert` as 3 contas locais (`ADMIN`, `EMPLOYEE`, `CUSTOMER`) definidas em `RNF07`.
4. Criar `src/infra/http/auth-guard.ts` com `authenticateJwt` (validando assinatura + existência + `isActive === true` no banco), `optionalAuthenticateJwt` e `requireRoles(allowedRoles)`, e adicionar `components.securitySchemes.bearerAuth` no Swagger em `src/infra/http/app.ts`.
5. Implementar `src/modules/auth/` (`types`, `schema`, `repository`, `service`, `controller`, `routes`, `service.test.ts`) expondo:
   - `POST /api/auth/register` (fixa sempre `role = "CUSTOMER"`, normaliza e-mail/telefone, `409` se e-mail duplicado).
   - `POST /api/auth/login` (`401 INVALID_CREDENTIALS`, `403 USER_INACTIVE`).
   - `GET /api/auth/me` (protegido por `authenticateJwt`).
6. Registrar `auth` em `src/infra/http/app.ts` e criar `tests/integration/auth.routes.test.ts`.

Restrições:
- NÃO aplique ainda os guards RBAC nas rotas antigas de `services`, `business-hours` ou `appointments` (isso será feito na Etapa B8).
- NÃO implemente ainda o módulo `users` (Etapa B7) nem altere `front-end/`.
- NÃO instale pacotes externos; use `node:crypto` nativo.
- NÃO execute `git commit` ou `git push`.
- Ao final, rode migration, seed, `test`, `typecheck` e `build` no `back-end` e entregue o relatório em PT-BR.
```

---

#### Etapa B7 — Módulo de Gestão de Equipe e Usuários (`users` — Exclusivo `ADMIN`)
- **Objetivo**: Implementar o CRUD lógico de usuários/funcionários exclusivo para administradores, com filtros, redefinição opcional de senha e proteção contra auto-bloqueio do `ADMIN` logado.
- **Entregáveis**:
  - `back-end/src/modules/users/*` (`types`, `schema`, `repository`, `service`, `controller`, `routes`, `service.test.ts`).
  - Registro das rotas em `src/infra/http/app.ts`.
  - `back-end/tests/integration/users.routes.test.ts` (incluindo verificação de revogação imediata de token após `deactivate`).
- **Critérios de Validação**:
  - Apenas `ADMIN` acessa `/api/users*` (`401` sem token; `403` para `CUSTOMER` e `EMPLOYEE`).
  - `passwordHash` nunca é retornado em nenhuma resposta.
  - Tentativa de auto-desativação ou auto-rebaixamento de `role` retorna `422 SELF_ACTION_FORBIDDEN`.
  - Usuário desativado perde acesso imediatamente em `GET /api/auth/me` mesmo com JWT válido.

**Prompt para nova sessão (Etapa B7):**
```text
@Dev Leia o PRD 2 em @[.docs/prd2.md] (RF08, RNF06 e Seções 8.2/8.3) e inspecione `back-end/`. Implemente EXCLUSIVAMENTE a **Etapa B7 — Módulo de Gestão de Equipe e Usuários (`users` — Exclusivo `ADMIN`)**.

Escopo obrigatório desta etapa:
1. Implementar `src/modules/users/` seguindo a arquitetura modular do projeto (`types`, `schema`, `repository`, `service`, `controller`, `routes`, `service.test.ts`), com todas as rotas protegidas por `authenticateJwt` e `requireRoles(['ADMIN'])`:
   - `GET /api/users` (filtros combináveis `?role=CUSTOMER|EMPLOYEE|ADMIN`, `?includeInactive=true` padrão `false`, `?search=<termo>` em `name`/`email` case-insensitive ou dígitos de `phone`).
   - `POST /api/users` (cria usuário com `role` `EMPLOYEE` ou `ADMIN`, padrão `EMPLOYEE`, normalizando e-mail e telefone; `409 EMAIL_ALREADY_EXISTS`).
   - `PATCH /api/users/:id` (atualiza parcialmente `name`, `email`, `phone`, `role` e opcionalmente redefine `password`; `404` se não existir, `409` se e-mail conflitar).
   - `PATCH /api/users/:id/deactivate` e `PATCH /api/users/:id/activate`.
2. Garantir em todas as operações:
   - Projeção segura que nunca expõe `passwordHash`.
   - Bloqueio `422 SELF_ACTION_FORBIDDEN` caso o `ADMIN` logado tente desativar a própria conta ou alterar o próprio `role` para valor diferente de `ADMIN`.
3. Registrar o módulo em `src/infra/http/app.ts` com documentação OpenAPI (`bearerAuth`).
4. Criar testes unitários (`users.service.test.ts`) e de integração HTTP (`tests/integration/users.routes.test.ts`) cobrindo `401`/`403`, filtros, criação, edição, redefinição de senha, `422 SELF_ACTION_FORBIDDEN` e comprovação de que desativar um usuário revoga imediatamente o acesso do token em `GET /api/auth/me`.

Restrições:
- NÃO altere ainda as permissões das rotas antigas de `services`, `business-hours` ou `appointments` (Etapa B8).
- NÃO altere `front-end/`.
- NÃO execute `git commit` ou `git push`.
- Ao final, execute `test`, `typecheck` e `build` no `back-end` e entregue o relatório em PT-BR.
```

---

#### Etapa B8 — Blindagem RBAC das Rotas Existentes, Vínculo de Cliente, `GET /api/appointments/me` e Prevenção de IDOR
- **Objetivo**: Aplicar a Matriz RBAC completa (Seção 8.4) em `services`, `business-hours` e `appointments`, vincular `customerId` em novos agendamentos feitos por `CUSTOMER`, expor `GET /api/appointments/me`, impedir cancelamentos de terceiros (`403`) e atualizar toda a suíte de testes HTTP/E2E.
- **Entregáveis**:
  - `services.routes.ts`: `GET /api/services` público somente para ativos (com `optionalAuthenticateJwt` exigindo `ADMIN` se `includeInactive === true`); demais rotas restritas a `ADMIN`.
  - `business-hours.routes.ts`: `GET` e `PUT` restritos a `ADMIN`.
  - `appointments.*`:
    - `POST /api/appointments` protegido (`CUSTOMER`, `EMPLOYEE`, `ADMIN`), gravando `customerId = user.id` para `CUSTOMER` e `null` para `EMPLOYEE`/`ADMIN`.
    - `GET /api/appointments/me` protegido (`CUSTOMER`, `EMPLOYEE`, `ADMIN`), aceitando `?includeHistory=true` e aplicando a regra de ownership da Seção 7.3.
    - `GET /api/appointments` restrito a `EMPLOYEE` e `ADMIN`.
    - `PATCH /api/appointments/:id/cancel` e `POST /api/appointments/cancel` protegidos (`CUSTOMER`, `EMPLOYEE`, `ADMIN`), validando ownership para `CUSTOMER` (`403 FORBIDDEN` se tentar cancelar agendamento alheio).
  - `tests/support/auth-test-helper.ts` e atualização de `services.routes.test.ts`, `business-hours.routes.test.ts`, `appointments.routes.test.ts` e `booking-flow.e2e.test.ts`.
  - `tests/integration/auth-rbac-flow.e2e.test.ts` testando a matriz RBAC e tentativas de IDOR ponta a ponta.
- **Critérios de Validação**:
  - 100% da Matriz RBAC da Seção 8.4 validada por testes automatizados.
  - Tentativa de `CUSTOMER` acessar `/api/appointments`, `/api/services?includeInactive=true`, `/api/business-hours` ou cancelar agendamento de outro cliente retorna `403`.
  - `test`, `typecheck` e `build` passam integralmente no `back-end`.

**Prompt para nova sessão (Etapa B8):**
```text
@Dev Leia o PRD 2 em @[.docs/prd2.md] (RF07, RF09, RF10 e Seções 7.3 e 8.4) e inspecione `back-end/`. Implemente EXCLUSIVAMENTE a **Etapa B8 — Blindagem RBAC das Rotas Existentes, Vínculo de Cliente, `GET /api/appointments/me` e Prevenção de IDOR**.

Escopo obrigatório desta etapa:
1. Atualizar `src/modules/services/services.routes.ts` (e controller se necessário):
   - Manter `GET /api/services` público quando `includeInactive` for `false`/omitido.
   - Se `?includeInactive=true`, exigir token válido e perfil `ADMIN` (`401` sem token, `403` para `CUSTOMER`/`EMPLOYEE`).
   - Proteger `POST /api/services`, `PATCH /api/services/:id`, `/deactivate` e `/activate` com `authenticateJwt` + `requireRoles(['ADMIN'])`.
2. Atualizar `src/modules/business-hours/business-hours.routes.ts` protegendo `GET` e `PUT /api/business-hours` com `authenticateJwt` + `requireRoles(['ADMIN'])`.
3. Evoluir `src/modules/appointments/` (`types`, `schema`, `repository`, `service`, `controller`, `routes`):
   - `POST /api/appointments`: exigir `authenticateJwt` (`CUSTOMER`, `EMPLOYEE`, `ADMIN`); se `role === "CUSTOMER"`, gravar `customerId = user.id`; caso contrário gravar `customerId = null`.
   - `GET /api/appointments/me`: exigir `authenticateJwt`; retornar agendamentos do usuário logado pela regra de ownership (`customerId === user.id || (customerId === null && customerPhone === user.phone)`). Por padrão apenas futuros `SCHEDULED` (`startAt ASC`); com `?includeHistory=true`, todos ordenados por `startAt DESC`.
   - `GET /api/appointments`: exigir `authenticateJwt` + `requireRoles(['EMPLOYEE', 'ADMIN'])`.
   - `PATCH /api/appointments/:id/cancel` e `POST /api/appointments/cancel`: exigir `authenticateJwt`; `EMPLOYEE`/`ADMIN` cancelam qualquer agendamento; `CUSTOMER` só cancela agendamentos próprios segundo a regra de ownership (senão `403 FORBIDDEN` — prevenção de IDOR).
4. Registrar `security: [{ bearerAuth: [] }]` nos schemas OpenAPI das rotas protegidas.
5. Criar `tests/support/auth-test-helper.ts`, atualizar os testes de integração afetados (`services.routes.test.ts`, `business-hours.routes.test.ts`, `appointments.routes.test.ts`, `booking-flow.e2e.test.ts`) para autenticar com os perfis corretos e criar `tests/integration/auth-rbac-flow.e2e.test.ts` cobrindo a matriz RBAC completa, `GET /api/appointments/me`, modo recepção (`customerId = null`) e bloqueio IDOR.

Restrições:
- NÃO altere `GET /api/availability`, `GET /api/health` ou `/docs` para exigir token.
- NÃO altere `front-end/`.
- NÃO execute `git commit` ou `git push`.
- Execute `test`, `typecheck` e `build` no `back-end` e entregue o relatório em PT-BR.
```

---

### Trilha 2 — Front-end (`front-end/`)

#### Etapa F6 — Sessão JWT no `apiClient`, `AuthContext`, Telas `/login` e `/cadastro`, `RoleGuard` e `AppLayout` por Perfil
- **Objetivo**: Integrar a autenticação JWT na infraestrutura HTTP, criar as páginas de login e cadastro, proteger todas as rotas com login obrigatório (`RoleGuard` e `GuestOnlyRoute`) e adaptar o `AppLayout.tsx` para exibir menus e ações separados por perfil.
- **Entregáveis**:
  - `front-end/src/infra/http/api-client.ts` (injeção de `Authorization: Bearer <token>` via provider configurável e callback `onUnauthorized` disparado apenas fora das rotas públicas de autenticação).
  - `front-end/src/modules/auth/` (`token-storage.ts`, `auth.types.ts`, `auth.schema.ts`, `auth.api.ts`, `AuthContext.tsx`, `GuestOnlyRoute.tsx`, `RoleGuard.tsx`, `LoginPage.tsx`, `RegisterPage.tsx` e respectivos testes).
  - Atualização de `src/app/providers.tsx` e `src/app/router.tsx` (incluindo placeholders limpos para `/meus-agendamentos` e `/admin/equipe`).
  - Atualização de `src/shared/components/AppLayout.tsx` (menu dinâmico para `CUSTOMER`, `EMPLOYEE` e `ADMIN`, atalho `Agendar` para `EMPLOYEE`/`ADMIN`, badge do perfil, nome do usuário e botão `Sair` chamando `logout` + `queryClient.clear()`).
  - Atualização de `api-client.test.ts` e `AppLayout.test.tsx`.
- **Critérios de Validação**:
  - Visitante é redirecionado para `/login` ao tentar acessar `/`, `/cancelar`, `/meus-agendamentos` ou `/admin/*`.
  - Login com `CUSTOMER` leva para `/`; login com `EMPLOYEE` ou `ADMIN` leva para `/admin/agenda`.
  - Menu e guards bloqueiam rotas fora do perfil do usuário.
  - Logout limpa token, estado de autenticação e cache do TanStack Query.

**Prompt para nova sessão (Etapa F6):**
```text
@Dev Leia o PRD 2 em @[.docs/prd2.md] (RF06, RF07, RNF06, RNF09 e Seção 6.3) e inspecione `front-end/`. Implemente EXCLUSIVAMENTE a **Etapa F6 — Sessão JWT no `apiClient`, `AuthContext`, Telas `/login` e `/cadastro`, `RoleGuard` e `AppLayout` por Perfil**.

Escopo obrigatório desta etapa:
1. Evoluir `src/infra/http/api-client.ts` para suportar:
   - Provedor opcional de token Bearer (`Authorization: Bearer <token>`).
   - Callback opcional `onUnauthorized` acionado quando uma requisição autenticada receber `401` (sem interferir nas telas de login/cadastro).
2. Criar o módulo `src/modules/auth/`:
   - `token-storage.ts`, `auth.types.ts`, `auth.schema.ts` (Zod), `auth.api.ts` (`register`, `login`, `me`).
   - `AuthContext.tsx` (restaura sessão via `GET /api/auth/me` ao iniciar, expõe `user`, `isAuthenticated`, `isBootstrapping`, `login`, `register`, `logout` executando `queryClient.clear()`).
   - `components/GuestOnlyRoute.tsx` (redireciona usuário logado para `/` se `CUSTOMER`, ou `/admin/agenda` se `EMPLOYEE`/`ADMIN`).
   - `components/RoleGuard.tsx` (exige autenticação -> `/login`, e valida `allowedRoles` redirecionando para a home do próprio perfil se não autorizado).
   - `pages/LoginPage.tsx` (`/login`) e `pages/RegisterPage.tsx` (`/cadastro`), responsivas, acessíveis, com React Hook Form + Zod e `FeedbackBanner`, mantendo a identidade visual `stone`/`amber`.
3. Atualizar `src/app/providers.tsx` e `src/app/router.tsx` configurando as rotas conforme a separação de perfis da Seção 1.3 (incluindo placeholders limpos para `/meus-agendamentos` e `/admin/equipe`).
4. Atualizar `src/shared/components/AppLayout.tsx`:
   - `CUSTOMER`: `Agendar` (`/`), `Meus Agendamentos` (`/meus-agendamentos`), `Cancelar` (`/cancelar`).
   - `EMPLOYEE`: `Agenda` (`/admin/agenda`) e atalho `Agendar` (`/`).
   - `ADMIN`: `Agenda` (`/admin/agenda`), `Serviços` (`/admin/servicos`), `Expediente` (`/admin/expediente`), `Equipe` (`/admin/equipe`) e atalho `Agendar` (`/`).
   - Exibir nome do usuário logado, badge do perfil (`Cliente`, `Funcionário`, `Admin`) e botão `Sair`.
5. Escrever testes com Vitest + React Testing Library para `api-client`, `LoginPage`, `RegisterPage`, `RoleGuard`/`GuestOnlyRoute` e `AppLayout` nos 3 perfis (atualizando mocks/wrappers dos testes existentes se necessário para continuar tudo passando).

Restrições:
- NÃO implemente ainda o conteúdo funcional de `/meus-agendamentos` (F7) nem de `/admin/equipe` (F8).
- NÃO altere `back-end/`.
- NÃO execute `git commit` ou `git push`.
- Execute `test`, `typecheck` e `build` no `front-end` e entregue o relatório em PT-BR.
```

---

#### Etapa F7 — Jornada Autenticada do Cliente: Pré-preenchimento vs. Modo Recepção em `/` e Página `/meus-agendamentos`
- **Objetivo**: Adaptar a tela de agendamento (`/`) para diferenciar `CUSTOMER` (pré-preenchido com dados da conta) de `EMPLOYEE`/`ADMIN` (modo recepção com formulário em branco), e implementar a página `/meus-agendamentos` substituindo o placeholder.
- **Entregáveis**:
  - Ajustes em `BookingPage.tsx`, `CustomerDetailsForm.tsx` e `BookingConfirmation.tsx` (pré-preenchimento para `CUSTOMER`; aviso de modo recepção e formulário limpo para `EMPLOYEE`/`ADMIN`; links coerentes pós-confirmação).
  - `front-end/src/modules/customer-appointments/customer-appointments.api.ts` (adição de `listMyAppointments(includeHistory)`).
  - `front-end/src/modules/customer-appointments/hooks/useMyAppointments.ts`.
  - `front-end/src/modules/customer-appointments/pages/MyAppointmentsPage.tsx` + `MyAppointmentsPage.test.tsx`.
- **Critérios de Validação**:
  - Cliente vê nome/telefone/e-mail pré-preenchidos ao agendar e link para `/meus-agendamentos` no comprovante.
  - Funcionário/Admin vê aviso de modo recepção, campos em branco e link para `/admin/agenda` no comprovante.
  - `/meus-agendamentos` lista horários ativos, alterna `?includeHistory=true`, permite cancelar com confirmação e invalida queries de `appointments` e `availability`.

**Prompt para nova sessão (Etapa F7):**
```text
@Dev Leia o PRD 2 em @[.docs/prd2.md] (RF09, RF10, RNF09 e Seção 6.3) e inspecione `front-end/`. Implemente EXCLUSIVAMENTE a **Etapa F7 — Jornada Autenticada do Cliente: Pré-preenchimento vs. Modo Recepção em `/` e Página `/meus-agendamentos`**.

Escopo obrigatório desta etapa:
1. Atualizar `src/modules/booking/` (`BookingPage.tsx`, `CustomerDetailsForm.tsx`, `BookingConfirmation.tsx`):
   - Para `CUSTOMER`: pré-preencher `customerName`, `customerPhone` e `customerEmail` a partir do usuário autenticado no `AuthContext`, exibindo link para `/meus-agendamentos` no comprovante.
   - Para `EMPLOYEE` e `ADMIN`: exibir banner informativo de **Modo Recepção** (agendamento em nome de terceiro), manter o formulário em branco e oferecer link rápido de retorno para `/admin/agenda` no comprovante.
2. Completar `src/modules/customer-appointments/` substituindo o placeholder de `/meus-agendamentos`:
   - Adicionar `listMyAppointments(includeHistory)` em `customer-appointments.api.ts` consumindo `GET /api/appointments/me`.
   - Criar `hooks/useMyAppointments.ts` e `pages/MyAppointmentsPage.tsx` com cards responsivos exibindo serviço, duração, data/hora, status (`Confirmado` / `Cancelado`), telefone, ID e botão cancelar com confirmação explícita para agendamentos ativos futuros (invalidando caches de `appointments` e `availability`).
   - Disponibilizar alternância para exibir/ocultar histórico (`includeHistory`) e tratar estados de carregamento, erro e lista vazia.
3. Escrever/atualizar testes com Vitest + React Testing Library cobrindo pré-preenchimento vs. modo recepção em `BookingPage` e listagem, histórico e cancelamento em `MyAppointmentsPage`.

Restrições:
- NÃO implemente ainda `/admin/equipe` (Etapa F8).
- NÃO altere `back-end/`.
- NÃO execute `git commit` ou `git push`.
- Execute `test`, `typecheck` e `build` no `front-end` e entregue o relatório em PT-BR.
```

---

#### Etapa F8 — Painel Administrativo (`ADMIN`): Gestão de Equipe e Funcionários (`/admin/equipe`)
- **Objetivo**: Implementar o módulo `front-end/src/modules/users-management/` na rota `/admin/equipe`, permitindo ao `ADMIN` listar, filtrar, cadastrar, editar, redefinir senha e ativar/desativar contas de funcionários e administradores.
- **Entregáveis**:
  - `front-end/src/modules/users-management/users-management.api.ts`.
  - `front-end/src/modules/users-management/users-management.schema.ts`.
  - `front-end/src/modules/users-management/hooks/useUsersManagement.ts`.
  - `front-end/src/modules/users-management/components/UserForm.tsx` e `UserListItem.tsx`.
  - `front-end/src/modules/users-management/pages/UsersManagementPage.tsx` + `UsersManagementPage.test.tsx`.
  - Ligação da página em `src/app/router.tsx`.
- **Critérios de Validação**:
  - Listagem via `GET /api/users?includeInactive=true` com filtros combináveis de perfil, status (ativos/inativos/todos) e busca textual.
  - Criação (`POST /api/users`) e edição (`PATCH /api/users/:id`, com campo de nova senha opcional) funcionam e atualizam cache imediatamente.
  - Alternância ativar/desativar desabilitada (com explicação clara) para a própria conta do `ADMIN` logado.

**Prompt para nova sessão (Etapa F8):**
```text
@Dev Leia o PRD 2 em @[.docs/prd2.md] (RF08, RNF09 e Seções 6.3 e 8.2) e inspecione `front-end/` (usando `modules/services-management/` como referência visual). Implemente EXCLUSIVAMENTE a **Etapa F8 — Painel Administrativo (`ADMIN`): Gestão de Equipe e Funcionários (`/admin/equipe`)**.

Escopo obrigatório desta etapa:
1. Criar `src/modules/users-management/` substituindo o placeholder de `/admin/equipe` em `router.tsx`:
   - `users-management.api.ts` consumindo `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id`, `PATCH /api/users/:id/deactivate` e `PATCH /api/users/:id/activate`.
   - `users-management.schema.ts` (Zod) validando criação (senha obrigatória mín. 6 chars, `role` `EMPLOYEE` ou `ADMIN`) e edição (senha opcional; quando vazia não envia `password` no payload).
   - `hooks/useUsersManagement.ts` com invalidação automática da query `['users']`.
   - `components/UserForm.tsx`, `components/UserListItem.tsx` e `pages/UsersManagementPage.tsx` com filtros por perfil (`Todos`, `Funcionários`, `Administradores`, `Clientes`), status (`Ativos`, `Inativos`, `Todos`) e busca por nome/e-mail/telefone (com debounce).
   - Proteção visual clara impedindo o `ADMIN` logado de desativar a própria conta ou alterar o próprio `role` na interface.
   - Tratamento de carregamento, erro (incluindo `409 EMAIL_ALREADY_EXISTS` e `422 SELF_ACTION_FORBIDDEN`) e lista vazia diferenciando filtro sem resultado.
2. Escrever testes com Vitest + React Testing Library cobrindo listagem, filtros, criação de funcionário, edição (com/sem nova senha), ativar/desativar, proteção contra auto-desativação e exibição de erro do back-end.

Restrições:
- Mantenha consistência visual total com `ServicesManagementPage` e `ScheduleListPage`.
- NÃO altere `back-end/`.
- NÃO execute `git commit` ou `git push`.
- Execute `test`, `typecheck` e `build` no `front-end` e entregue o relatório em PT-BR.
```

---

### Trilha 3 — Integração Ponta a Ponta (Fase 2)

#### Etapa I2 — Validação Local Ponta a Ponta Multi-Perfil e Documentação Consolidada da Fase 2
- **Objetivo**: Validar a execução simultânea local de `back-end/` e `front-end/` com autenticação JWT e RBAC nos 3 perfis (`ADMIN`, `EMPLOYEE`, `CUSTOMER`), verificar o Swagger com `Authorize` e atualizar a documentação do monorepo.
- **Entregáveis**:
  - Verificação real de ponta a ponta dos fluxos de login, auto-cadastro, pré-preenchimento, modo recepção, `GET /api/appointments/me`, bloqueios `401`/`403`/IDOR, gestão de equipe e revogação imediata após desativação.
  - Atualização de `README.md` raiz, `back-end/README.md` e `front-end/README.md` com variáveis de ambiente novas (`JWT_SECRET`, `JWT_EXPIRES_IN_SECONDS`), credenciais locais do seed, matriz de perfis e uso do botão **Authorize** no `/docs`.
- **Critérios de Validação**:
  - `back-end`: `test`, `typecheck` e `build` passando 100%.
  - `front-end`: `test`, `typecheck` e `build` passando 100%.

**Prompt para nova sessão (Etapa I2):**
```text
@Dev / @QA Leiam o PRD 2 em @[.docs/prd2.md] e inspecionem `back-end/` e `front-end/`. Executem EXCLUSIVAMENTE a **Etapa I2 — Validação Local Ponta a Ponta Multi-Perfil e Documentação Consolidada da Fase 2**.

Escopo obrigatório desta etapa:
1. Verificar compatibilidade ponta a ponta entre `front-end/` e `back-end/`: variáveis `.env.example` (`JWT_SECRET`, `JWT_EXPIRES_IN_SECONDS`, `VITE_API_BASE_URL`, `CORS_ORIGIN`), contratos JSON de `/api/auth/*`, `/api/users/*`, `/api/appointments/me` e matriz RBAC da Seção 8.4.
2. Subir o `back-end` localmente com banco migrado e seed dos 3 perfis aplicado, e validar os fluxos reais via HTTP (login dos 3 perfis, bloqueios `401`/`403`, pré-vínculo `customerId`, modo recepção, prevenção de IDOR, criação/desativação de funcionário e revogação imediata do token), corrigindo apenas incompatibilidades pontuais se encontradas.
3. Atualizar `README.md` raiz, `back-end/README.md` e `front-end/README.md` documentando as contas locais de teste (`ADMIN`, `EMPLOYEE`, `CUSTOMER`), a matriz de permissões por perfil e como autenticar no Swagger (`/docs`) usando `Bearer <token>`.
4. Executar `test`, `typecheck` e `build` tanto em `back-end/` quanto em `front-end/`.

Restrições:
- NÃO crie novas funcionalidades fora do PRD 2.
- NÃO execute `git commit` ou `git push`.
- Entregue relatório consolidado em PT-BR com comandos executados, resultados reais e eventuais recomendações futuras.
```

---

## 10. Matriz de Rastreabilidade da Fase 2

| Demanda do Usuário | Requisito no PRD 2 | Endpoint(s) / Rota(s) | Etapa(s) |
| :--- | :--- | :--- | :--- |
| Login com autenticação JWT 100% local | RF06, RNF06, RNF07 | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` + `/login`, `/cadastro` | B6, F6, I2 |
| 3 perfis: Cliente, Funcionário e Admin | RF07 | `auth-guard.ts`, `RoleGuard`, `GuestOnlyRoute`, `AppLayout` | B6, B8, F6, I2 |
| Funcionário operacional em agenda única | RF07, RF09 | `GET /api/appointments`, cancelamentos + `/admin/agenda` | B8, F6, F7 |
| Atalho para agendamento (modo recepção) | RF09 | `POST /api/appointments` (`customerId = null`) + `/` | B8, F6, F7 |
| Telas separadas por usuário logado | RF07, RNF09 | `AppLayout.tsx`, `router.tsx`, `RoleGuard` | F6 |
| Cadastro e gestão de funcionários pelo Admin | RF08 | `GET/POST/PATCH /api/users*` + `/admin/equipe` | B7, F8, I2 |
| Cliente ver e cancelar só os próprios horários | RF10 | `GET /api/appointments/me` + validação de posse em `/cancel` + `/meus-agendamentos` | B8, F7, I2 |
| Manter consulta de serviços e disponibilidade públicas | Seção 2 e 8.4 | `GET /api/services` (ativos), `GET /api/availability` | B8, I2 |
| Contas locais prontas para teste | RNF07 | `prisma/seed.ts` + READMEs | B6, I2 |
