# Front-end — Barbearia B7Web

SPA em React 19 + Vite + TypeScript (strict) + Tailwind CSS + React Router + TanStack Query.

## Requisitos
- Node.js v24 + npm
- Back-end rodando em `http://localhost:3333` (ver `../back-end/README.md`)

## Setup
```bash
npm install
cp .env.example .env   # ajuste VITE_API_BASE_URL se necessário
npm run dev            # http://localhost:5173
```

## Scripts
| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm test` | Testes (Vitest + React Testing Library) |
| `npm run typecheck` | Verificação de tipos |
| `npm run build` | Typecheck + build de produção em `dist/` |

## Rotas
| Rota | Área | Página |
| :--- | :--- | :--- |
| `/` | Cliente | Agendar |
| `/cancelar` | Cliente | Cancelar Agendamento |
| `/admin/agenda` | Gestão | Agenda |
| `/admin/servicos` | Gestão | Serviços |
| `/admin/expediente` | Gestão | Expediente |
