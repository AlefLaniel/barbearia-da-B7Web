# PRD e Plano de Implementação — Sistema de Barbearia (`barbearia-da-B7Web`)

> **Documento vivo de especificação e engenharia.**
> Baseado nos requisitos levantados em [braindump.md](./braindump.md), este PRD consolida o escopo funcional e não funcional, as decisões de arquitetura, a stack recomendada, os contratos da API REST e o plano incremental de implementação separado entre `back-end` e `front-end`, incluindo prompts prontos para execução em novas sessões de chat.

---

## 1. Visão Geral do Produto e Objetivos

### 1.1 Contexto e Propósito
O projeto **Sistema de Barbearia (`barbearia-da-B7Web`)** tem como objetivo central digitalizar o fluxo de agendamentos e a gestão básica de serviços de uma barbearia.

A aplicação será estruturada em um **único repositório Git** contendo duas aplicações desacopladas em pastas distintas na raiz:
- `back-end/`: API REST responsável pelas regras de negócio, persistência de dados, cálculo de disponibilidade, validação de expediente e documentação OpenAPI.
- `front-end/`: Aplicação web responsiva (SPA) para atendimento ao cliente e painel operacional da barbearia.

### 1.2 Objetivos Principais
1. **Autoatendimento do Cliente**: Permitir visualizar serviços ativos, consultar horários realmente livres para a duração do serviço escolhido, criar agendamentos e cancelar agendamentos existentes (por ID ou por telefone + data/hora).
2. **Gestão da Barbearia**: Permitir cadastrar, listar, editar e desativar/reativar serviços, configurar o horário de funcionamento por dia da semana e consultar/cancelar agendamentos futuros com filtros por data e cliente.
3. **Pronto para Integrações Futuras**: Expor os 5 endpoints públicos essenciais de forma limpa, padronizada e documentada em **Swagger / OpenAPI (`/docs`)**, permitindo que bots de WhatsApp, agentes de IA, webhooks ou automações (como n8n) integrem facilmente no futuro sem acoplamento ao front-end.
4. **Execução 100% Local e Simples**: Garantir que qualquer desenvolvedor consiga clonar o repositório, instalar dependências com `npm`, rodar migrations/seed e subir `back-end` e `front-end` localmente no Windows, Linux ou macOS sem depender de Docker ou infraestrutura em nuvem.

---

## 2. Premissas e Decisões de Produto/Arquitetura (Alinhamento de Escopo)

Para resolver pequenas ambiguidades do levantamento inicial de forma segura, reversível e aderente aos critérios de negócio, adotam-se as seguintes decisões:

1. **Identificação do Cliente (`nome + telefone/e-mail`) vs. Cancelamento (`por ID ou por telefone + data/hora`)**:
   - Na criação do agendamento, `customerName` (nome) e `customerPhone` (telefone) são **obrigatórios**, enquanto `customerEmail` (e-mail) é **opcional** (validado quando preenchido).
   - O telefone é normalizado no `back-end` removendo máscaras e mantendo apenas dígitos (ex.: `(11) 99999-8888` torna-se `11999998888`).
   - *Justificativa*: Como o sistema precisa suportar cancelamento por `telefone + data/hora`, tornar o telefone obrigatório garante que 100% dos agendamentos possam ser localizados e cancelados com segurança por essa chave, além do cancelamento direto por `ID`.

2. **Representação Monetária sem Erros de Ponto Flutuante**:
   - O preço do serviço é armazenado no banco e trafegado na API como número inteiro em centavos (`priceInCents`, por exemplo `4500` para `` `R$ 45,00` ``).
   - O `front-end` converte e formata para moeda brasileira (BRL) apenas na camada de apresentação.

3. **Preservação de Histórico (Desativação e Cancelamento Lógicos)**:
   - **Serviços**: Nunca sofrem exclusão física (`DELETE`). A desativação marca `isActive = false`, ocultando o serviço da vitrine pública e impedindo novos agendamentos, sem quebrar agendamentos futuros ou históricos já vinculados.
   - **Agendamentos**: O cancelamento altera `status` de `SCHEDULED` para `CANCELLED` e registra `cancelledAt`, liberando o intervalo de horário imediatamente para novos agendamentos sem perder rastreabilidade.

4. **Endpoints Públicos no MVP (Sem Barreira de Autenticação Inicial)**:
   - Para atender diretamente ao objetivo de endpoints públicos fáceis de integrar posteriormente, a API não exigirá autenticação no MVP.
   - No `front-end`, a experiência será organizada em rotas separadas entre **Área do Cliente** (`/`, `/cancelar`) e **Painel da Barbearia** (`/admin/agenda`, `/admin/servicos`, `/admin/expediente`), facilitando a inclusão futura de autenticação administrativa sem quebrar os contratos públicos.

5. **Grade de Slots, Cálculo de Término e Fuso Horário**:
   - A grade de consulta de disponibilidade usa um intervalo padrão configurável (`slotIntervalMinutes = 30`, gerando candidatos como `09:00`, `09:30`, `10:00`...).
   - O horário de término (`endAt`) **nunca** é informado pelo cliente: é sempre calculado pelo `back-end` como `startAt + service.durationMinutes`.
   - O fuso horário padrão da barbearia é configurável via variável de ambiente (`BARBERSHOP_TIMEZONE=America/Sao_Paulo`), evitando divergências entre horário local e UTC na validação de expediente e na virada do dia.

---

## 3. Requisitos Funcionais e Critérios de Aceite

### RF01 — Gestão de Serviços
- **Descrição**: Cadastrar, listar, editar, desativar e reativar serviços da barbearia.
- **Campos do Serviço**:
  - `id`: UUID gerado automaticamente.
  - `name`: Texto obrigatório (2 a 100 caracteres).
  - `durationMinutes`: Inteiro positivo em minutos (ex.: `15`, `30`, `45`, `60`; mínimo 5, máximo 480).
  - `priceInCents`: Inteiro não negativo em centavos (`>= 0`).
  - `description`: Texto opcional (até 500 caracteres).
  - `isActive`: Booleano (`true` por padrão).
- **Critérios de Aceite**:
  - `GET /api/services` retorna por padrão apenas serviços ativos (`isActive = true`), ordenados alfabeticamente.
  - Com `?includeInactive=true`, retorna também serviços desativados para o painel de gestão.
  - Não é permitido cadastrar serviço com duração menor ou igual a zero ou preço negativo.
  - Ao desativar um serviço, ele não pode mais receber novos agendamentos.

### RF02 — Agendamento de Serviço
- **Descrição**: Permitir que um cliente agende um serviço ativo em uma data/hora específica informando nome, telefone e e-mail opcional.
- **Critérios de Aceite**:
  - O serviço deve existir e estar com `isActive = true`.
  - Não é permitido agendar no passado (`startAt <= agora`).
  - O agendamento completo (`[startAt, startAt + durationMinutes)`) deve caber integralmente dentro do expediente configurado para aquele dia da semana.
  - Não pode haver sobreposição com nenhum agendamento existente cujo `status` seja `SCHEDULED`.
  - Em caso de sucesso, retorna `201 Created` com os dados do agendamento, incluindo o `id` utilizável em cancelamentos.

