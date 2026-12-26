# PropOS launch checklist

## Done in the app (this release)

- UI system (lists, azure accent, empty states, project switcher stacking)
- Error / not-found / loading pages
- Security headers + same-origin checks on mutating APIs
- Session length (12h) + API 401 for unauthenticated JSON
- Notification preferences persisted per user (+ browser push subscribe)
- Routing & SLA rules persisted per workspace
- Workspace name / support email / GSTIN save
- Password reset tokens + Resend email when `RESEND_API_KEY` is set
- Buyer construction updates from DB (not hardcoded sample)
- `/api/health` liveness check
- In-process rate limits on login + password reset
- `robots.txt` disallows indexing
- **Integrations (no payments)**
  - Meta Lead Ads webhook (`/api/webhooks/meta`)
  - 99acres / MagicBricks feed pull (`/api/integrations/portals/pull`)
  - Exotel click-to-call + CDR (`/api/telephony/click-to-call`, `/api/webhooks/exotel`)
  - WhatsApp template/text send (`/api/whatsapp/send`)
  - Local/S3 asset vault + CP collateral (`/api/assets`)
  - Calendar ICS + Google links (`/api/calendar/ics`)
  - Web push subscribe (`/api/push/subscribe`)
  - AI lead score + call analysis (heuristic; OpenAI optional)
  - Admin catalog at `/admin/integrations`

## You must configure before production

1. **Secrets**
   - Generate `AUTH_SECRET`: `openssl rand -base64 32`
   - Set `AUTH_URL` / `NEXTAUTH_URL` to your public HTTPS origin
   - Never ship the default `propos-ai-dev-secret-change-in-prod`

2. **Database**
   - Replace SQLite (`file:./dev.db`) with Postgres (or managed SQL) for multi-instance / durability
   - Run migrations / `prisma db push` against prod
   - Schedule backups

3. **Password reset email**
   - Set `RESEND_API_KEY` + `EMAIL_FROM`
   - Keep `PASSWORD_RESET_SHOW_LINK` unset in production

4. **Hosting**
   - HTTPS only (required for Meta/Exotel webhooks)
   - Single Node process rate limits are in-memory — use Redis/edge limits if you scale out
   - Point load balancer health checks at `GET /api/health`

5. **Integration credentials** (see `.env.example` + `/admin/integrations`)
   - Meta · portals · Exotel · WhatsApp · VAPID · optional S3 · optional OpenAI
   - Set `LEAD_INGEST_DEFAULT_TENANT_ID` / `LEAD_INGEST_DEFAULT_PROJECT_ID` for Meta ingest

6. **Ops**
   - Rotate demo passwords from seed
   - Restrict who can be `SUPER_ADMIN`
   - Confirm RBAC with a telecaller + manager smoke test

## Quick verify

```bash
npm run db:push
npm run build
npm run start
curl -s http://localhost:3000/api/health
```

Sign in → Admin → Integrations → pull a sample portal feed → Call sheet “Call now” → Forgot password (email or dev link) → Upload a CP-visible asset.
