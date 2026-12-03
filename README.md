# DocBack

**Every important document, always within reach.**

DocBack is a student-focused document management platform designed to help school and college students organize, preview, track, and safeguard their essential academic, career, identity, and financial records in one structured workspace.

> **Project Status:** Phase 1 (Frontend UI) completed.  
> **Security & Simulation Notice:** Authentication, file uploads, downloads, and backup/recovery operations in Phase 1 are **frontend simulations only** using local mock data and browser `localStorage`. No backend server, real authentication, or cloud file storage is connected yet.

---

## Project Overview

Students routinely juggle semester marksheets, admit cards, identity passes, internship resumes, certificates, and tuition receipts across scattered downloads folders, email threads, and messaging apps. DocBack provides a clean, commercial-grade SaaS workspace inspired by structured cloud file managers—tailored specifically to academic categories, renewal reminders, and portable snapshot workflows.

### Problem Statement

- **Fragmented storage:** Critical academic and career PDFs/images are spread across devices and drives, making urgent retrieval stressful during exams, scholarships, or placements.
- **Missed deadlines:** Renewal dates for campus IDs, scholarship renewals, and exam registrations are often forgotten without linked reminders.
- **Lack of student-centric structure:** Generic cloud drives lack academic categories, issue/expiry metadata, and split-screen inspection optimized for student records.

---

## Features Currently Implemented (Phase 1 — Frontend)

- **Public Landing Page (`/`)**: Product overview, capabilities, privacy & security architecture, 3-step workflow, and light/dark theme toggle.
- **Authentication UI (`/login`, `/register`, `/forgot-password`)**: Zod-validated forms via React Hook Form, password visibility toggles, confirmation feedback, and a visual Google Sign-In placeholder.
- **Dashboard (`/dashboard`)**: Welcome summary, document/folder/reminder counts, storage usage card, recent documents, upcoming reminders, and quick actions (upload, create folder, backup shortcut).
- **Document Library (`/documents`)**: Search, Grid/List view toggle, category filters (`Academic`, `Identity`, `Certificates`, `Career`, `Financial`, `Others`), folder filters, sorting (name, date, size), breadcrumbs, three-dot action menu (Preview, Rename, Mock Download, Move, Delete), and empty/loading/error states.
- **Folder Management (`/folders`)**: Folder cards with live document counts, create/rename modals, delete confirmation, and drill-down navigation.
- **Categories View (`/categories`)**: Category summary cards with document counts and storage totals.
- **Upload Interface (`/upload`)**: Drag-and-drop and file picker supporting `PDF`, `JPG`, `JPEG`, and `PNG` up to a configurable `20 MB` limit, file type/size validation, metadata entry (category, folder, issue/expiry dates), and simulated upload progress.
- **Split-Screen Document Preview (`/documents/:id`)**: Side-by-side viewer and metadata panel on desktop (tabbed on mobile), zoom controls, multi-page mock PDF navigation, full-screen toggle, metadata editing, and prev/next navigation.
- **Reminders (`/reminders`)**: `All`, `Upcoming`, `Overdue`, and `Completed` tabs, status badges, completion toggles, optional document linking, and reminder creation dialog.
- **Backup & Recovery (`/backup`)**: Storage overview, simulated snapshot creation, backup history cards, and simulated download/restore confirmation dialogs.
- **Profile & Settings (`/profile`, `/settings`)**: Student profile editing, light/dark theme persistence (`localStorage`), notification preference switches, demo data reset, and logout confirmation.
- **Responsive Design**: Collapsible desktop sidebar, mobile navigation drawer, adaptive grids/tables, and zero horizontal overflow.

---

## Technology Stack

### Phase 1 (Implemented)
- **Framework & Language:** React 19, TypeScript, Vite
- **Styling & UI:** Tailwind CSS v4, Radix UI primitives (shadcn/ui architecture), Lucide React icons
- **Routing & State:** React Router, React Context + isolated local storage service
- **Forms & Validation:** React Hook Form, Zod, `@hookform/resolvers`
- **Tooling:** Oxlint, TypeScript compiler (`tsc -b`)

### Planned Stack (Future Phases — Not Yet Implemented)
- **Backend API:** Java Spring Boot
- **Database:** PostgreSQL
- **Authentication & Storage:** Supabase Auth & private Supabase Storage

---

## Screenshots

> Add captured screenshots to `docs/screenshots/` and update the links below when available.

| View | Preview |
| --- | --- |
| Public Landing Page | *Placeholder — `docs/screenshots/landing.png`* |
| Dark Dashboard | *Placeholder — `docs/screenshots/dashboard-dark.png`* |
| Document Library (Grid & List) | *Placeholder — `docs/screenshots/documents-library.png`* |
| Split-Screen Document Preview | *Placeholder — `docs/screenshots/document-preview.png`* |
| Light Theme & Mobile View | *Placeholder — `docs/screenshots/mobile-light.png`* |

---

## Local Installation

### Prerequisites
- **Node.js** 20+ (tested on Node v26.14.0)
- **npm** 10+

### Setup

```bash
# 1. Clone the repository
git clone https://github.com/viru015/DocBack.git
cd DocBack

# 2. Install dependencies
npm install
```

*(On Windows PowerShell where script execution policies block `npm.ps1`, use `npm.cmd` instead of `npm`.)*

---

## Development Commands

```bash
# Start local development server (Vite HMR)
npm run dev

# Run linter (oxlint)
npm run lint

# Type-check and create production build in dist/
npm run build

# Preview production build locally
npm run preview
```

---

## Roadmap

- [x] **Phase 1 — Frontend UI & Interactive Prototype:** Complete responsive React + TypeScript interface, dark/light themes, isolated mock-data layer, and client-side workflows.
- [ ] **Phase 2 — Backend Foundation:** Java Spring Boot REST API and PostgreSQL schema/migrations.
- [ ] **Phase 3 — Authentication & Private Storage:** Real user accounts via Supabase Auth and signed private document storage via Supabase Storage.
- [ ] **Phase 4 — Real Backup, Recovery & Notifications:** Server-side encrypted archive exports, restoration pipelines, and scheduled reminder emails.

---

## Security Note

- **Phase 1 does not implement real authentication, server-side encryption, or persistent cloud file storage.**
- Sample documents included in `src/mock/data.ts` are neutral placeholders with no real personal or sensitive data.
- Locally uploaded files during a session are handled strictly in browser memory (`URL.createObjectURL`) and are never transmitted to an external server.
- Never commit `.env` files, API keys, service role tokens, or personal documents to version control.
