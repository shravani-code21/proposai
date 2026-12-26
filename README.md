# PropOS AI

Multi-project real estate operating system — Next.js + TypeScript + Prisma.

## Quick start

```bash
npm install
npm run db:setup
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Seed accounts (password: `password123`)

| Email | Role |
| --- | --- |
| superadmin@propos.ai | Super Admin (full access) |
| director@propos.ai | Director |
| head@propos.ai | Project Head |
| manager@propos.ai | Sales Manager |
| caller@propos.ai | Telecaller |
| field@propos.ai | Field Sales |
| cp@propos.ai | Channel Partner |
| postsales@propos.ai | Post-Sales |
| accounts@propos.ai | Accounts |
| buyer@propos.ai | Buyer |

## Core flow

1. Sign in → land on role home
2. Open **Projects** → choose **Work on this** (scopes leads, inventory, search)
3. Telecallers update leads manually on the lead detail page
4. Admins use `/admin` for users, imports, finance, audit

## Scripts

- `npm run dev` — development
- `npm run build` — production build
- `npm run db:setup` — schema + seed
