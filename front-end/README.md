# Front-end — Barbearia B7Web

SPA em React 19, Vite, TypeScript, Tailwind CSS, React Router e TanStack Query. A interface funciona com a API local em `back-end/`.

## Requisitos

- Node.js 24.x e npm.
- API iniciada em `http://localhost:3333` (consulte [`back-end/README.md`](../back-end/README.md)).
- Não é necessário Docker.

## Rodar localmente do zero

1. Inicie o back-end em um terminal, seguindo [o guia da API](../back-end/README.md): instale dependências, configure `back-end/.env`, aplique migrations, rode o seed e execute `npm run dev`.
2. Em outro terminal, entre nesta pasta e instale as dependências:

   ```powershell
   cd front-end
   npm ci
   ```

3. Crie o arquivo local de configuração:

   ```powershell
   Copy-Item .env.example .env
   ```

   No macOS/Linux, use `cp .env.example .env`.
4. Confira a URL da API em `.env`:

   ```dotenv
   VITE_API_BASE_URL=http://localhost:3333/api
   ```

5. Inicie a interface e abra o endereço informado pelo Vite:

   ```powershell
   npm run dev
   ```

   Por padrão, acesse `http://localhost:5173`.

Use `localhost` nos dois servidores. O navegador envia essa origem e o back-end permite `http://localhost:5173` por padrão (`CORS_ORIGIN` em `back-end/.env.example`). Se mudar host ou porta, ajuste `CORS_ORIGIN` no back-end e `VITE_API_BASE_URL` aqui. A variável `VITE_API_BASE_URL` deve terminar em `/api` e não precisa de barra final.

## Fluxos e endpoints públicos consumidos

Todos os recursos ficam sob `http://localhost:3333/api`; os detalhes e a especificação interativa estão em [`/docs`](http://localhost:3333/docs) quando a API estiver rodando.

| Fluxo | Requisição | Contrato principal |
| --- | --- | --- |
| Serviços | `GET /services` | Lista de `{ id, name, durationMinutes, priceInCents, description, isActive }`; por padrão somente ativos. |
| Disponibilidade | `GET /availability?date=AAAA-MM-DD&serviceId=<uuid>` | `{ date, serviceId, serviceDurationMinutes, isOpen, slots: [{ time, startAt, endAt }] }`. |
| Criar agendamento | `POST /appointments` | Envia `{ serviceId, startAt, customerName, customerPhone, customerEmail? }`; retorna o agendamento criado (`201`) com ID, horários, status e resumo do serviço. |
| Agendamentos futuros | `GET /appointments?date=AAAA-MM-DD&customer=<termo>` | Lista agendamentos ativos em ordem cronológica; ambos os filtros são opcionais e combináveis. |
| Cancelar agendamento | `POST /appointments/cancel` ou `PATCH /appointments/:id/cancel` | Cancelamento por telefone com `{ customerPhone, date, time }` ou `{ customerPhone, startAt }`, ou pelo ID. Retorna o agendamento com `status: "CANCELLED"`. |

O preço trafega como inteiro em centavos. Horários de agendamento retornados pela API usam ISO-8601 UTC. Respostas de erro têm o formato `{ "error": { "code": "...", "message": "..." } }`.

## Telas administrativas

- `/admin/agenda`: consulta `GET /appointments` (filtros `date` e `customer`) e cancela com `PATCH /appointments/:id/cancel`.
- `/admin/servicos`: consulta `GET /services?includeInactive=true`, cria com `POST /services`, atualiza com `PATCH /services/:id` e ativa/desativa com `PATCH /services/:id/activate` ou `/deactivate`. O corpo de criação/edição usa `name`, `durationMinutes`, `priceInCents` e `description`.
- `/admin/expediente`: consulta `GET /business-hours` e atualiza via `PUT /business-hours` com `{ days: [...] }`; cada item contém dia da semana, status, horários e intervalo dos slots.

As telas administrativas não têm autenticação no MVP, conforme o PRD.

## Rotas da aplicação

| Rota | Área | Tela |
| --- | --- | --- |
| `/` | Cliente | Agendamento |
| `/cancelar` | Cliente | Cancelar agendamento |
| `/admin/agenda` | Gestão | Agenda |
| `/admin/servicos` | Gestão | Serviços |
| `/admin/expediente` | Gestão | Expediente |

## Comandos

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm test` | Testes com Vitest e React Testing Library |
| `npm run typecheck` | Verificação estática de tipos |
| `npm run build` | Typecheck e build de produção em `dist/` |
| `npm run preview` | Pré-visualiza o build de produção localmente |