### RF03 — Consulta de Disponibilidade de Horários no Dia
- **Descrição**: Consultar horários de início livres em um dia (`YYYY-MM-DD`) para um serviço específico (`serviceId`).
- **Critérios de Aceite**:
  - Valida se o serviço existe e está ativo (`404` se inexistente, `422` se inativo).
  - Consulta a regra de funcionamento do dia da semana correspondente à `date`.
  - Se o dia estiver fechado (`isOpen = false`), retorna lista de slots vazia e indicação `isOpen: false`.
  - Se o dia estiver aberto, gera candidatos entre `openTime` e `closeTime` respeitando `slotIntervalMinutes` e garantindo que `slotInicio + durationMinutes <= closeTime`.
  - Remove qualquer candidato cujo intervalo `[slotInicio, slotInicio + durationMinutes)` sobreponha algum agendamento ativo (`SCHEDULED`) naquele dia.
  - Se `date` for a data atual no fuso da barbearia, remove horários já passados (`slotInicio <= agora`).

### RF04 — Listagem de Agendamentos Futuros
- **Descrição**: Listar agendamentos futuros (`startAt >= agora` e `status = SCHEDULED` por padrão), ordenados do mais próximo ao mais distante (`startAt ASC`), com filtros por data ou cliente.
- **Critérios de Aceite**:
  - Sem filtros, lista todos os agendamentos futuros ativos ordenados cronologicamente.
  - Filtro `?date=YYYY-MM-DD` restringe aos agendamentos daquela data específica.
  - Filtro `?customer=<termo>` busca por correspondência parcial case-insensitive em `customerName` ou `customerEmail`, ou por correspondência nos dígitos de `customerPhone`.
  - Filtros `date` e `customer` podem ser combinados.

### RF05 — Cancelamento de Agendamento
- **Descrição**: Cancelar um agendamento ativo alterando seu status para `CANCELLED`.
- **Modos Suportados**:
  1. **Por ID**: `PATCH /api/appointments/:id/cancel`.
  2. **Por Telefone + Data/Hora**: `POST /api/appointments/cancel` recebendo `{ customerPhone, startAt }` ou `{ customerPhone, date, time }`.
- **Critérios de Aceite**:
  - Se o agendamento não for encontrado, retorna `404 Not Found`.
  - Se o agendamento já estiver cancelado (`CANCELLED`), retorna `409 Conflict` (ou erro de negócio claro indicando que já foi cancelado).
  - Após o cancelamento, o intervalo ocupado volta a aparecer imediatamente na consulta de disponibilidade (`RF03`) e o agendamento deixa de bloquear novos horários.

---

## 4. Requisitos Não-Funcionais

- **RNF01 — Horário de Funcionamento Configurável**:
  - Configurável por dia da semana (`0` = Domingo a `6` = Sábado), com `isOpen`, `openTime` (`HH:mm`), `closeTime` (`HH:mm`) e `slotIntervalMinutes`.
  - Seed inicial padrão: **Segunda a Sábado das `09:00` às `19:00`**, **Domingo fechado**, com grade de `30` minutos.
  - Validação garantindo `openTime < closeTime` sempre que `isOpen = true`.
- **RNF02 — Integridade de Agenda e Prevenção de Sobreposição**:
  - Verificação de conflitos e inserção executadas dentro de transação no banco de dados para evitar condições de corrida em requisições simultâneas.
  - Intervalos contíguos são permitidos (ex.: um corte de `09:00` às `09:30` não bloqueia outro iniciando às `09:30`).
- **RNF03 — Portabilidade e Execução Local**:
  - Ambiente alvo validado no workspace: **Node.js v24 + npm**.
  - Banco local **SQLite** via Prisma (arquivo local versionado por migrations, sem precisar instalar PostgreSQL/Docker na máquina), com `.env.example` documentando todas as variáveis.
- **RNF04 — Qualidade de Código, Arquitetura e Testes**:
  - Código em TypeScript estrito (`strict: true`), princípios **SOLID** e **Clean Code**, separação por domínio/funcionalidade, validação nas fronteiras (Zod) e tratamento centralizado de erros sem exposição de stack trace em produção.
  - Suíte automatizada de testes unitários e de integração cobrindo cálculo de slots, sobreposição, expediente, filtros e cancelamentos.
- **RNF05 — Usabilidade, Acessibilidade e Responsividade**:
  - Interface mobile-first, navegação por teclado, contrastes adequados, rótulos semânticos e estados claros de carregamento, vazio e erro.

---

## 5. Sugestão e Justificativa da Stack Tecnológica

A stack recomendada prioriza **produtividade, tipagem compartilhada, zero fricção para rodar localmente** e **facilidade de integração externa via API REST**.

| Camada | Tecnologia Recomendada | Por que é a melhor escolha para este projeto |
| :--- | :--- | :--- |
| **Linguagem (Full Stack)** | **TypeScript** | Unifica tipagem estática entre `back-end` e `front-end`, reduz bugs de contrato e facilita manutenção. |
| **Back-end HTTP** | **Node.js v24 + Fastify + `fastify-type-provider-zod`** | Muito rápido, leve e gera documentação **OpenAPI/Swagger (`/docs`)** automaticamente a partir dos schemas Zod (ideal para futuras integrações). Alternativa tradicional: *Express*, que exige configuração manual de Swagger e validação separada. |
| **Validação de Dados** | **Zod** | Garante *Fail Fast* nas fronteiras da API e nos formulários do front-end com mensagens claras e inferência automática de tipos. |
| **ORM & Banco Local** | **Prisma ORM + SQLite** | Roda 100% local com zero instalação de banco externo ou Docker, suporta transações ACID e migrations versionadas, e permite migrar para **PostgreSQL** futuramente alterando apenas o `provider` e `DATABASE_URL`. |
| **Testes Back-end** | **Vitest** (+ `app.inject` nativo do Fastify) | Execução extremamente rápida em TypeScript, permitindo testar rotas HTTP reais em memória sem precisar abrir porta de rede. |
| **Front-end Core** | **React 19 + Vite + React Router** | Como o projeto pede explicitamente separação em pastas `front-end` e `back-end`, React + Vite entrega SPA rápida, build simples e desacoplamento total (mais enxuto que Next.js, já que não há necessidade de SSR). |
| **Estado Servidor & Forms** | **TanStack Query + React Hook Form + Zod** | Invalidação automática de cache (ao criar/cancelar agendamento, a disponibilidade atualiza na hora) e formulários performáticos com validação consistente. |
| **Estilização & Ícones** | **Tailwind CSS + Lucide Icons** | Desenvolvimento ágil de interface moderna e responsiva para barbearia, com total controle de acessibilidade. |
| **Datas no Front-end** | **date-fns** | Leve, modular e com ótimo suporte a formatação em `pt-BR`. |
| **Testes Front-end** | **Vitest + React Testing Library** | Valida fluxos críticos de agendamento, cancelamento e gestão sem complexidade excessiva. |

---

## 6. Arquitetura e Organização de Diretórios

### 6.1 Visão Arquitetural

```mermaid
flowchart LR
    WebApp["Front-end SPA (React + Vite)"] -->|"HTTP/JSON"| Api["API REST Fastify (/api + /docs)"]
    FutureIntegrations["Integrações Futuras (Bots / IA / n8n)"] -->|"HTTP/JSON"| Api
    Api --> Modules["Módulos de Domínio (Services, BusinessHours, Availability, Appointments)"]
    Modules --> Prisma["Prisma ORM (Transações e Queries)"]
    Prisma --> Db[("SQLite Local (dev.db)")]
```

### 6.2 Estrutura do Repositório Raiz

```text
barbearia-da-B7Web/
├── .docs/
│   ├── braindump.md
│   └── prd.md
├── back-end/
├── front-end/
├── .gitignore
└── README.md
```

### 6.3 Estrutura Modular do `back-end/`

Organização por domínio/funcionalidade, isolando configuração (`config/`), infraestrutura (`infra/`), regras de negócio (`modules/`) e utilitários compartilhados específicos (`shared/`):

