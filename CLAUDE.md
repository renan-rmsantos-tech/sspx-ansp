---
title: ANSP Scholarship System
description: Guidance for AI agents working on the Arca Nossa Senhora da Providência scholarship application system (Next.js 16, Postgres, Drizzle).
---

# CLAUDE.md

This file is the single source of truth for AI agent guidance in this repository. `AGENTS.md` is a symbolic link to this file.

## Project Overview

Scholarship application system ("Solicitação de Bolsa para Família Necessitada") for **Arca Nossa Senhora da Providência (ANSP)** — the nonprofit association (mantenedora) behind Colégio São José / ACIPEC / FSSPX in Itatiba-SP.

Next.js 16 App Router application: a public multi-step form, an admin review panel, a public donor sign-up page, and PDF generation for decisions and contracts. Deployed to the shared DigitalOcean droplet behind Traefik — see `docs/plano-deploy-droplet.md`. Production URL: https://ansp.apps.rmsantos.tech

## Architecture

- **Data**: Postgres via Drizzle ORM (`postgres.js` driver). Schema in `lib/db/schema.ts`, migrations in `drizzle/`. Drizzle field names deliberately match the DB column names (`snake_case`) because server actions return rows straight to components and PDF renderers.
- **Auth**: iron-session cookie, admin accounts in `admin_users` (scrypt hashes, `lib/auth/password.ts`). `proxy.ts` guards `/admin`; every admin server action calls `requireAuth()` independently. There is no row-level security — authorization lives entirely in the application. Roles are `admin` and `secretaria` (`lib/auth/authorization.ts`); the Secretariat sees contact data, family documents and document requests (`applications:documents`), never income or decisions, and may only download files registered in `documents` for that application. Dev bypass: `AUTH_BYPASS=true` with `admin@admin.com` / `admin123` (ignored in production).
- **Applicant accounts**: scholarship applicants sign up at `/solicitar-bolsa/cadastro`, confirm their e-mail by link, and log in before filling the form. Their session is a separate iron-session cookie (`ansp-solicitante`, `lib/auth/applicant-session.ts`) that never grants `/admin`; `getApplicant()` rechecks the account and `session_version` on every call. Account e-mail links are single-use tokens stored as SHA-256 hashes (`lib/applicant/tokens.ts`). The form autosaves a draft per account and school year (`application_drafts`); draft uploads live under `drafts/{account}/` and move to `applications/` on submission. Applications sent before accounts existed are linked to an account with the same e-mail when ownership is proven (confirmation, password reset or login), one per school year (`lib/applicant/link-legacy-applications.ts`).
- **Donor self-service** (`/benfeitor/minha-doacao`, behind `DONOR_SELF_SERVICE=true`): donors have no account; they request a single-use e-mail link (`donor_access_tokens`, SHA-256 hashes, 30 min) and get a one-hour `ansp-benfeitor` cookie scoped to `/benfeitor`. They change value and due day of a monthly pledge, which take effect from the next month and never touch a ledger row already reminded, receipted or conferred (`lib/donor-self-service/terms.ts`), and contact data for every pledge with that e-mail. Each change goes to `donor_pledge_changes` and is e-mailed to the donor and to `ARCA_CONTACT_EMAIL` (default: the `RESEND_FROM` address). Reminders are dated by the ledger row, not by the pledge's current day.
- **Storage**: documents are written to `STORAGE_DIR` through the driver in `lib/storage/`. Upload and download go through `/api/uploads` and `/api/documents`, authorized by HMAC tickets (`lib/storage/tickets.ts`) signed with `SESSION_SECRET`. Upload and download tickets use separate derived keys. Max upload: 10 MB.
- **Bootstrap**: `scripts/bootstrap.ts` runs on every start; it is idempotent and never overwrites existing rows or passwords.
- **PDFs**: `@react-pdf/renderer` in `lib/pdf/` — application, decision, contract, and donor receipts share `document-header.tsx`.
- **Templates**: decision and contract text use token replacement (`lib/templates/token-replacer.ts`, `contract-tokens.ts`).

Any page that reads the database must be dynamic — `app/form/page.tsx` sets `force-dynamic`; admin pages get it implicitly from `cookies()`. Do not wrap `cookies()` in a `try/catch` that swallows errors: that hides Next's dynamic-rendering signal and the page will fail at build time.

Form submission runs inside a database transaction. Upload paths are server-generated (`pending/{uuid}/...`); files move to `applications/` or `donors/` on successful submission.

## Routes

| Area | Path | Key files |
|------|------|-----------|
| Landing | `/` | `app/page.tsx` |
| Scholarship form | `/solicitar-bolsa` (`/form` redirects) | `app/solicitar-bolsa/(apresentacao)/page.tsx`, `app/form/_actions/form-actions.ts`, 6 step components; requires an applicant session |
| Applicant account | `/solicitar-bolsa/{entrar,cadastro,confirmar,esqueci-senha,nova-senha,minha-solicitacao}` | `app/solicitar-bolsa/_actions/applicant-actions.ts`, `app/solicitar-bolsa/_components/` |
| Donor self-service | `/benfeitor/minha-doacao`, `/benfeitor/minha-doacao/acesso` | `app/benfeitor/_actions/donor-self-service-actions.ts`, `lib/donor-self-service/` |
| Donor sign-up | `/benfeitor` | `app/benfeitor/page.tsx`, `app/benfeitor/_actions/donor-actions.ts` |
| Admin login | `/login` | `app/login/page.tsx`, `app/login/_actions/auth-actions.ts` |
| Admin panel | `/admin/*` | `app/admin/_actions/admin-actions.ts`, layout with sidebar/topbar |
| Upload API | `PUT /api/uploads` | Ticket scope `upload` |
| Download API | `GET /api/documents` | Ticket scope `download` |
| Health | `GET /api/health` | Used by deploy hook; validates app + Postgres |

