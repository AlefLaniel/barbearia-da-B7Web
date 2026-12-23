# Back-end — API REST da Barbearia (`barbearia-da-B7Web`)

API REST responsável pelo catálogo de serviços, configuração de expediente semanal, motor de cálculo de disponibilidade de horários, agendamento transacional (com prevenção de sobreposição) e cancelamento lógico de agendamentos.

Projetada para rodar **100% localmente** com SQLite + Prisma ORM e expor contratos padronizados documentados em **OpenAPI 3 / Swagger (`/docs`)**, facilitando tanto o consumo pelo `front-end/` quanto integrações externas futuras (bots de WhatsApp, agentes de IA, webhooks ou fluxos no n8n).

---

## Sumário

- [Requisitos](#requisitos)
- [Stack Tecnológica](#stack-tecnológica)
- [Variáveis de Ambiente](#variáveis-de-ambiente)
- [Setup, Migrations, Seed e Execução](#setup-migrations-seed-e-execução)
- [Scripts Disponíveis e Testes](#scripts-disponíveis-e-testes)
- [Documentação Interativa (Swagger / OpenAPI)](#documentação-interativa-swagger--openapi)
- [Padrão de Erros da API](#padrão-de-erros-da-api)
- [Exemplos de `curl` — Endpoints Públicos](#exemplos-de-curl--endpoints-públicos)
- [Endpoints de Gestão e Apoio](#endpoints-de-gestão-e-apoio)

---

## Requisitos

- **Node.js**: `v20+` (recomendado `v24 LTS`)
- **npm**: `v10+`
- Não requer Docker nem servidor externo de banco de dados (utiliza **SQLite** local gerenciado pelo Prisma).

---

## Stack Tecnológica

- **Runtime & Linguagem**: Node.js + TypeScript (`strict: true`)
- **Servidor HTTP**: Fastify 5 + `@fastify/cors`
- **Validação & OpenAPI**: Zod + `fastify-type-provider-zod` + `@fastify/swagger` + `@fastify/swagger-ui`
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

## Setup, Migrations, Seed e Execução

1. **Acesse a pasta do back-end e instale as dependências:**

   ```bash
   cd back-end
   npm install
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

   > O seed configura automaticamente o expediente padrão (**Segunda a Sábado das `09:00` às `19:00`**, **Domingo fechado**, grade de `30` minutos), cadastra 4 serviços iniciais (`Corte Masculino`, `Barba Completa`, `Combo Corte + Barba` e `Acabamento e Sobrancelha`) e cria de forma idempotente 3 contas locais de desenvolvimento:
   >
   > | Perfil (`role`) | E-mail | Senha Local (Seed) | Telefone |
   > | :--- | :--- | :--- | :--- |
   > | `ADMIN` | `admin@barbeariab7.local` | `Admin@123` | `11999990001` |
   > | `EMPLOYEE` | `funcionario@barbeariab7.local` | `Func@123` | `11999990002` |
   > | `CUSTOMER` | `cliente@barbeariab7.local` | `Cliente@123` | `11999990003` |
   >
   > *Nota de segurança:* As credenciais acima são exclusivamente fictícias para desenvolvimento e testes locais. Em produção, defina `JWT_SECRET` e credenciais administrativas seguras via variáveis de ambiente.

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
| `npm run prisma:seed` | Popula expediente semanal e serviços iniciais (`prisma db seed`). |

> Os testes de integração e E2E (`tests/integration/*.test.ts`) criam arquivos SQLite temporários exclusivos no diretório temporário do sistema operacional e os removem ao término de cada teste, sem alterar o banco local `prisma/dev.db`.

---

## Documentação Interativa (Swagger / OpenAPI)

Com o servidor em execução (padrão `http://localhost:3333`):

- **Swagger UI (interativo)**: `http://localhost:3333/docs`
- **Especificação OpenAPI 3.0 (JSON)**: `http://localhost:3333/docs/json`
- **Healthcheck**: `http://localhost:3333/api/health`

---

## Padrão de Erros da API

Todas as respostas de erro utilizam um envelope JSON consistente:

```json
{
  "error": {
    "code": "APPOINTMENT_CONFLICT",
    "message": "O horário selecionado não está mais disponível."
  }
}
```

Principais códigos de erro:
- `400 Bad Request`: `VALIDATION_ERROR`, `BAD_REQUEST`
- `401 Unauthorized`: `UNAUTHORIZED`, `INVALID_CREDENTIALS`
- `403 Forbidden`: `FORBIDDEN`, `USER_INACTIVE`
- `404 Not Found`: `SERVICE_NOT_FOUND`, `APPOINTMENT_NOT_FOUND`, `ROUTE_NOT_FOUND`
- `409 Conflict`: `EMAIL_ALREADY_EXISTS`, `APPOINTMENT_CONFLICT`, `APPOINTMENT_ALREADY_CANCELLED`
- `422 Unprocessable Entity`: `SERVICE_INACTIVE`, `APPOINTMENT_IN_PAST`, `OUTSIDE_BUSINESS_HOURS`
- `500 Internal Server Error`: `INTERNAL_SERVER_ERROR`

---

## Exemplos de `curl` — Endpoints Públicos

Nos exemplos abaixo, assuma a API rodando em `http://localhost:3333`.

### 1. Listar Serviços (`GET /api/services`)

Lista por padrão apenas os serviços ativos (`isActive = true`), ordenados alfabeticamente e com preços em centavos (`priceInCents`):

```bash
curl -X GET "http://localhost:3333/api/services" \
  -H "Accept: application/json"
```

Para incluir também serviços inativos (visão administrativa):

```bash
curl -X GET "http://localhost:3333/api/services?includeInactive=true" \
  -H "Accept: application/json"
```

---

### 2. Verificar Disponibilidade de Horários (`GET /api/availability`)

Retorna os slots livres em uma data civil (`YYYY-MM-DD`) que comportam integralmente a duração do serviço informado (`serviceId`), descontando agendamentos `SCHEDULED` e horários já passados:

```bash
curl -X GET "http://localhost:3333/api/availability?date=2026-12-21&serviceId=COLE_AQUI_O_UUID_DO_SERVICO" \
  -H "Accept: application/json"
```

Exemplo de resposta (`200 OK`):

```json
{
  "date": "2026-12-21",
  "serviceId": "8f14e45f-ea7a-4b10-9c3d-1234567890ab",
  "serviceDurationMinutes": 30,
  "isOpen": true,
  "slots": [
    {
      "time": "09:00",
      "startAt": "2026-12-21T12:00:00.000Z",
      "endAt": "2026-12-21T12:30:00.000Z"
    }
  ]
}
```

---

### 3. Criar Agendamento (`POST /api/appointments`)

Agenda um serviço ativo em transação ACID. Aceita `startAt` em ISO-8601 (tanto o valor UTC retornado pelo slot da disponibilidade quanto com offset explícito `-03:00`). O campo `customerPhone` aceita máscaras e é normalizado automaticamente para dígitos; `customerEmail` é opcional:

```bash
curl -X POST "http://localhost:3333/api/appointments" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "serviceId": "COLE_AQUI_O_UUID_DO_SERVICO",
    "startAt": "2026-12-21T14:00:00-03:00",
    "customerName": "João Silva",
    "customerPhone": "(11) 99999-8888",
    "customerEmail": "joao@email.com"
  }'
```

---

### 4. Listar Agendamentos Futuros (`GET /api/appointments`)

Lista agendamentos futuros ativos (`startAt >= agora` e `status = "SCHEDULED"`) em ordem cronológica (`startAt ASC`).

Sem filtros:

```bash
curl -X GET "http://localhost:3333/api/appointments" \
  -H "Accept: application/json"
```

Com filtros opcionais combináveis por `date` (`YYYY-MM-DD`) e `customer` (busca parcial por nome, e-mail ou dígitos do telefone):

```bash
curl -X GET "http://localhost:3333/api/appointments?date=2026-12-21&customer=Joao" \
  -H "Accept: application/json"
```

---

### 5. Cancelar Agendamento

O cancelamento é lógico (`status: "CANCELLED"` + `cancelledAt`) e libera imediatamente o horário na consulta de disponibilidade. Suporta dois modos:

#### 5a. Cancelar por ID (`PATCH /api/appointments/:id/cancel`)

```bash
curl -X PATCH "http://localhost:3333/api/appointments/COLE_AQUI_O_UUID_DO_AGENDAMENTO/cancel" \
  -H "Accept: application/json"
```

#### 5b. Cancelar por Telefone + Data/Hora (`POST /api/appointments/cancel`)

Usando data civil (`YYYY-MM-DD`) e horário local (`HH:mm`) no fuso da barbearia:

```bash
curl -X POST "http://localhost:3333/api/appointments/cancel" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "customerPhone": "(11) 99999-8888",
    "date": "2026-12-21",
    "time": "14:00"
  }'
```

Ou informando o instante `startAt` em ISO-8601:

```bash
curl -X POST "http://localhost:3333/api/appointments/cancel" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "customerPhone": "11999998888",
    "startAt": "2026-12-21T14:00:00-03:00"
  }'
```

---

## Endpoints de Gestão e Apoio

Além dos endpoints públicos principais, a API expõe as rotas operacionais documentadas em `/docs`:

- `POST /api/auth/register` — Auto-cadastro público de conta de cliente (`role = "CUSTOMER"`), retornando `{ token, user }`.
- `POST /api/auth/login` — Autenticação com e-mail e senha, retornando `{ token, user }`.
- `GET /api/auth/me` — Consulta os dados públicos do perfil autenticado (`Authorization: Bearer <token>`).
- `POST /api/services` — Cadastra um novo serviço.
- `PATCH /api/services/:id` — Atualiza parcialmente nome, duração, preço ou descrição de um serviço.
- `PATCH /api/services/:id/deactivate` — Desativa logicamente um serviço (`isActive = false`).
- `PATCH /api/services/:id/activate` — Reativa um serviço (`isActive = true`).
- `GET /api/business-hours` — Consulta o horário de funcionamento dos 7 dias da semana (`0` = Domingo a `6` = Sábado).
- `PUT /api/business-hours` — Atualiza o horário de funcionamento semanal completo.
- `GET /api/health` — Verifica saúde operacional, serviço, timezone configurado e timestamp atual.
