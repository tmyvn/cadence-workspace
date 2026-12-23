# Cadence — Personal Workspace

A minimal, local-first personal workspace built strictly around **Projects → Tasks** with:

- **Today + Integrated Inbox + 24-Hour Schedule:** Land directly on Today, capture & flick tasks from Inbox below, view Today’s Google Calendar events on a scrollable 24h timeline, drag-and-drop tasks onto time slots (automatically moving time-blocked items into a collapsible **Scheduled** toggle), and jump straight into Focus Mode.
- **Projects Workspace (`[ Board ] [ Timeline ] [ Calendar ]`):**
  - **This Week** summary right before the Kanban Board showing tasks due this week or spanning this week.
  - **Kanban Board:** Three columns (`To Do`, `In Progress`, `Done`), drag-and-drop, inline creation, priority/due-date sorting, and global or per-project filtering.
  - **Timeline:** Lightweight horizontal timeline with Weekly/Monthly zoom, project span bars, task duration bars vs. single-date milestones, and overdue highlighting.
  - **Calendar:** Month, Week, and Day views with genuine server-side Google Calendar OAuth 2.0 & API v3 integration (plus an honest disconnected state and opt-in Demonstration Mode when OAuth credentials are not yet configured).
  - **Detailed Project Pages:** Save **Key Resources**, track **Key Deliverables** (with celebratory milestone feedback), edit dates, or safely delete a project.
- **Focus Mode (Pomodoro):** Distraction-free timestamp-accurate timer surviving tab switches and reloads, quick task creation synced to the unified database, explicit task completion, and non-gamified session history.
- **Weekly Review:** Reflection-first writing surface with week navigation, optional prompt chips, and an understated collapsible **Week snapshot** below.

---

## 1. Local Development Setup

### Prerequisites
- **Node.js 20+** (`node -v`)
- **npm 10+** (`npm -v`)

### Install & Run
```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> **Note:** All local workspace features (Today, Inbox, Projects, Resources, Deliverables, Kanban, Timeline, Focus Mode, Weekly Review) work immediately without Google credentials. Google Calendar shows **Not connected** until you configure `.env.local` below.

---

## 2. Google Cloud Console Setup (Google Calendar OAuth 2.0)

Google OAuth tokens are handled strictly server-side via Next.js API routes and stored in **AES-256-GCM encrypted `HttpOnly` cookies**. Client secrets and refresh tokens are never sent to browser JavaScript.

### Minimum Scopes Used
1. **Viewing calendars & events (initial connect):**
   - `https://www.googleapis.com/auth/calendar.readonly`
   - `https://www.googleapis.com/auth/userinfo.email`
2. **Scheduling / updating tasks into Google Calendar (incremental opt-in):**
   - `https://www.googleapis.com/auth/calendar.events` (requested only when you explicitly click **Enable event creation scope**)

### Step-by-Step Google Cloud Configuration
1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create (or select) a project.
2. Navigate to **APIs & Services → Library**, search for **Google Calendar API**, and click **Enable**.
3. Navigate to **Google Auth Platform → Branding / Audience** (or **OAuth consent screen**):
   - Choose **External** (or **Internal** if using a Google Workspace organisation).
   - Fill in App name (e.g. `Cadence`), User support email, and Developer contact email.
   - Under **Test users** (while in Testing status), add your personal Gmail/Google email address.
4. Navigate to **Google Auth Platform → Clients** (or **APIs & Services → Credentials**):
   - Click **Create Credentials → OAuth client ID**.
   - Application type: **Web application**.
   - **Authorised JavaScript origins:**
     - `http://localhost:3000`
     - `https://your-project.vercel.app` *(add once deployed to Vercel)*
   - **Authorised redirect URIs:**
     - `http://localhost:3000/api/google-calendar/callback`
     - `https://your-project.vercel.app/api/google-calendar/callback` *(add once deployed to Vercel)*
5. Copy the generated **Client ID** and **Client Secret** into `.env.local`:
   ```env
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-client-secret
   SESSION_SECRET=<output of: openssl rand -hex 32>
   ```
6. Restart `npm run dev`.
7. Open **Projects → Calendar** (or **Settings**) and click **Connect Google Calendar**.

### Verifying Live Google Calendar Operations
Once your credentials are configured locally or on Vercel, test:
1. Connecting with read-only scope and toggling selected calendars.
2. Refreshing events in Month, Week, Day, and Today’s 24h Schedule.
3. Enabling the `calendar.events` write scope and clicking **Add to Google Calendar** on a scheduled task.
4. Editing the linked task’s time and clicking **Update Google Calendar event** (verifying the existing event updates without duplicating).
5. Deleting or archiving a linked task and confirming the external event prompt (**Keep** vs. **Also delete from Google Calendar**).
6. Disconnecting your Google account.

---

## 3. Deploying to Vercel

1. Push this repository to a GitHub repository (ensure `.env.local` is **not** committed — it is excluded by `.gitignore`).
2. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
3. Framework Preset will auto-detect as **Next.js**.
4. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_APP_URL` = `https://your-project.vercel.app`
   - `GOOGLE_CLIENT_ID` = *(your Google OAuth Client ID)*
   - `GOOGLE_CLIENT_SECRET` = *(your Google OAuth Client Secret)*
   - `SESSION_SECRET` = *(a fresh 64-char hex string from `openssl rand -hex 32`)*
5. Click **Deploy**.
6. Return to **Google Cloud Console → OAuth Client** and add your production Vercel URL:
   - Origin: `https://your-project.vercel.app`
   - Redirect URI: `https://your-project.vercel.app/api/google-calendar/callback`

---

## 4. Architecture Overview

| Layer | Location | Notes |
| --- | --- | --- |
| Local-first persistence | `src/store/workspaceStore.ts` | Modular `localStorage` keys separating Projects/Tasks, Focus history, Active timer timestamps, Google Calendar UI cache, Settings, and Weekly Review notes. |
| Status migration | `src/store/workspaceStore.ts` | Automatically migrates legacy `Next` → `To Do` and `Completed` → `Done`. |
| Server-side OAuth session | `src/lib/google-calendar-session.ts` | AES-256-GCM encrypted `HttpOnly` cookie (`cadence_gcal_session`) + timing-safe CSRF state cookie. Works statelessly on Vercel. |
| Google Calendar API v3 client | `src/lib/google-calendar-api.ts` | Automatic access-token refresh, timezone-safe event normalization, duplicate-free `PATCH` updates via `googleEventId`. |
| API Routes | `src/app/api/google-calendar/*` | `status`, `auth`, `callback`, `disconnect`, `calendars`, and `events` (`GET`, `POST`, `PATCH`, `DELETE`). |