Admin sections: solicitações, benfeitores, ano letivo, cabeçalho (PDF header), textos (decision templates), contrato (contract template).

## Repository Structure

```
app/                 # Next.js routes (form, admin, benfeitor, login, api)
lib/                 # db, auth, storage, pdf, validations, templates
drafts/              # @protohq/cli drafts (drafts/<slug>/index.proto.tsx)
proto/               # proto review store (review/) and next/* shims for the gallery (next/)
drizzle/             # SQL migrations
scripts/             # bootstrap, backup, post-receive deploy hook, cleanup
docs/
├── design/          # Design artifacts: prototyping.md + rendered evidence per prototype
│   ├── opendesign/      # Open Design reference package (assets, previews; reference only)
│   └── <slug>/          # Rendered HTML evidence of a prototype (e.g. admin-redesign/)
├── examples/        # Original paper form, contract template, sample PDFs
└── plano-deploy-droplet.md
proxy.ts             # Next.js 16 proxy guard for /admin/* (no middleware.ts)
proto.config.ts      # Prototype gallery config; vite.config.ts and proto.canvas.tsx serve only the gallery
```

## Schema (key tables)

`admin_users`, `school_years` (only one `ativo=true`), `applications` (status: pendente/aprovada/rejeitada), `students`, `other_children`, `vehicles`, `collaboration`, `benefactors`, `documents`, `decision_templates`, `contract_templates`, `document_header`, `donor_pledges`.

## UX/UI and Design

Leia `PRODUCT.md`, `DESIGN.md` e `COPY.md` antes de trabalho de UX/UI ou copy. O catálogo e os protótipos ficam em `docs/design/opendesign/`; são referência visual, não código de produção. A fonte executável dos tokens é `app/globals.css` e os componentes em `app/` e `components/` prevalecem em qualquer divergência.

Protótipos usam `@protohq/cli` (skills `proto` e `proto-apply-comments`): `<view>.proto.tsx` ao lado da view real, com fixtures em `<view>.fixtures.ts`, e explorações em `drafts/<slug>/index.proto.tsx`. `npm run proto dev` abre a galeria em `http://127.0.0.1:4400/p/<projeto>/`; `npm run proto check` precisa passar antes da revisão. A galeria compila com `vite.config.ts` (o `next build` não o usa) e troca `next/link`, `next/image` e `next/navigation` pelas versões de `proto/next/`. Views recebem dados e callbacks por props e pedem server actions com `useServerAction("nome")` (`components/server-actions.tsx`), nunca importando `_actions/`: `app/admin/layout.tsx` e as páginas públicas entregam as actions reais com `ServerActionsProvider`, e os protótipos entregam `fixtureActions()`. Protótipos nunca alcançam server actions, banco ou sessão, e o guard de `proto.config.ts` falha quando alcançam. Detalhes em `docs/design/prototyping.md`.

## Development

```bash
cp .env.example .env
npm run db:start          # Postgres on port 5433
npm run db:migrate && npm run db:bootstrap
npm run dev
```

`npm run dev` migra, inicializa e insere sete benfeitores fictícios locais (sem enviar e-mails); se o banco estiver indisponível, o Next inicia com aviso. `npm run db:seed` preserva dados existentes; `npm run db:seed -- --reset` recria somente esses sete registros e recibos, com datas relativas ao dia da execução. O seed nunca roda em produção. Datas existentes não são atualizadas; se o vencimento de 10 dias cair em 29–31, o exemplo usa lembrete de 5 dias.

Para ver localmente os e-mails de conta e do autoatendimento do benfeitor, defina `MAILPIT_URL=http://127.0.0.1:8025` e `DEV_APP_ORIGIN=http://localhost:<porta>`: fora de produção eles vão para a API do Mailpit, com links para o app local. Lembretes, instruções mensais e boas-vindas continuam só pelo Resend.

Key env vars: `DATABASE_URL`, `SESSION_SECRET` (≥32 chars), `STORAGE_DIR`, `ADMIN_EMAIL`/`ADMIN_PASSWORD`, `APP_HOST` (production routing only).

Production start: `npm start` = migrate → bootstrap → `next start`.

## Testing

`npm test` (Vitest) is the deploy gate — it runs inside the Docker build, so a failing suite means the image is never produced and the previous container keeps serving. The build that follows type-checks; lint is not part of the gate, so run `npm run lint` on what you touched (`npm run typecheck` is the fast type check).

Server actions are tested against `__tests__/helpers/fake-db.ts`, a stand-in for the Drizzle client. Configure a table's reads with `queryFor("<schemaExportName>").findFirst/findMany` and assert writes via the `inserted`/`updated`/`deleted` arrays.

## Deploy

- **Dockerfile**: `npm ci` → `npm test` → `npm run build` → `CMD npm start`
- **Production compose**: `compose.traefik.yaml` (Traefik labels, volume for uploads, `internal` + `proxy` networks)
- **Push-to-deploy**: `git push production main` → `scripts/post-receive.sh` → build with health check at `/api/health`, automatic rollback on failure
- **Backup**: `scripts/backup.sh` — weekly cron on droplet (Postgres dump + uploads, GPG-encrypted)

## Domain Context

- **ACIPEC**: Associação Civil Para a Educação Católica (CNPJ 42.736.079/0001-63)
- The scholarship form collects: parent info, student/grade/tuition data, sworn family income declaration, monthly expenses, vehicle ownership, volunteer availability, and legal terms
- The data is sensitive (family income declarations, ID documents) — treat backups, document URLs, and log output accordingly
- Language: all UI is Brazilian Portuguese (pt-BR)
