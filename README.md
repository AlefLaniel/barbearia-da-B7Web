# Sistema de Barbearia B7Web

Aplicação local para agendamento de serviços e gestão operacional de uma barbearia. O monorepo contém uma API REST em Fastify/Prisma/SQLite e uma SPA em React/Vite.

## Requisitos

- Node.js 24.x e npm (o projeto foi preparado e validado com essa versão).
- Não é necessário Docker nem um banco externo: o SQLite é criado localmente pelo Prisma.

## Estrutura

- [`back-end/`](./back-end/): API, banco SQLite, migrations e seed.
- [`front-end/`](./front-end/): interface para clientes e painel administrativo.
- [`.docs/prd.md`](./.docs/prd.md): requisitos e contratos do produto.

## Executar localmente do zero

Abra dois terminais na raiz do repositório, um para cada aplicação.

### 1. Preparar e iniciar a API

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
O seed configura o expediente de segunda a sábado, das 09:00 às 19:00, domingo fechado e quatro serviços iniciais.

- API: `http://localhost:3333`
- Healthcheck: `http://localhost:3333/api/health`
- Swagger UI: `http://localhost:3333/docs`
- Especificação OpenAPI em JSON: `http://localhost:3333/docs/json`

### 2. Preparar e iniciar a interface

No segundo terminal, a partir da raiz:

```powershell
cd front-end
npm ci
Copy-Item .env.example .env
npm run dev
```

No macOS/Linux, use `cp .env.example .env` no lugar de `Copy-Item`.
Abra `http://localhost:5173`. Mantenha os hosts `localhost` nos dois endereços: a origem do navegador precisa corresponder ao `CORS_ORIGIN` da API.

Valores padrão:

| Configuração | Padrão | Arquivo |
| --- | --- | --- |
| Porta HTTP da API | `3333` | `back-end/.env` (`PORT`) |
| Origem permitida pelo CORS | `http://localhost:5173` | `back-end/.env` (`CORS_ORIGIN`) |
| URL base consumida pela SPA | `http://localhost:3333/api` | `front-end/.env` (`VITE_API_BASE_URL`) |
| Banco local | `file:./dev.db` | `back-end/.env` (`DATABASE_URL`, relativo a `back-end/prisma/`) |
| Fuso horário da barbearia | `America/Sao_Paulo` | `back-end/.env` (`BARBERSHOP_TIMEZONE`) |

Se alterar a porta ou host da interface, atualize `CORS_ORIGIN` na API. Se alterar a porta ou host da API, atualize `VITE_API_BASE_URL` na interface e use o mesmo endereço para a documentação Swagger.

## Fluxos e contratos da API

Todos os recursos abaixo retornam JSON e usam o prefixo `/api`. Os cinco fluxos públicos são listagem de serviços, disponibilidade, criação, listagem e cancelamento de agendamentos. O cancelamento pode ser feito por ID ou por telefone e data/hora.

| Fluxo | Requisição | Resposta de sucesso |
| --- | --- | --- |
| Serviços ativos | `GET /api/services` (opcional `?includeInactive=true`) | `200`: lista de `{ id, name, durationMinutes, priceInCents, description, isActive, createdAt, updatedAt }`. O preço é inteiro em centavos. |
| Disponibilidade | `GET /api/availability?date=AAAA-MM-DD&serviceId=<uuid>` | `200`: `{ date, serviceId, serviceDurationMinutes, isOpen, slots: [{ time, startAt, endAt }] }`. |
| Criar agendamento | `POST /api/appointments` com `{ serviceId, startAt, customerName, customerPhone, customerEmail? }` | `201`: agendamento com `id`, `status`, dados do cliente, `startAt`, `endAt` e resumo `service`. Telefone retorna normalizado; e-mail pode ser `null`. |
| Agendamentos futuros | `GET /api/appointments` (filtros opcionais `date=AAAA-MM-DD` e `customer=<termo>`) | `200`: lista de agendamentos `SCHEDULED`, ordenada por início. |
| Cancelar agendamento | `PATCH /api/appointments/:id/cancel` ou `POST /api/appointments/cancel` com `{ customerPhone, startAt }` ou `{ customerPhone, date, time }` | `200`: o mesmo objeto de agendamento com `status: "CANCELLED"` e `cancelledAt`. |

O objeto de agendamento inclui `id`, `serviceId`, `customerName`, `customerPhone`, `customerEmail`, `startAt`, `endAt`, `status`, `createdAt`, `cancelledAt` e `service` (`id`, `name`, `durationMinutes`, `priceInCents`). Erros usam `{ "error": { "code": "...", "message": "..." } }`.

### Painel administrativo

As telas `/admin/agenda`, `/admin/servicos` e `/admin/expediente` consomem os seguintes recursos:

- Agenda: `GET /api/appointments` com filtros de data/cliente e `PATCH /api/appointments/:id/cancel`.
- Serviços: `GET /api/services?includeInactive=true`, `POST /api/services`, `PATCH /api/services/:id`, `PATCH /api/services/:id/deactivate` e `PATCH /api/services/:id/activate`. Cadastros usam `{ name, durationMinutes, priceInCents, description }`.
- Expediente: `GET /api/business-hours` e `PUT /api/business-hours` com `{ days: [...] }`; cada dia contém `dayOfWeek`, `isOpen`, `openTime`, `closeTime` e `slotIntervalMinutes`.

As rotas administrativas não têm autenticação no MVP, conforme o PRD; use-as somente em ambiente local.

## Rotas da interface

- `/`: agendamento para clientes.
- `/cancelar`: cancelamento pelo cliente.
- `/admin/agenda`: agenda, filtros e cancelamento administrativo.
- `/admin/servicos`: gestão de serviços.
- `/admin/expediente`: configuração semanal.

## Testes e builds

Execute os comandos na pasta indicada:

| Projeto | Testes | Tipos | Build |
| --- | --- | --- | --- |
| Back-end (`back-end/`) | `npm test` | `npm run typecheck` | `npm run build` |
| Front-end (`front-end/`) | `npm test` | `npm run typecheck` | `npm run build` |

Para servir o build da interface localmente, use `npm run preview` em `front-end/` após `npm run build`.
Consulte [`front-end/README.md`](./front-end/README.md) e [`back-end/README.md`](./back-end/README.md) para instruções por aplicação.
