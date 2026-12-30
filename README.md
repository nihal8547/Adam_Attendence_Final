# Adam Attendance

Monorepo structure matching the existing ERP architecture.

- `apps/api` — Node.js/Express + Prisma backend
- `apps/web` — Next.js frontend
- `packages/shared` — shared TypeScript types and RBAC
- PostgreSQL — database
- Docker Compose — local/production orchestration

The architecture covers the supplied 17-view Attendance report: login/RBAC, admin and employee dashboards, punch in/out, attendance history/reporting/export, jobs, job details, assignments, driver/supervisor workflows, HVAC and Fire Protection checklists, complaints/files, users, user attendance, driver attendance, location status and assigned jobs.

## Run
```bash
npm install
docker compose up -d postgres
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```
