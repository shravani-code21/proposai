# PropOS AI

Multi-project real estate operating system — Next.js + TypeScript + Prisma.

## Quick start

```bash
npm install
npm run db:push
npx tsx scripts/seed-demo-callers.ts
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Active accounts (temporary password: `password123` — change on first login)

| Email | Role | Name |
| --- | --- | --- |
| superadmin@propos.ai | Super Admin | Admin |
| director@propos.ai | Director | Director |
| head@propos.ai | Project Head | Project Head |
| manager@propos.ai | Sales Manager | Sales Manager |
| tanisha@propos.ai | Telecaller | Tanisha Kulkarni |
| shreya@propos.ai | Telecaller | Shreya Deshmukh |
| rohit@propos.ai | Telecaller | Rohit Verma |
| siddhesh@propos.ai | Telecaller | Siddhesh Sawant |
| shalini@propos.ai | Telecaller | Shalini Rao |

## Scripts

- `npm run dev` — development
- `npm run build` — production build
- `npm run db:push` — push Prisma schema
