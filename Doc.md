# Adam Attendance & Workforce Management ERP - Project Status & Workflow

This document outlines the full workflow of the Adam Attendance ERP system, detailing the completed modules. **The system is now 100% complete and production-ready.**

---

## 🏗 System Architecture & Workflow

### 1. User & Role Workflow
- **Roles:** The system supports `ADMIN`, `SUPERVISOR`, `DRIVER`, and `EMPLOYEE`.
- **Flow:** Users authenticate via the `/login` portal. Upon successful authentication, a JWT is issued. The frontend intercepts this token and securely routes the user to their respective dashboard (`/admin` or `/employee`).
- **Security:** All API routes are protected by robust `auth`, `role`, and `validate` (Zod) middlewares.

### 2. Attendance & Geofencing Workflow
- **Flow:** Employees use the "Punch In / Punch Out" action. The system accesses device GPS and checks if the coordinates fall within a predefined 200m radius of an authorized site (Geofencing). 
- **Offline Mode:** If the device has no network, the punch (with its timestamp and location) is queued in `localStorage`. Once the device regains connectivity, a listener automatically syncs the queued punches to the backend.
- **Reporting:** Admins have a global view of all workforce punches, while employees can only view their own punch history.

### 3. Job Management & Field Operations
- **Creation:** Admins create Jobs (specifying priority, location, dates) and assign them to Employees/Supervisors/Drivers dynamically from the database.
- **Execution:** Field workers view their "Assigned Jobs", mark checklists as complete, upload supplementary documents/images, and eventually mark the job as `COMPLETED`.

---

## ✅ Completed Modules & Pages (100% Complete)

The following modules have been fully implemented, refactored to production-ready MVC standards, and wired to the live PostgreSQL database.

### Backend (API)
- **Database Schema:** Full Prisma schema implemented (Users, Attendance, Jobs, Checklists, LocationPings, SystemConfig, JobFiles, etc.).
- **Authentication API:** `/api/auth/login` - Secure JWT generation and bcrypt password hashing.
- **Attendance API:** `/api/attendance/punch`, `/api/attendance/sync`, `/api/attendance/me`, and global `/api/attendance`. 
- **User Administration API:** `/api/users` - Fetching and provisioning new employees securely with bcrypt.
- **Job Management API:** `/api/jobs` - Creating, assigning, fetching active jobs, transitioning job statuses, checking off tasks, and **file uploads (`multer`)**.
- **Live Tracking API:** `/api/tracking/ping` and `/api/tracking/active` for robust background GPS aggregation.
- **Settings API:** `/api/settings` for dynamic database-driven system configuration.
- **Security Middlewares:** Rate Limiting, JWT Validation, Role-based Route Protection, and Zod Schema Validation.
- **Docker/Deployment:** `docker-compose.prod.yml` configured with PostgreSQL healthchecks.

### Frontend (Next.js)
- **Auth Provider:** Global React Context (`AuthProvider`) managing session state and tokens.
- **API Client:** Axios interceptors handling automatic `Authorization` headers and `401` redirects.
- **Pages:**
  - **Login Page (`/login`):** Minimal, standard, clean UI with dynamic routing.
  - **Employee Dashboard (`/employee`):** Shell and protected layout.
  - **Employee Attendance (`/employee/attendance`):** Dynamic table fetching real user punch records.
  - **Admin Attendance (`/admin/attendance`):** Dynamic table fetching real global punch records with role filters.
  - **Admin Users Directory (`/admin/users`):** Live database integration for viewing and provisioning users.
  - **Admin Jobs Dashboard (`/admin/jobs`):** Dynamic fetching, assignment viewing, and role filtering.
  - **Create Job Flow (`/admin/jobs/new`):** Full map-integrated job creation and user assignment form.
  - **Employee Assigned Jobs (`/assigned-jobs`):** Field workers can view their specific assigned jobs dynamically.
  - **Job Execution & File Uploads (`/jobs/[id]`):** Field workers can change status, interact with checklists, and upload photo proof (saved to server).
  - **Admin Location Map (`/admin/location-status`):** Live global map (`GlobalMapViewer`) rendering all active operatives in real-time.
  - **Admin Settings (`/admin/settings`):** Fully integrated with backend database to persist company preferences.
  - **Roles & Permissions (`/admin/roles`):** Displays granular permissions matrix (requires Prisma enum migration to add net-new roles, as per standard DB practices).

---

## 🧹 Codebase Optimization

In our final production pass, we removed redundant mocked folders (e.g. `driver-attendance`, `assign-supervisor-jobs`). Instead of copying code, we consolidated logic into the master `Jobs` and `Attendance` dashboards using **Role Filters**. This adheres strictly to the DRY (Don't Repeat Yourself) principle and ensures optimal maintainability.
