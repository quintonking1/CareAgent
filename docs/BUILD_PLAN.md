# CareAgent build plan

Source of truth: the "CareAgent Home" design canvas, Page 2, and `CAREAGENT_UI_BRIEF.md`.
Primary user: Lucia. Care recipient: Dad. Phone first at 390 px.

## What's already here

- **Next.js 15 App Router**, TypeScript, Tailwind CSS 4 with the care tokens in `src/app/globals.css`, DM Sans, Radix Dialog for sheets.
- **Agent**: one OpenAI tool loop in `src/agent/careagent.ts`. The home calls it through `POST /api/care/ask` (NDJSON stream) in a read-only "ask" surface with screen context. Agent memory, alerts and readings live in SQLite (`src/db`).
- **UI** (before this build): `src/components/care/*` (home, `AgentSheet`, flows, confirmation pages) on a client-side demo object that reset on refresh. Now replaced by the store.

## Architecture

```
UI (src/components/care, src/app/*)          never knows mock vs real
  └─ store (src/store/care-store.ts)         zustand + localStorage persistence; the home renders only from here
  └─ client services (src/services/client.ts) same interfaces, implemented with fetch
        └─ API routes (src/app/api/care/*)
              └─ services (src/services/*)   interface + mock + real, picked by CAREAGENT_MOCKS
  └─ agent (POST /api/care/ask)               read tools run; write tools return pending actions
```

- **Services**: each has an interface, a mock and a real implementation. `getServices()` picks mocks when `CAREAGENT_MOCKS` is not `"false"` (default true). Real Zocdoc and Walgreens are stubs that throw until partner access exists. `LabelReaderService` is real (Claude vision) whenever `ANTHROPIC_API_KEY` is set.
- **Store**: one zustand store with `persist`, holding onboarding, meds, appointments, needsYou, statusLine, activityLog, vitals, alerts, plus running tasks and scheduled notifications. Every flow mutates the store, so going home always shows the new state, and a refresh keeps it.
- **Tasks keep running**: booking search and refill check run in `src/store/tasks.ts`, outside the sheet. If the sheet closes mid-task, the result lands as a Needs you card.
- **Agent wiring**: tools `get_vitals`, `search_availability`, `lookup_rx`, `search_pharmacies`, `read_label` run on their own. `book_appointment`, `submit_refill`, `share_brief` and `draft_note` return a **pending action** (streamed as `{type: "action"}`), which the sheet turns into an approval button. Only a tap runs it, through the same client service the buttons use, and it logs "you approved".

## Screens and components

| Screen | Route or surface | Main components |
|---|---|---|
| Home | `/` | `Home`, `NeedsYouCard`, `VitalTile`, composer |
| Agent sheet: booking, refill, chart, month, ask, note to Dr. Patel | sheet over home | `AgentSheet` |
| Booked | `/booked` | `ConfirmationPage` |
| Refill sent | `/refill-sent` | `ConfirmationPage` + stepper |
| Brief review, ready, show at visit | `/brief`, `/brief/ready`, `/brief/show` | `ShareSheet` (Text to Dad, Save PDF, Print) |
| Visit notes | `/visit-notes` | |
| Fall alert | global takeover | `FallTakeover` (`role="alertdialog"`) |
| Onboarding 1 to 8 | `/onboarding/[step]` | progress bar, camera, confirm form |
| Demo panel | global, long press on logo or `?demo` | `DemoPanel` |
| Notification banner | global | `NotificationService` |

## Services mocked

| Service | Mode | Mock data |
|---|---|---|
| ZocdocService | mock | Dr. Marcus Lee: Thu Dec 3 10:00 AM, Fri Dec 4 8:30 AM, Tue Dec 8 2:15 PM, all in network for Blue Shield PPO; `book` returns `appointment_id`; 1.2 to 1.8 s delay |
| WalgreensService | mock shaped like the Rx API | `lookupRx`, `submitRefill` (landingUrl + callback), order timeline, `searchStores` (Folsom Blvd, J Street, Howe Ave) |
| WearableService | mock | resting HR 64 to 72 over 5 days, sleep 7.1 h, SpO2 96%, steps 4,820, lastSync, stale toggle, `simulateFall()` |
| HealthRecordsService | mock | visit notes, labs, penicillin allergy |
| LabelReaderService | real with `ANTHROPIC_API_KEY`, else mock | Lisinopril 10 mg, Rx 4471, Walgreens Folsom Blvd, Dr. Anita Patel, 2 refills, last filled Oct 29, 30 days |
| NotificationService | local | in-app banner, scheduled times, demo "fire now" |

## Checklist

- [x] Read the repo and the brief; write this plan
- [x] Services layer: interfaces, mocks, real stubs, `CAREAGENT_MOCKS`, browser client, one allow-listed API route
- [x] Persisted store with every slice; home renders only from it
- [x] Demo panel: reset, jump to any state, fire fall, fire post-visit notification, stale toggle (long press on logo or `?demo`)
- [x] Home update: Lucia, time-of-day greeting, store-driven sections
- [x] AgentSheet: live steps from service calls, chips and ask box to the agent with the sheet's context, dismiss keeps the task running
- [x] Flow 1: card path and chart path (same sheet), Booked page, Change time (cancels in Zocdoc), home updates
- [x] Flow 2: brief, ready page with the 72 px teal icon, share sheet (Text to Dad, Save PDF with jsPDF, Print), notification 15 min after start, notes
- [x] Flow 3: lookupRx steps, approve, submitRefill with callback handling (popup WebView in real mode), Refill sent page, ready about 15 s later
- [x] Fall alert takeover (`role="alertdialog"`) and the "He's okay" path with the note to Dr. Patel
- [x] Onboarding: 8 steps, progress bar, Back on every step, camera with upload fallback, confirm before save, insurance card read
- [x] Agent tools and pending actions (`src/agent/service-tools.ts`)
- [x] Unit tests for each mock service; pending-action tests; one Playwright test per flow
- [x] README: run the demo, env flags, demo panel
- [x] Every flow passes end to end with mocks on and no console errors; a refresh keeps state; production build passes
- [ ] Real pill bottle photo through Claude: needs `ANTHROPIC_API_KEY`. Not run yet (no key on the build machine). Check with `npm run read-label -- photo.jpg`, then onboarding step 5.

## Notes

- Supply math uses a fixed demo "today" (Nov 23, 2026) so Lisinopril shows 5 days left as in the design.
- The older chat agent tools and fakes (`src/fakes/zocdoc.ts`, `request_approval`) are still in the backend for alerts and the daily review. The home doesn't use them.
- Unused packages from the old UI (`next-themes`, `react-markdown`, `recharts`, `react-day-picker`, `shadcn`) can be removed in a cleanup.