```text
back-end/
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts
│   └── migrations/
├── src/
│   ├── config/
│   │   └── env.ts
│   ├── infra/
│   │   ├── database/
│   │   │   └── prisma-client.ts
│   │   └── http/
│   │       ├── app.ts
│   │       └── error-handler.ts
│   ├── modules/
│   │   ├── services/
│   │   │   ├── services.routes.ts
│   │   │   ├── services.controller.ts
│   │   │   ├── services.service.ts
│   │   │   ├── services.repository.ts
│   │   │   ├── services.schema.ts
│   │   │   ├── services.types.ts
│   │   │   └── services.service.test.ts
│   │   ├── business-hours/
│   │   │   ├── business-hours.routes.ts
│   │   │   ├── business-hours.controller.ts
│   │   │   ├── business-hours.service.ts
│   │   │   ├── business-hours.repository.ts
│   │   │   ├── business-hours.schema.ts
│   │   │   └── business-hours.service.test.ts
│   │   ├── availability/
│   │   │   ├── availability.routes.ts
│   │   │   ├── availability.controller.ts
│   │   │   ├── availability.service.ts
│   │   │   ├── availability.schema.ts
│   │   │   └── availability.service.test.ts
│   │   └── appointments/
│   │       ├── appointments.routes.ts
│   │       ├── appointments.controller.ts
│   │       ├── appointments.service.ts
│   │       ├── appointments.repository.ts
│   │       ├── appointments.schema.ts
│   │       ├── appointments.types.ts
│   │       └── appointments.service.test.ts
│   ├── shared/
│   │   ├── errors/
│   │   │   └── app-error.ts
│   │   ├── date/
│   │   │   └── time-slot.ts
│   │   └── contact/
│   │       └── phone-normalizer.ts
│   └── server.ts
├── tests/
│   └── integration/
├── .env.example
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── README.md
```

### 6.4 Estrutura Modular do `front-end/`

```text
front-end/
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   ├── providers.tsx
│   │   └── router.tsx
│   ├── config/
│   │   └── env.ts
│   ├── infra/
│   │   └── http/
│   │       └── api-client.ts
│   ├── modules/
│   │   ├── booking/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── pages/
│   │   │   │   └── BookingPage.tsx
│   │   │   ├── booking.api.ts
│   │   │   ├── booking.schema.ts
│   │   │   └── booking.types.ts
│   │   ├── customer-appointments/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── pages/
│   │   │   │   └── CancelAppointmentPage.tsx
│   │   │   ├── customer-appointments.api.ts
│   │   │   └── customer-appointments.schema.ts
│   │   ├── services-management/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── pages/
│   │   │   │   └── ServicesManagementPage.tsx
│   │   │   ├── services-management.api.ts
│   │   │   └── services-management.schema.ts
│   │   └── schedule-management/
│   │       ├── components/
│   │       ├── hooks/
│   │       ├── pages/
│   │       │   ├── ScheduleListPage.tsx
│   │       │   └── BusinessHoursPage.tsx
│   │       ├── schedule-management.api.ts
│   │       └── schedule-management.schema.ts
│   ├── shared/
│   │   ├── components/
│   │   │   ├── AppLayout.tsx
│   │   │   └── FeedbackBanner.tsx
│   │   └── formatters/
│   │       ├── currency-formatter.ts
│   │       └── datetime-formatter.ts
│   ├── index.css
│   └── main.tsx
├── .env.example
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

---

## 7. Modelagem de Dados e Algoritmo de Disponibilidade

### 7.1 Modelo Entidade-Relacionamento

```mermaid
erDiagram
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
```

### 7.2 Índices e Regras de Persistência
- `BUSINESS_HOURS.dayOfWeek`: único (`0` a `6`, onde `0` = Domingo e `6` = Sábado).
- `APPOINTMENT`:
  - `@@index([startAt, status])` para acelerar consulta de disponibilidade do dia e listagem de agendamentos futuros.
  - `@@index([customerPhone, startAt])` para acelerar busca e cancelamento por `telefone + data/hora`.
- `APPOINTMENT.status`: valores controlados `"SCHEDULED"` e `"CANCELLED"`.

### 7.3 Algoritmo de Disponibilidade e Detecção de Conflito
Para qualquer serviço com duração $D$ (`durationMinutes`) e candidato de início $S_c$:
1. Calcula-se o término candidato $E_c = S_c + D$.
2. **Regra de Expediente**: O dia da semana deve possuir `isOpen = true`, além de $S_c \ge \text{openTime}$ e $E_c \le \text{closeTime}$.
3. **Regra Temporal**: $S_c > \text{agora}$ (no fuso `BARBERSHOP_TIMEZONE`).
4. **Regra de Não Sobreposição (Intervalos Semiabertos $[S, E)$)**:
   Existe conflito com um agendamento ativo (`status = "SCHEDULED"`) com intervalo $[S_e, E_e)$ se, e somente se:
   $$S_c < E_e \quad \land \quad E_c > S_e$$
   - Como a comparação é estrita (`<` e `>`), agendamentos contíguos são válidos (ex.: `[09:00, 09:30)` seguido de `[09:30, 10:00)` **não** conflita).
   - Essa mesma validação é reexecutada dentro de `prisma.$transaction(...)` no momento do `POST /api/appointments` para impedir dupla reserva concorrente.

---

## 8. Contratos da API REST (Endpoints Públicos e de Gestão)

Todos os endpoints utilizam prefixo `/api` e retornam JSON padronizado. Erros seguem o formato:

```json
{
  "error": {
    "code": "APPOINTMENT_CONFLICT",
    "message": "O horário selecionado não está mais disponível."
  }
}
```

### 8.1 Endpoints Públicos Principais (Foco em Integração Externa)

| Recurso | Método & Rota | Entrada (Query / Params / Body) | Respostas Principais |
| :--- | :--- | :--- | :--- |
| **Listar Serviços** | `GET /api/services` | Query opcional: `?includeInactive=true` (padrão `false`) | `200 OK`: lista de serviços com `id`, `name`, `durationMinutes`, `priceInCents`, `description`, `isActive` |
| **Verificar Disponibilidade** | `GET /api/availability` | Query obrigatória: `?date=YYYY-MM-DD&serviceId=<uuid>` | `200 OK`: `{ date, serviceId, serviceDurationMinutes, isOpen, slots: [{ time, startAt, endAt }] }` / `404` / `422` |
| **Criar Agendamento** | `POST /api/appointments` | Body: `{ serviceId, startAt, customerName, customerPhone, customerEmail? }` | `201 Created`: objeto do agendamento com `id`, `status: "SCHEDULED"`, `startAt`, `endAt`, dados do cliente e serviço / `400` / `404` / `409` / `422` |
| **Listar Agendamentos Futuros** | `GET /api/appointments` | Query opcional: `?date=YYYY-MM-DD&customer=<termo>` | `200 OK`: lista ordenada por `startAt ASC` |
| **Cancelar por ID** | `PATCH /api/appointments/:id/cancel` | Param: `:id` (UUID do agendamento) | `200 OK`: agendamento atualizado com `status: "CANCELLED"` e `cancelledAt` / `404` / `409` |
| **Cancelar por Telefone + Data/Hora** | `POST /api/appointments/cancel` | Body: `{ customerPhone, startAt }` **ou** `{ customerPhone, date, time }` (`YYYY-MM-DD` e `HH:mm`) | `200 OK`: agendamento atualizado com `status: "CANCELLED"` e `cancelledAt` / `400` / `404` / `409` |

#### Exemplo de Payload — `POST /api/appointments`
```json
{
  "serviceId": "8f14e45f-ea7a-4b10-9c3d-1234567890ab",
  "startAt": "2026-12-21T14:00:00-03:00",
  "customerName": "João Silva",
  "customerPhone": "(11) 99999-8888",
  "customerEmail": "joao@email.com"
}
```

#### Exemplo de Payload — `POST /api/appointments/cancel`
```json
{
  "customerPhone": "11999998888",
  "date": "2026-12-21",
  "time": "14:00"
}
```

### 8.2 Endpoints de Gestão e Apoio

| Recurso | Método & Rota | Descrição | Respostas |
| :--- | :--- | :--- | :--- |
| **Cadastrar Serviço** | `POST /api/services` | Cria novo serviço (`name`, `durationMinutes`, `priceInCents`, `description?`) | `201 Created` / `400` |
| **Editar Serviço** | `PATCH /api/services/:id` | Atualiza parcialmente nome, duração, preço ou descrição | `200 OK` / `400` / `404` |
| **Desativar Serviço** | `PATCH /api/services/:id/deactivate` | Marca `isActive = false` | `200 OK` / `404` |
| **Reativar Serviço** | `PATCH /api/services/:id/activate` | Marca `isActive = true` | `200 OK` / `404` |
| **Consultar Expediente** | `GET /api/business-hours` | Lista configuração dos 7 dias da semana (`0..6`) | `200 OK` |
| **Atualizar Expediente** | `PUT /api/business-hours` | Atualiza os horários de funcionamento da semana | `200 OK` / `400` / `422` |
| **Healthcheck & Docs** | `GET /api/health` e `GET /docs` | Verificação de saúde da API e Swagger UI interativo | `200 OK` |

---

## 9. Plano de Implementação em Etapas Separadas + Prompts para Novas Sessões

A execução foi dividida em três trilhas independentes e progressivas: **Back-end (`B1` a `B5`)**, **Front-end (`F1` a `F5`)** e **Integração Final (`I1`)**.

> **Como usar os prompts abaixo:**
> Abra uma nova sessão de chat quando quiser avançar para a etapa seguinte, copie e cole o bloco do prompt correspondente e valide o relatório de entrega ao final antes de seguir.

---

### Trilha 1 — Back-end (`back-end/`)

#### Etapa B1 — Setup do Repositório Raiz, Fundação do Back-end, Prisma/SQLite e Seed Inicial
- **Objetivo**: Preparar a estrutura inicial do repositório, configurar o projeto Node.js + TypeScript + Fastify + Zod + Prisma + SQLite + Vitest em `back-end/`, criar o schema do banco, rodar migration e seed inicial (expediente Seg–Sáb `09:00–19:00` e serviços iniciais), configurar Swagger (`/docs`) e endpoint `GET /api/health`.
- **Entregáveis**:
  - `.gitignore` na raiz e `README.md` inicial.
  - `back-end/package.json`, `tsconfig.json`, `vitest.config.ts`, `.env.example`.
  - `back-end/prisma/schema.prisma`, migration inicial e `prisma/seed.ts`.
  - `back-end/src/config/env.ts`, `src/shared/errors/app-error.ts`, `src/infra/database/prisma-client.ts`, `src/infra/http/app.ts`, `src/infra/http/error-handler.ts`, `src/server.ts`.
- **Critérios de Validação**:
  - `npx prisma migrate dev` e `npx prisma db seed` executam sem erros.
  - `npm run typecheck`, `npm run build` e teste automatizado de `GET /api/health` passam.
  - `/docs` carrega a especificação OpenAPI.

**Prompt para nova sessão (Etapa B1):**
```text
@Dev Leia atentamente o PRD em @[.docs/prd.md] e implemente EXCLUSIVAMENTE a **Etapa B1 — Setup do Repositório Raiz, Fundação do Back-end, Prisma/SQLite e Seed Inicial**.

