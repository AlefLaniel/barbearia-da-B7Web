# Sistema de Barbearia (`barbearia-da-B7Web`)

Sistema web para autoatendimento de agendamentos e gestão operacional de barbearia, projetado para execução 100% local e preparado para integrações externas via API REST documentada com OpenAPI/Swagger.

## Estrutura do Repositório

O repositório organiza as camadas da aplicação em duas pastas desacopladas na raiz:

```text
barbearia-da-B7Web/
├── .docs/          # Documentação de produto e arquitetura (braindump e PRD)
├── back-end/       # API REST (Node.js, TypeScript, Fastify, Zod, Prisma + SQLite)
├── front-end/      # Aplicação Web SPA (React, TypeScript, Vite, Tailwind CSS)
├── .gitignore      # Regras globais de exclusão de versionamento
└── README.md       # Visão geral do projeto
```

### `back-end/`
Responsável pelas regras de negócio, persistência local em SQLite via Prisma ORM, cálculo de disponibilidade de horários, validação de expediente, prevenção transacional de conflitos e documentação interativa em `/docs` (Swagger UI).

### `front-end/` *(previsto nas etapas F1–F5)*
Aplicação web responsiva dividida entre **Área do Cliente** (vitrine de serviços, agendamento e cancelamento) e **Painel da Barbearia** (gestão de agenda, serviços e expediente).

## Como Executar o Back-end Localmente

### Pré-requisitos
- **Node.js** v20+ (recomendado v24)
- **npm** v10+

### Passo a Passo (`back-end/`)

1. Acesse a pasta do back-end e instale as dependências:
   ```bash
   cd back-end
   npm install
   ```

2. Crie o arquivo `.env` a partir do exemplo:
   ```bash
   cp .env.example .env
   ```
   *(No Windows PowerShell: `Copy-Item .env.example .env`)*

3. Execute as migrations do banco SQLite e popule os dados iniciais (seed):
   ```bash
   npx prisma migrate dev
   npx prisma db seed
   ```

4. Inicie o servidor em modo de desenvolvimento:
   ```bash
   npm run dev
   ```

- **Healthcheck**: `http://localhost:3333/api/health`
- **Swagger UI (OpenAPI)**: `http://localhost:3333/docs`

### Comandos de Qualidade (`back-end/`)
- `npm test`: executa a suíte de testes automatizados (Vitest).
- `npm run typecheck`: valida a tipagem estática com TypeScript (`tsc --noEmit`).
- `npm run build`: compila o código TypeScript para produção em `dist/`.
