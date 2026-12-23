# Back-end — API REST da Barbearia (`barbearia-da-B7Web`)

API REST responsável pela autenticação JWT (`HS256`), controle de acesso por perfil (**RBAC**), gestão de equipe (`/api/users`), catálogo de serviços, configuração de expediente semanal, motor de disponibilidade de horários, agendamento transacional (com vínculo de cliente ou modo recepção) e cancelamento lógico com proteção de posse (**anti-IDOR**).

Projetada para rodar **100% localmente** com SQLite + Prisma ORM e criptografia nativa do Node.js (`node:crypto`), expondo contratos padronizados documentados em **OpenAPI 3 / Swagger (`/docs`)**.

---

## Sumário

- [Requisitos](#requisitos)
- [Stack Tecnológica](#stack-tecnológica)
- [Variáveis de Ambiente](#variáveis-de-ambiente)
- [Setup, Migrations, Seed e Contas de Teste](#setup-migrations-seed-e-contas-de-teste)
- [Scripts Disponíveis e Testes](#scripts-disponíveis-e-testes)
- [Documentação Interativa (Swagger / OpenAPI) e Autenticação `Bearer`](#documentação-interativa-swagger--openapi-e-autenticação-bearer)
- [Matriz de Permissões por Perfil (RBAC)](#matriz-de-permissões-por-perfil-rbac)
- [Padrão de Erros da API](#padrão-de-erros-da-api)
- [Exemplos de `curl` — Fluxos Públicos e Autenticados](#exemplos-de-curl--fluxos-públicos-e-autenticados)

---

## Requisitos

- **Node.js**: `v20+` (recomendado `v24 LTS`)
- **npm**: `v10+`
- Não requer Docker, servidor externo de banco de dados nem serviços externos de autenticação.

---

## Stack Tecnológica

- **Runtime & Linguagem**: Node.js + TypeScript (`strict: true`)
- **Servidor HTTP**: Fastify 5 + `@fastify/cors`
- **Segurança & Autenticação**: `node:crypto` nativo (`scrypt` com salt aleatório + `timingSafeEqual` para senhas e JWT `HS256` RFC 7519)
- **Validação & OpenAPI**: Zod + `fastify-type-provider-zod` + `@fastify/swagger` + `@fastify/swagger-ui` (`bearerAuth`)
- **Persistência**: Prisma ORM + SQLite (transações ACID)
- **Testes Automatizados**: Vitest (`app.inject` + bancos SQLite temporários isolados por teste)

---

## Variáveis de Ambiente

Crie o arquivo `back-end/.env` a partir de `back-end/.env.example`:

| Variável | Obrigatória | Padrão | Descrição |
| :--- | :---: | :--- | :--- |
| `PORT` | Não | `3333` | Porta TCP na qual o servidor HTTP Fastify escuta requisições. |
| `DATABASE_URL` | **Sim** | `"file:./dev.db"` | Caminho do arquivo SQLite local (relativo ao diretório `prisma/`). |
| `BARBERSHOP_TIMEZONE` | Não | `"America/Sao_Paulo"` | Fuso horário IANA oficial da barbearia para validação de expediente, virada do dia e cálculo de slots. |
| `CORS_ORIGIN` | Não | `"http://localhost:5173"` | Origens permitidas no CORS (`*` ou lista de URLs separadas por vírgula). |
| `JWT_SECRET` | **Sim** | — | Segredo HMAC SHA-256 para assinatura e validação de tokens JWT (mínimo de 32 caracteres; substitua em produção). |
| `JWT_EXPIRES_IN_SECONDS` | Não | `86400` | Tempo de validade do token JWT em segundos (`86400` = 24 horas). |
| `NODE_ENV` | Não | `"development"` | Ambiente de execução (`development`, `test` ou `production`). |

---

## Setup, Migrations, Seed e Contas de Teste

1. **Acesse a pasta do back-end e instale as dependências:**

   ```bash
   cd back-end
   npm ci
   ```

2. **Configure o arquivo `.env`:**

   Linux / macOS / Git Bash:
   ```bash
   cp .env.example .env
   ```

   Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```

3. **Execute as migrations do SQLite e popule os dados iniciais (seed):**

   ```bash
   npm run prisma:migrate
   npm run prisma:seed
   ```

   O seed é idempotente e configura:
   - **Expediente padrão**: Segunda a Sábado das `09:00` às `19:00` (grade de `30` minutos) e Domingo fechado.
   - **Serviços iniciais**: `Corte Masculino`, `Barba Completa`, `Combo Corte + Barba` e `Acabamento e Sobrancelha`.
   - **3 contas locais de teste** (uma para cada perfil RBAC):

   | Perfil (`role`) | Nome | E-mail | Senha Local (Seed) | Telefone |
   | :--- | :--- | :--- | :--- | :--- |
   | `ADMIN` | Administrador B7Web | `admin@barbeariab7.local` | `Admin@123` | `11999990001` |
   | `EMPLOYEE` | Funcionário B7Web | `funcionario@barbeariab7.local` | `Func@123` | `11999990002` |
   | `CUSTOMER` | Cliente B7Web | `cliente@barbeariab7.local` | `Cliente@123` | `11999990003` |

   > *Nota de segurança:* As credenciais acima são fictícias para desenvolvimento local. Em produção, configure `JWT_SECRET` forte e credenciais administrativas seguras via ambiente.

4. **Inicie o servidor em modo de desenvolvimento (hot-reload):**

   ```bash
   npm run dev
   ```

5. **Build e execução de produção (opcional):**

   ```bash
   npm run build
   npm start
   ```

---

## Scripts Disponíveis e Testes

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia a API em modo watch (`tsx watch src/server.ts`). |
| `npm run build` | Compila o projeto TypeScript para `dist/`. |
| `npm start` | Executa a versão compilada (`node dist/src/server.js`). |
| `npm run typecheck` | Valida tipos estaticamente sem emitir arquivos (`tsc --noEmit`). |
| `npm test` | Executa toda a suíte de testes unitários, de rotas e E2E (`vitest run`). |
| `npm run test:watch` | Executa o Vitest em modo interativo. |
| `npm run prisma:generate` | Regenera o Prisma Client a partir de `prisma/schema.prisma`. |
| `npm run prisma:migrate` | Aplica migrations em desenvolvimento (`prisma migrate dev`). |
| `npm run prisma:seed` | Popula expediente semanal, serviços iniciais e as 3 contas de teste (`prisma db seed`). |

> Os testes de integração e E2E (`tests/integration/*.test.ts`) criam arquivos SQLite temporários exclusivos no diretório temporário do sistema operacional e os removem ao término de cada teste, preservando intacto o banco local `prisma/dev.db`.

---

## Documentação Interativa (Swagger / OpenAPI) e Autenticação `Bearer`

Com o servidor em execução (padrão `http://localhost:3333`):

- **Swagger UI (interativo)**: `http://localhost:3333/docs`
- **Especificação OpenAPI 3.0 (JSON)**: `http://localhost:3333/docs/json`
- **Healthcheck**: `http://localhost:3333/api/health`

### Como autenticar no Swagger (`/docs`)

A especificação OpenAPI registra o esquema de segurança `bearerAuth` (`HTTP Bearer JWT`). Para testar rotas protegidas diretamente pelo navegador:

1. Abra `http://localhost:3333/docs`.
2. Expanda `POST /api/auth/login` (tag **Auth**), clique em **Try it out** e envie um JSON com e-mail e senha de qualquer conta de teste, por exemplo:
   ```json
   {
     "email": "admin@barbeariab7.local",
     "password": "Admin@123"
   }
   ```
3. Copie a string `token` retornada na resposta `200 OK`.
4. Clique no botão **Authorize** (canto superior direito do Swagger UI).
5. No campo **`Value`** de `bearerAuth (http, Bearer)`, cole **somente o `<token>`** (o Swagger UI adiciona automaticamente o prefixo `Bearer ` no cabeçalho HTTP `Authorization: Bearer <token>`).
6. Clique em **Authorize** e depois em **Close**. Todas as chamadas subsequentes feitas pelo botão **Execute** nas rotas com cadeado enviarão o token configurado.

---

## Matriz de Permissões por Perfil (RBAC)

Em toda requisição autenticada, o hook `authenticateJwt` verifica a assinatura `HS256`, o prazo de expiração (`exp`) e consulta o usuário no SQLite para garantir `isActive === true`. Caso uma conta seja desativada (`PATCH /api/users/:id/deactivate`), qualquer token anteriormente emitido para ela passa a receber **`401 UNAUTHORIZED` imediatamente**.

| Endpoint | Visitante (Sem Token) | `CUSTOMER` | `EMPLOYEE` | `ADMIN` |
| :--- | :---: | :---: | :---: | :---: |
| `GET /api/health` e `GET /docs` | ✅ | ✅ | ✅ | ✅ |
| `POST /api/auth/register` | ✅ (fixa `role = CUSTOMER`) | ✅ | ✅ | ✅ |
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
| `GET /api/appointments` (agenda geral) | ❌ `401` | ❌ `403` | ✅ | ✅ |
| `PATCH /api/appointments/:id/cancel` | ❌ `401` | ⚠️ Somente próprios (`403` se alheio) | ✅ | ✅ |
| `POST /api/appointments/cancel` | ❌ `401` | ⚠️ Somente próprios (`403` se alheio) | ✅ | ✅ |
| `GET /api/users` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `POST /api/users` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `PATCH /api/users/:id` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |
| `PATCH /api/users/:id/deactivate\|activate` | ❌ `401` | ❌ `403` | ❌ `403` | ✅ |

---

## Padrão de Erros da API

Todas as respostas de erro utilizam um envelope JSON consistente (sem expor `passwordHash`, segredos ou stack trace):

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Você não possui permissão para executar esta operação."
  }
}
```

Principais códigos de erro:
- `400 Bad Request`: `VALIDATION_ERROR`, `BAD_REQUEST`
- `401 Unauthorized`: `UNAUTHORIZED`, `INVALID_CREDENTIALS`
- `403 Forbidden`: `FORBIDDEN`, `USER_INACTIVE`
- `404 Not Found`: `USER_NOT_FOUND`, `SERVICE_NOT_FOUND`, `APPOINTMENT_NOT_FOUND`, `ROUTE_NOT_FOUND`
- `409 Conflict`: `EMAIL_ALREADY_EXISTS`, `APPOINTMENT_CONFLICT`, `APPOINTMENT_ALREADY_CANCELLED`
- `422 Unprocessable Entity`: `SELF_ACTION_FORBIDDEN`, `SERVICE_INACTIVE`, `APPOINTMENT_IN_PAST`, `OUTSIDE_BUSINESS_HOURS`
- `500 Internal Server Error`: `INTERNAL_SERVER_ERROR`

---

## Exemplos de `curl` — Fluxos Públicos e Autenticados

Nos exemplos abaixo, assuma a API rodando em `http://localhost:3333`.

### 1. Autenticar e obter o token JWT (`POST /api/auth/login`)

```bash
curl -X POST "http://localhost:3333/api/auth/login" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "email": "cliente@barbeariab7.local",
    "password": "Cliente@123"
  }'
```

Guarde o campo `token` retornado para enviar nas chamadas autenticadas (`Authorization: Bearer <token>`).

---

### 2. Listar Serviços (`GET /api/services`)

Público para serviços ativos (`isActive = true`):

```bash
curl -X GET "http://localhost:3333/api/services" \
  -H "Accept: application/json"
```

Incluindo serviços inativos (exclusivo `ADMIN`):

```bash
curl -X GET "http://localhost:3333/api/services?includeInactive=true" \
  -H "Authorization: Bearer COLE_AQUI_TOKEN_ADMIN" \
  -H "Accept: application/json"
```

---

### 3. Verificar Disponibilidade de Horários (`GET /api/availability` — Público)

```bash
curl -X GET "http://localhost:3333/api/availability?date=2026-12-28&serviceId=COLE_AQUI_O_UUID_DO_SERVICO" \
  -H "Accept: application/json"
```

---

### 4. Criar Agendamento (`POST /api/appointments` — Autenticado)

Quando autenticado como `CUSTOMER`, a API vincula automaticamente `customerId = user.id`. Quando autenticado como `EMPLOYEE` ou `ADMIN` (**Modo Recepção**), grava `customerId = null`:

```bash
curl -X POST "http://localhost:3333/api/appointments" \
  -H "Authorization: Bearer COLE_AQUI_O_TOKEN_JWT" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "serviceId": "COLE_AQUI_O_UUID_DO_SERVICO",
    "startAt": "2026-12-28T14:00:00-03:00",
    "customerName": "Cliente B7Web",
    "customerPhone": "(11) 99999-0003",
    "customerEmail": "cliente@barbeariab7.local"
  }'
```

---

### 5. Consultar Meus Agendamentos (`GET /api/appointments/me` — Autenticado)

Retorna apenas agendamentos futuros ativos do usuário logado (ou todos, incluindo passados e cancelados, com `?includeHistory=true`):

```bash
curl -X GET "http://localhost:3333/api/appointments/me?includeHistory=true" \
  -H "Authorization: Bearer COLE_AQUI_TOKEN_CLIENTE" \
  -H "Accept: application/json"
```

---

### 6. Listar Agenda Geral (`GET /api/appointments` — `EMPLOYEE` e `ADMIN`)

```bash
curl -X GET "http://localhost:3333/api/appointments?date=2026-12-28&customer=Cliente" \
  -H "Authorization: Bearer COLE_AQUI_TOKEN_EMPLOYEE_OU_ADMIN" \
  -H "Accept: application/json"
```

---

### 7. Cancelar Agendamento (`PATCH /api/appointments/:id/cancel` ou `POST /api/appointments/cancel`)

`EMPLOYEE` e `ADMIN` cancelam qualquer agendamento; `CUSTOMER` cancela apenas agendamentos próprios (`403 FORBIDDEN` se tentar cancelar horário de terceiro):

```bash
curl -X PATCH "http://localhost:3333/api/appointments/COLE_AQUI_O_UUID_DO_AGENDAMENTO/cancel" \
  -H "Authorization: Bearer COLE_AQUI_O_TOKEN_JWT" \
  -H "Accept: application/json"
```

---

### 8. Gestão de Equipe e Usuários (`/api/users` — Exclusivo `ADMIN`)

```bash
curl -X POST "http://localhost:3333/api/users" \
  -H "Authorization: Bearer COLE_AQUI_TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "name": "Marcos Barbeiro",
    "email": "marcos@barbeariab7.local",
    "phone": "(11) 97777-6666",
    "password": "SenhaInicial123",
    "role": "EMPLOYEE"
  }'
```

Demais endpoints do módulo:
- `GET /api/users?role=EMPLOYEE&includeInactive=true&search=marcos`
- `PATCH /api/users/:id` (edição parcial e redefinição opcional de senha; bloqueia auto-rebaixamento do `ADMIN` com `422 SELF_ACTION_FORBIDDEN`)
- `PATCH /api/users/:id/deactivate` (revoga acesso imediatamente; bloqueia auto-desativação com `422 SELF_ACTION_FORBIDDEN`)
- `PATCH /api/users/:id/activate`