Escopo obrigatório desta etapa:
1. Criar na raiz do projeto o `.gitignore` adequado para Node/TypeScript/SQLite/Vite e um `README.md` inicial descrevendo a estrutura `back-end/` e `front-end/`.
2. Criar a pasta `back-end/` com Node.js (TypeScript estrito), Fastify, `fastify-type-provider-zod`, `@fastify/cors`, `@fastify/swagger`, `@fastify/swagger-ui`, Zod, Prisma ORM + SQLite e Vitest.
3. Configurar `src/config/env.ts` (validando `PORT`, `DATABASE_URL`, `BARBERSHOP_TIMEZONE` e `CORS_ORIGIN` com Zod e `.env.example`).
4. Modelar `prisma/schema.prisma` com `Service`, `BusinessHours` e `Appointment` exatamente conforme a Seção 7 do PRD, gerar a migration inicial e criar `prisma/seed.ts` populando o expediente padrão (Segunda a Sábado 09:00–19:00, Domingo fechado, `slotIntervalMinutes = 30`) e 3 a 4 serviços iniciais realistas de barbearia.
5. Implementar `src/shared/errors/app-error.ts`, `src/infra/database/prisma-client.ts`, `src/infra/http/error-handler.ts`, `src/infra/http/app.ts` (com Swagger em `/docs` e rota `GET /api/health`) e `src/server.ts`.
6. Criar teste automatizado com Vitest + `app.inject` validando `GET /api/health` e o tratamento padronizado de erros.

Restrições:
- Siga estritamente Clean Code, SOLID e a estrutura de pastas definida na Seção 6.3 do PRD.
- NÃO implemente ainda os módulos de `services`, `business-hours`, `availability` ou `appointments`, nem crie a pasta `front-end/`.
- NÃO execute `git commit` ou `git push`.
- Ao finalizar, execute migration, seed, `test`, `typecheck` e `build` e apresente o relatório de entrega em PT-BR com os comandos executados e resultados reais.
```

---

#### Etapa B2 — Módulos de Serviços (`services`) e Horário de Funcionamento (`business-hours`)
- **Objetivo**: Implementar o CRUD lógico de serviços (cadastrar, listar ativos/todos, editar, desativar e reativar) e a consulta/atualização do horário de funcionamento semanal.
- **Entregáveis**:
  - `back-end/src/modules/services/*` (`routes`, `controller`, `service`, `repository`, `schema`, `types`, `service.test.ts`).
  - `back-end/src/modules/business-hours/*` (`routes`, `controller`, `service`, `repository`, `schema`, `service.test.ts`).
  - Registro das rotas em `src/infra/http/app.ts`.
- **Critérios de Validação**:
  - Testes unitários e de integração HTTP validando cadastro, edição, filtro `includeInactive`, desativação/reativação e rejeição de `openTime >= closeTime` no expediente.

**Prompt para nova sessão (Etapa B2):**
```text
@Dev Leia o PRD em @[.docs/prd.md] e inspecione a estrutura já existente em `back-end/`. Implemente EXCLUSIVAMENTE a **Etapa B2 — Módulos de Serviços (`services`) e Horário de Funcionamento (`business-hours`)**.

Escopo obrigatório desta etapa:
1. Implementar o módulo `src/modules/services/` seguindo o padrão `routes`, `controller`, `service`, `repository`, `schema`, `types`:
   - `GET /api/services` (por padrão retorna apenas `isActive = true`; aceita `?includeInactive=true`).
   - `POST /api/services` (`name`, `durationMinutes`, `priceInCents`, `description?`).
   - `PATCH /api/services/:id` (atualização parcial validada com Zod).
   - `PATCH /api/services/:id/deactivate` e `PATCH /api/services/:id/activate`.
2. Implementar o módulo `src/modules/business-hours/` seguindo o mesmo padrão:
   - `GET /api/business-hours` (retorna os 7 dias da semana ordenados de `0` a `6`).
   - `PUT /api/business-hours` (atualiza os horários da semana garantindo que quando `isOpen = true`, `openTime` e `closeTime` sejam válidos no formato `HH:mm`, com `openTime < closeTime` e `slotIntervalMinutes` positivo).
3. Registrar ambos os módulos em `src/infra/http/app.ts` com schemas Zod compatíveis com Swagger `/docs`.
4. Escrever testes automatizados em `services.service.test.ts`, `business-hours.service.test.ts` e testes HTTP das rotas validando casos de sucesso, 400 e 404.

Restrições:
- Siga estritamente Clean Code, SOLID e as regras globais (sem arquivos genéricos `utils.ts`/`helpers.ts`, sem `try/catch` vazio, preservação de histórico).
- NÃO implemente ainda `availability`, `appointments` ou `front-end/`.
- NÃO execute `git commit` ou `git push`.
- Ao final, rode `test`, `typecheck` e `build` e entregue o relatório em PT-BR.
```

---

#### Etapa B3 — Motor e Endpoint de Disponibilidade (`availability`)
- **Objetivo**: Implementar a lógica pura de geração de slots e detecção de sobreposição em `shared/date/time-slot.ts` e o módulo `availability` expondo `GET /api/availability`.
- **Entregáveis**:
  - `back-end/src/shared/date/time-slot.ts` (conversão de data/hora respeitando `BARBERSHOP_TIMEZONE`, geração de candidatos e detecção de overlap `[S, E)`).
  - `back-end/src/modules/availability/*` (`routes`, `controller`, `service`, `schema`, `service.test.ts`).
  - Método de consulta de agendamentos `SCHEDULED` em um intervalo diário no repositório (ou consulta via Prisma preparada para o módulo `appointments`).
- **Critérios de Validação**:
  - Testes cobrindo: dia fechado (Domingo), serviço com duração maior que `slotIntervalMinutes` (ex.: 45 ou 60 min com grade de 30 min), serviço perto do horário de fechamento (`18:30` com duração 60 min quando fecha `19:00` deve ser bloqueado), bloqueio de horários passados no dia atual, intervalos contíguos permitidos e serviço inativo/inexistente.

**Prompt para nova sessão (Etapa B3):**
```text
@Dev Leia o PRD em @[.docs/prd.md] (especialmente RF03, RNF01, RNF02 e Seção 7.3) e inspecione `back-end/`. Implemente EXCLUSIVAMENTE a **Etapa B3 — Motor e Endpoint de Disponibilidade (`availability`)**.

Escopo obrigatório desta etapa:
1. Criar `src/shared/date/time-slot.ts` com funções coesas, puras e determinísticas para lidar com datas/horários no fuso configurado em `BARBERSHOP_TIMEZONE`, gerar os slots candidatos entre `openTime` e `closeTime` usando `slotIntervalMinutes` e validar sobreposição por intervalos semiabertos (`candidateStart < existingEnd && candidateEnd > existingStart`).
2. Implementar `src/modules/availability/` (`routes`, `controller`, `service`, `schema`, `service.test.ts`) expondo `GET /api/availability?date=YYYY-MM-DD&serviceId=<uuid>`:
   - Validar existência (`404`) e atividade (`422` se `isActive = false`) do serviço.
   - Consultar o expediente daquele dia da semana (`0..6`). Se `isOpen = false`, retornar `{ date, serviceId, serviceDurationMinutes, isOpen: false, slots: [] }`.
   - Excluir slots que ultrapassem `closeTime`, que conflitem com agendamentos `SCHEDULED` no dia ou que estejam no passado (`startAt <= now`).
3. Registrar a rota em `src/infra/http/app.ts` com schema OpenAPI completo.
4. Criar testes unitários e de integração exaustivos cobrindo todos os casos de borda (dia fechado, virada de horário próximo ao fechamento, intervalos contíguos sem conflito, serviço de 45/60 min bloqueando múltiplos slots, horários passados no dia de hoje e serviço inativo).

Restrições:
- Mantenha funções pequenas com early returns e sem duplicação de lógica.
- NÃO implemente ainda o módulo `appointments` completo (criação/cancelamento) nem o `front-end/`.
- NÃO execute `git commit` ou `git push`.
- Execute `test`, `typecheck` e `build` após a implementação e informe os resultados reais em PT-BR.
```

---

#### Etapa B4 — Módulo de Agendamentos (`appointments`): Criação, Listagem Futura e Cancelamentos
- **Objetivo**: Implementar o núcleo transacional de agendamentos, garantindo normalização de telefone, prevenção de sobreposição/fora de expediente, listagem de agendamentos futuros com filtros e cancelamento tanto por ID quanto por telefone + data/hora.
- **Entregáveis**:
  - `back-end/src/shared/contact/phone-normalizer.ts`.
  - `back-end/src/modules/appointments/*` (`routes`, `controller`, `service`, `repository`, `schema`, `types`, `service.test.ts`).
  - Registro das rotas em `src/infra/http/app.ts`.
- **Critérios de Validação**:
  - `POST /api/appointments` cria agendamento em transação (`$transaction`), rejeitando horário passado (`422`), serviço inativo (`422`), fora do expediente (`422`) e conflito de horário (`409`).
  - `GET /api/appointments` retorna apenas futuros (`startAt >= agora`), ordenados por `startAt ASC`, filtrando corretamente por `date` e/ou `customer` (nome, e-mail ou telefone com/sem máscara).
  - `PATCH /api/appointments/:id/cancel` e `POST /api/appointments/cancel` funcionam perfeitamente e liberam o horário na consulta de disponibilidade.

**Prompt para nova sessão (Etapa B4):**
```text
@Dev Leia o PRD em @[.docs/prd.md] (RF02, RF04, RF05, RNF02 e Seção 8) e inspecione `back-end/`. Implemente EXCLUSIVAMENTE a **Etapa B4 — Módulo de Agendamentos (`appointments`): Criação, Listagem Futura e Cancelamentos**.

Escopo obrigatório desta etapa:
1. Criar `src/shared/contact/phone-normalizer.ts` para normalizar telefones mantendo apenas dígitos e validar comprimento mínimo/máximo aceitável.
2. Implementar `src/modules/appointments/` (`routes`, `controller`, `service`, `repository`, `schema`, `types`) reutilizando `src/shared/date/time-slot.ts` e os repositórios existentes:
   - `POST /api/appointments`: recebe `{ serviceId, startAt, customerName, customerPhone, customerEmail? }`. Valida serviço ativo, horário no futuro, enquadramento no expediente e ausência de sobreposição dentro de `prisma.$transaction(...)`, calculando `endAt = startAt + durationMinutes` e salvando telefone normalizado.
   - `GET /api/appointments`: lista agendamentos futuros (`startAt >= now` e `status = "SCHEDULED"`) ordenados por `startAt ASC`, suportando filtros opcionais `?date=YYYY-MM-DD` e `?customer=<termo>` (busca em nome, e-mail ou dígitos do telefone).
   - `PATCH /api/appointments/:id/cancel`: cancela agendamento por ID (`404` se inexistente, `409` se já cancelado).
   - `POST /api/appointments/cancel`: cancela agendamento por `{ customerPhone, startAt }` ou `{ customerPhone, date, time }`, localizando agendamento ativo compatível (`404` se não encontrado).
3. Registrar as rotas em `src/infra/http/app.ts`.
4. Criar testes unitários e de integração HTTP cobrindo criação, conflito (409), fora de expediente (422), horário passado (422), listagem com filtros (`date`, `customer`, ambos), cancelamento por ID, cancelamento por telefone+data/hora e confirmação de que o slot cancelado volta a ficar disponível em `GET /api/availability`.

Restrições:
- NÃO altere a arquitetura definida no PRD nem implemente o `front-end/`.
- NÃO execute `git commit` ou `git push`.
- Ao final, execute `test`, `typecheck` e `build` e apresente o relatório completo em PT-BR.
```

---

#### Etapa B5 — Auditoria dos Endpoints Públicos, Documentação OpenAPI e Testes E2E da API
- **Objetivo**: Garantir que os 5 endpoints públicos estejam 100% aderentes ao `braindump.md` e prontos para integrações futuras, com documentação OpenAPI detalhada (`/docs`), `back-end/README.md` com exemplos de `curl` e suíte de integração ponta a ponta da API.
- **Entregáveis**:
  - `back-end/tests/integration/booking-flow.e2e.test.ts` (fluxo completo: consultar serviços -> consultar disponibilidade -> agendar -> validar redução da disponibilidade -> listar futuros -> cancelar por telefone+data/hora -> validar disponibilidade restaurada).
  - Revisão das descrições/tags/exemplos OpenAPI nos schemas de rotas.
  - `back-end/README.md`.
- **Critérios de Validação**:
  - Todos os testes unitários e de integração passam, Swagger `/docs` gera especificação OpenAPI válida e `typecheck` + `build` passam sem avisos.

**Prompt para nova sessão (Etapa B5):**
```text
@Dev Leia o PRD em @[.docs/prd.md] e inspecione todo o código atual em `back-end/`. Implemente EXCLUSIVAMENTE a **Etapa B5 — Auditoria dos Endpoints Públicos, Documentação OpenAPI e Testes E2E da API**.

Escopo obrigatório desta etapa:
1. Revisar todos os 5 endpoints públicos definidos na Seção 8.1 do PRD (`GET /api/services`, `GET /api/availability`, `POST /api/appointments`, `GET /api/appointments`, `PATCH /api/appointments/:id/cancel` e `POST /api/appointments/cancel`), garantindo contratos consistentes, status HTTP corretos, mensagens de erro amigáveis e documentação OpenAPI/Swagger completa (tags, sumários, descrições e schemas de resposta em `/docs`).
2. Criar um teste de integração ponta a ponta em `back-end/tests/integration/booking-flow.e2e.test.ts` exercitando o ciclo real via HTTP (`app.inject` + banco SQLite de teste isolado): listar serviços -> checar disponibilidade -> criar agendamento -> tentar agendar em conflito (409) -> listar agendamentos futuros com filtro -> cancelar por telefone+data/hora -> checar que o horário voltou a ficar livre.
3. Criar `back-end/README.md` documentando requisitos, variáveis de ambiente, comandos de setup/migration/seed/testes, URL do Swagger (`/docs`) e exemplos de `curl` para os 5 endpoints públicos.

Restrições:
- Faça ajustes pontuais apenas se encontrar inconsistência de contrato ou documentação; não faça refatorações amplas fora do escopo.
- NÃO crie ainda o `front-end/`.
- NÃO execute `git commit` ou `git push`.
- Execute todos os testes, `typecheck` e `build` do `back-end` e entregue o relatório final em PT-BR.
```

---

### Trilha 2 — Front-end (`front-end/`)

#### Etapa F1 — Setup do Front-end, Tema Visual, Roteamento e Infraestrutura HTTP
- **Objetivo**: Inicializar a aplicação React + Vite + TypeScript + Tailwind CSS + TanStack Query + React Router + Lucide + Vitest em `front-end/`, configurar cliente HTTP tipado, formatadores de moeda/data e layout responsivo com navegação clara entre **Área do Cliente** e **Painel da Barbearia**.
- **Entregáveis**:
  - `front-end/package.json`, `tsconfig.json`, `vite.config.ts`, `.env.example` (`VITE_API_BASE_URL=http://localhost:3333/api`).
  - `front-end/src/config/env.ts`, `src/infra/http/api-client.ts`.
  - `front-end/src/shared/formatters/currency-formatter.ts`, `src/shared/formatters/datetime-formatter.ts`.
  - `front-end/src/shared/components/AppLayout.tsx`, `FeedbackBanner.tsx`.
  - `front-end/src/app/providers.tsx`, `router.tsx`, `App.tsx` (rotas `/`, `/cancelar`, `/admin/agenda`, `/admin/servicos`, `/admin/expediente` com placeholders limpos para as próximas etapas).
- **Critérios de Validação**:
  - `npm run typecheck`, `npm run build` e testes dos formatadores e do layout/roteamento passam.

**Prompt para nova sessão (Etapa F1):**
```text
@Dev Leia o PRD em @[.docs/prd.md] (Seções 5, 6.4 e RNF05) e implemente EXCLUSIVAMENTE a **Etapa F1 — Setup do Front-end, Tema Visual, Roteamento e Infraestrutura HTTP**.

Escopo obrigatório desta etapa:
1. Inicializar a pasta `front-end/` com Vite + React + TypeScript (`strict: true`), Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, `date-fns`, Lucide Icons, Vitest e React Testing Library.
2. Configurar `.env.example` (`VITE_API_BASE_URL=http://localhost:3333/api`) e `src/config/env.ts`.
3. Criar `src/infra/http/api-client.ts` com wrapper fetch tipado, tratamento padronizado de respostas de erro do back-end (`error.code`, `error.message`) e erro amigável quando a API estiver offline.
4. Criar `src/shared/formatters/currency-formatter.ts` (centavos -> BRL) e `src/shared/formatters/datetime-formatter.ts` (formatação `pt-BR` para data, hora e data/hora).
5. Criar `src/shared/components/AppLayout.tsx` (identidade visual limpa e moderna para barbearia, menu responsivo desktop/mobile separando claramente "Agendar" (`/`), "Cancelar Agendamento" (`/cancelar`) e área de gestão "Agenda" (`/admin/agenda`), "Serviços" (`/admin/servicos`), "Expediente" (`/admin/expediente`)) e `FeedbackBanner.tsx`.
6. Configurar `src/app/providers.tsx`, `src/app/router.tsx` e `src/app/App.tsx` com páginas placeholder acessíveis para as rotas que serão implementadas nas etapas F2–F5.
7. Escrever testes unitários para os formatadores e teste de renderização/navegação básica do `AppLayout`.

Restrições:
- Siga estritamente Clean Code, SOLID, acessibilidade (semântica HTML, foco/teclado, contraste) e a estrutura da Seção 6.4 do PRD.
- NÃO implemente ainda as telas funcionais das etapas F2–F5 nem altere `back-end/`.
- NÃO execute `git commit` ou `git push`.
- Execute `test`, `typecheck` e `build` no `front-end` e apresente o relatório de entrega em PT-BR.
```

---

#### Etapa F2 — Jornada do Cliente: Vitrine de Serviços, Consulta de Horários e Novo Agendamento
- **Objetivo**: Construir a página principal `/` (`modules/booking`) permitindo ao cliente escolher um serviço ativo, selecionar a data, visualizar apenas horários disponíveis em tempo real (`GET /api/availability`), preencher nome, telefone (com máscara amigável) e e-mail opcional, confirmar o agendamento e visualizar o comprovante com o ID gerado.
- **Entregáveis**:
  - `front-end/src/modules/booking/*` (`booking.api.ts`, `booking.schema.ts`, `booking.types.ts`, hooks TanStack Query, componentes de seleção de serviço, seletor de data, grade de horários, formulário de dados do cliente, card de confirmação e `BookingPage.tsx`).
  - Testes unitários/componente com Vitest + React Testing Library simulando o fluxo de agendamento e tratamento de conflito `409`.
- **Critérios de Validação**:
  - Ao trocar serviço ou data, a grade de disponibilidade refaz a consulta automaticamente e limpa o horário selecionado anteriormente.
  - Dias fechados ou sem horários exibem mensagem clara ao usuário.
  - Após agendar com sucesso, o cache de disponibilidade é invalidado e o comprovante exibe o `id` do agendamento (com botão para copiar) e link para `/cancelar`.

**Prompt para nova sessão (Etapa F2):**
```text
@Dev Leia o PRD em @[.docs/prd.md] (RF02, RF03 e Seção 8.1) e inspecione `front-end/` e os contratos reais em `back-end/`. Implemente EXCLUSIVAMENTE a **Etapa F2 — Jornada do Cliente: Vitrine de Serviços, Consulta de Horários e Novo Agendamento**.

Escopo obrigatório desta etapa:
1. Implementar o módulo `front-end/src/modules/booking/` substituindo o placeholder da rota `/`:
   - Listar serviços ativos via `GET /api/services` exibindo nome, descrição opcional, duração em minutos e preço formatado em BRL.
   - Permitir selecionar a data (impedindo datas anteriores ao dia atual) e consultar `GET /api/availability?date=YYYY-MM-DD&serviceId=<id>` via TanStack Query.
   - Exibir grade clara de horários livres (tratando estado de carregamento, dia fechado `isOpen === false` e dia sem vagas).
   - Formulário validado com React Hook Form + Zod para `customerName` (obrigatório), `customerPhone` (obrigatório, com formatação amigável) e `customerEmail` (opcional).
   - Enviar para `POST /api/appointments`, invalidar queries de disponibilidade e agendamentos, tratar erro `409` (horário recém-ocupado) com feedback claro e exibir tela/card de confirmação com resumo completo e o `ID` do agendamento (incluindo ação de copiar ID).
2. Escrever testes de componente/fluxo com Vitest + React Testing Library mockando `booking.api.ts` / `api-client` para validar seleção de serviço, exibição de horários, submissão válida e tratamento de erro.

Restrições:
- Mantenha componentes coesos, acessíveis (botões com `aria-pressed` ou `radiogroup` adequado, labels explícitos) e responsivos para mobile.
- NÃO implemente ainda `/cancelar` ou páginas `/admin/*`.
- NÃO execute `git commit` ou `git push`.
- Execute `test`, `typecheck` e `build` no `front-end` e entregue o relatório em PT-BR.
```

---

#### Etapa F3 — Autoatendimento do Cliente: Cancelamento por Telefone + Data/Hora ou por ID
- **Objetivo**: Implementar a rota `/cancelar` (`modules/customer-appointments`) com dois modos intuitivos de cancelamento pelo cliente: por **Telefone + Data e Horário** ou por **ID do Agendamento**.
- **Entregáveis**:
  - `front-end/src/modules/customer-appointments/*` (`customer-appointments.api.ts`, `customer-appointments.schema.ts`, hooks, formulário com abas/seleção de modo, confirmação explícita antes do cancelamento e `CancelAppointmentPage.tsx`).
  - Testes de componente cobrindo os dois modos de cancelamento e erros (`404`, `409`).
- **Critérios de Validação**:
  - Ambos os modos chamam corretamente `POST /api/appointments/cancel` e `PATCH /api/appointments/:id/cancel`, invalidam caches de disponibilidade/agendamentos e exibem confirmação clara.

**Prompt para nova sessão (Etapa F3):**
```text
@Dev Leia o PRD em @[.docs/prd.md] (RF05 e Seção 8.1) e inspecione `front-end/` e os contratos de cancelamento em `back-end/`. Implemente EXCLUSIVAMENTE a **Etapa F3 — Autoatendimento do Cliente: Cancelamento por Telefone + Data/Hora ou por ID**.

Escopo obrigatório desta etapa:
1. Implementar o módulo `front-end/src/modules/customer-appointments/` na rota `/cancelar`:
   - Oferecer alternância clara e acessível entre dois modos de cancelamento:
     a) **Por Telefone + Data/Hora** (`customerPhone`, `date`, `time`) -> chama `POST /api/appointments/cancel`.
     b) **Por ID do Agendamento** (`appointmentId`) -> chama `PATCH /api/appointments/:id/cancel`.
   - Validar os formulários com React Hook Form + Zod.
   - Exigir confirmação explícita do usuário antes de disparar o cancelamento, exibindo feedback claro de sucesso (com os dados do agendamento cancelado) ou mensagens amigáveis para `404` (não encontrado) e `409` (já cancelado).
   - Invalidar caches de `availability` e `appointments` no TanStack Query após cancelar.
2. Escrever testes com Vitest + React Testing Library cobrindo ambos os modos de cancelamento e exibição de erro quando não encontrado.

Restrições:
- Preserve o padrão visual e de organização modular do `front-end/`.
- NÃO implemente ainda as telas `/admin/*`.
- NÃO execute `git commit` ou `git push`.
- Execute `test`, `typecheck` e `build` no `front-end` e entregue o relatório em PT-BR.
```

---

#### Etapa F4 — Painel da Barbearia: Gestão de Serviços e Configuração de Expediente
- **Objetivo**: Implementar as telas administrativas de catálogo de serviços (`/admin/servicos`) e configuração do horário de funcionamento semanal (`/admin/expediente`).
- **Entregáveis**:
  - `front-end/src/modules/services-management/*` (listagem incluindo inativos, formulário/modal de criação e edição de serviço, botão de desativar/reativar com feedback).
  - `front-end/src/modules/schedule-management/` (parte de expediente: `BusinessHoursPage.tsx`, formulário dos 7 dias da semana com toggle Aberto/Fechado, `openTime`, `closeTime`, `slotIntervalMinutes` e validação `openTime < closeTime`).
  - Testes para os fluxos de serviço e formulário de expediente.
- **Critérios de Validação**:
  - Criar, editar, desativar e reativar serviços atualiza imediatamente a lista e invalida cache de serviços.
  - Atualizar expediente persiste os 7 dias via `PUT /api/business-hours` e invalida disponibilidade.

**Prompt para nova sessão (Etapa F4):**
```text
@Dev Leia o PRD em @[.docs/prd.md] (RF01, RNF01 e Seção 8.2) e inspecione `front-end/` e as rotas correspondentes em `back-end/`. Implemente EXCLUSIVAMENTE a **Etapa F4 — Painel da Barbearia: Gestão de Serviços e Configuração de Expediente**.

Escopo obrigatório desta etapa:
1. Implementar `front-end/src/modules/services-management/` na rota `/admin/servicos`:
   - Listar todos os serviços via `GET /api/services?includeInactive=true` distinguindo visualmente ativos e desativados (com filtro rápido).
   - Permitir cadastrar novo serviço (`POST /api/services`) e editar existente (`PATCH /api/services/:id`), convertendo o valor monetário de forma amigável na interface e enviando `priceInCents` inteiro ao back-end.
   - Permitir desativar (`PATCH /api/services/:id/deactivate`) e reativar (`PATCH /api/services/:id/activate`) serviços.
2. Implementar a página de expediente em `front-end/src/modules/schedule-management/` na rota `/admin/expediente`:
   - Carregar `GET /api/business-hours` para os 7 dias da semana (`0` = Domingo a `6` = Sábado).
   - Permitir marcar cada dia como aberto/fechado, editar `openTime`, `closeTime` e `slotIntervalMinutes`, validando `openTime < closeTime` quando aberto, e salvar via `PUT /api/business-hours`.
   - Invalidar caches de `services`, `business-hours` e `availability` após mutações.
3. Escrever testes automatizados com Vitest + React Testing Library cobrindo criação/edição/alternância de status de serviço e validação/salvamento de expediente.

Restrições:
- NÃO implemente ainda a página `/admin/agenda` (Etapa F5).
- NÃO execute `git commit` ou `git push`.
- Execute `test`, `typecheck` e `build` no `front-end` e entregue o relatório em PT-BR.
```

---

#### Etapa F5 — Painel da Barbearia: Agenda Futura, Filtros e Cancelamento Administrativo
- **Objetivo**: Implementar a rota `/admin/agenda` (`modules/schedule-management`) para listar agendamentos futuros, filtrar por data e por cliente (nome/telefone/e-mail) e permitir cancelamento rápido com atualização automática de estado.
- **Entregáveis**:
  - `front-end/src/modules/schedule-management/` (`ScheduleListPage.tsx`, barra de filtros com debounce/limpeza para data e cliente, cards/tabela responsiva com serviço, duração, data/hora, cliente, telefone/e-mail, ID e botão cancelar com confirmação).
  - Testes cobrindo listagem, filtros por data e cliente e cancelamento administrativo.
- **Critérios de Validação**:
  - Filtros enviam `?date=...` e `?customer=...` para `GET /api/appointments`.
  - Cancelamento chama `PATCH /api/appointments/:id/cancel` e atualiza lista e disponibilidade automaticamente.

**Prompt para nova sessão (Etapa F5):**
```text
@Dev Leia o PRD em @[.docs/prd.md] (RF04, RF05 e Seção 8.1) e inspecione `front-end/` e `back-end/`. Implemente EXCLUSIVAMENTE a **Etapa F5 — Painel da Barbearia: Agenda Futura, Filtros e Cancelamento Administrativo**.

Escopo obrigatório desta etapa:
1. Completar `front-end/src/modules/schedule-management/` substituindo o placeholder de `/admin/agenda`:
   - Consumir `GET /api/appointments` exibindo os agendamentos futuros ordenados cronologicamente.
   - Implementar filtros combináveis por **data** (`date` no formato `YYYY-MM-DD`) e **cliente** (`customer`: busca por nome, telefone ou e-mail) com botão para limpar filtros.
   - Exibir de forma responsiva (cards no mobile / tabela limpa no desktop): data e horário de início/término, nome do serviço, nome do cliente, telefone, e-mail (quando houver) e ID.
   - Permitir cancelar qualquer agendamento diretamente pela agenda via `PATCH /api/appointments/:id/cancel`, com confirmação antes de executar e invalidação automática das queries de `appointments` e `availability`.
   - Tratar adequadamente estados de carregamento, erro e lista vazia (diferenciando "sem agendamentos futuros" de "nenhum resultado para o filtro").
2. Escrever testes com Vitest + React Testing Library cobrindo listagem, aplicação de filtros e fluxo de cancelamento na agenda.

Restrições:
- Mantenha consistência visual com as páginas já implementadas em F1–F4.
- NÃO execute `git commit` ou `git push`.
- Execute `test`, `typecheck` e `build` no `front-end` e entregue o relatório em PT-BR.
```

---

### Trilha 3 — Integração Ponta a Ponta

#### Etapa I1 — Validação Local Ponta a Ponta e Documentação Final do Monorepo
- **Objetivo**: Validar a execução simultânea de `back-end` e `front-end` em ambiente local, garantir CORS e variáveis `.env` alinhadas, verificar todos os fluxos de negócio ponta a ponta e consolidar a documentação final do repositório no `README.md` raiz e `front-end/README.md`.
- **Entregáveis**:
  - `README.md` raiz completo (pré-requisitos, instalação, configuração `.env`, migrations/seed, execução local das duas pastas, portas padrão e guia rápido dos 5 endpoints públicos com Swagger).
  - `front-end/README.md`.
  - Correções pontuais caso alguma divergência entre `front-end` e `back-end` seja encontrada na validação real.
- **Critérios de Validação**:
  - `back-end`: `test`, `typecheck` e `build` passando 100%.
  - `front-end`: `test`, `typecheck` e `build` passando 100%.
  - Fluxo completo testado contra a API rodando localmente (serviços, disponibilidade, agendamento, conflito, listagem futura com filtro, cancelamento por telefone+data/hora e cancelamento por ID, expediente).

**Prompt para nova sessão (Etapa I1):**
```text
@Dev / @QA Leiam o PRD em @[.docs/prd.md] e inspecionem as pastas `back-end/` e `front-end/`. Executem EXCLUSIVAMENTE a **Etapa I1 — Validação Local Ponta a Ponta e Documentação Final do Monorepo**.

Escopo obrigatório desta etapa:
1. Verificar compatibilidade ponta a ponta entre `front-end` e `back-end`: URLs, portas padrão, configuração de `CORS_ORIGIN`, `.env.example` de ambas as pastas e contratos JSON dos 5 endpoints públicos e das telas administrativas.
2. Subir o `back-end` localmente (com banco migrado e populado pelo seed) e validar os fluxos reais via requisições HTTP e/ou build de produção do `front-end`, corrigindo qualquer incompatibilidade pontual encontrada.
3. Atualizar o `README.md` na raiz do repositório e criar `front-end/README.md` com guia passo a passo para rodar o projeto localmente do zero, incluindo resumo dos 5 endpoints públicos e acesso ao Swagger (`/docs`).
4. Rodar as suítes completas de `test`, `typecheck` e `build` tanto em `back-end/` quanto em `front-end/`.

Restrições:
- NÃO crie novas funcionalidades fora do PRD.
- NÃO execute `git commit` ou `git push`.
- Apresente um relatório consolidado em PT-BR listando todas as verificações executadas, resultados reais e eventuais pendências ou recomendações futuras.
```

---

## 10. Matriz de Rastreabilidade (`braindump.md` -> `prd.md`)

| Item do `braindump.md` | Requisito no PRD | Endpoint(s) | Etapa(s) |
| :--- | :--- | :--- | :--- |
| Cadastrar, listar, editar e desativar serviços (nome, duração, preço, descrição opcional) | RF01 | `GET/POST /api/services`, `PATCH /api/services/:id`, `PATCH /api/services/:id/deactivate\|activate` | B2, F4 |
| Agendar serviço em data/hora (nome + telefone/e-mail) | RF02 | `POST /api/appointments` | B4, F2 |
| Consultar disponibilidade no dia (considerando duração e horários ocupados) | RF03 | `GET /api/availability` | B3, F2 |
| Listar agendamentos futuros (filtro por data ou cliente) | RF04 | `GET /api/appointments` | B4, F5 |
| Cancelar agendamento (por ID ou por telefone + data/hora) | RF05 | `PATCH /api/appointments/:id/cancel`, `POST /api/appointments/cancel` | B4, F3, F5 |
| Horário de funcionamento configurável (ex: seg–sáb 09:00–19:00) | RNF01 | `GET/PUT /api/business-hours` (+ seed inicial) | B1, B2, F4 |
| Não permitir sobreposição nem agendamento fora do expediente | RNF02 | Validação transacional em `POST /api/appointments` e filtro em `GET /api/availability` | B3, B4 |
| Endpoints públicos para integrar depois | Seção 1.2 e 8.1 | 5 endpoints públicos documentados em `/docs` (OpenAPI/Swagger) | B2–B5, I1 |
| Separar em `front-end/` e `back-end/` no mesmo repositório e rodar localmente | RNF03 e Seção 6.2 | Setup independente com Node.js v24 + npm + SQLite local | B1, F1, I1 |
| Sugestão de stack, etapas separadas e prompts para novas sessões | Seções 5 e 9 | Prompts `B1`–`B5`, `F1`–`F5`, `I1` | Este PRD |
