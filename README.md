# CareAgent

**The care admin agent for families.** CareAgent helps an adult child (Lucia) look after an aging parent (Dad) from a distance. It watches his Apple Watch data, keeps track of his medications and doctors, and prepares the follow-up work: booking a visit through Zocdoc, refilling a prescription at Walgreens, getting a brief ready for the doctor. **The UI leads and the agent works behind it.** Nothing is booked, ordered, shared or sent until Lucia taps the button that says so.

> Class prototype for AI Product Prototyping (Fall 2026). **All data is synthetic** and every outside service is mocked locally. The real network calls are to the OpenAI API (the agent) and, if you add a key, the Anthropic API (reading pill bottle photos). CareAgent does not give medical advice.

Design source of truth: the "CareAgent Home" design canvas, Page 2, and [`CAREAGENT_UI_BRIEF.md`](CAREAGENT_UI_BRIEF.md). Build plan and checklist: [`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md).

**Contents:** [Run the demo](#run-the-demo) · [Env flags](#env-flags) · [Demo panel](#demo-panel) · [How it works](#how-it-works) · [Tests](#tests)

---

## Run the demo

Requires Node 24 (the SQLite driver doesn't build on Node 26 yet).

```bash
npm install
cp .env.example .env        # add OPENAI_API_KEY; ANTHROPIC_API_KEY is optional
npm run dev                 # http://localhost:3000
```

Open http://localhost:3000 at phone width (390 px; Chrome DevTools' device toolbar works). A fresh install starts at **onboarding** (8 steps). Finish it, or open the [demo panel](#demo-panel) and jump to **Home after onboarding**.

What to try:

1. **Book Dr. Lee (Flow 1).** Tap **Book** on "Book a follow-up with Dr. Lee?", or **Ask about this** on the Resting HR tile for the chart path (14 days, then **Show me the month**, then **Find a time with Dr. Lee**). Pick a time and tap **Book Thu 10 AM**.
2. **Visit brief (Flow 2).** Demo panel, **Brief ready card**. Review, add a question, **Mark ready**, then **Share the brief** (Text to Dad, Save PDF, Print). **Fire post-visit notification** opens the visit notes.
3. **Refill Lisinopril (Flow 3).** Tap **Check refill**, choose pickup or delivery, **Approve refill**. About 15 seconds later the fake pharmacy marks it ready.
4. **Fall alert.** Demo panel, **Fire fall alert**. Tap **He's okay, I talked to him**, then **Send note** to Dr. Patel.
5. **Ask the agent.** Any chip, any "Ask about this" box, or **Message CareAgent**. Ask it to book or refill and it puts an approval button in the sheet; nothing happens until you tap it.

Everything you do is saved in the browser, so a refresh keeps it.

| Command | What it does |
|---|---|
| `npm run dev` | Start the app |
| `npm test` | Unit tests (no network) |
| `npm run test:e2e` | End-to-end tests, one per flow (starts its own server on port 3100; first run `npx playwright install chromium`) |
| `npm run read-label -- photo.jpg` | Read a pill bottle photo with the label reader and print the JSON |
| `npm run db:seed` | Reset the agent's database and the fake services |

## Env flags

| Variable | Default | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | none | Required: the agent. Without it, questions show "CareAgent couldn't answer" with the reason. Server-side only. |
| `OPENAI_MODEL` | `gpt-4.1-mini` | Any OpenAI chat model with tool calling. |
| `CAREAGENT_MOCKS` | `true` | Mock Zocdoc, Walgreens, Apple Watch and health records. `false` uses the real integrations, which aren't connected yet and fail with a clear error. |
| `ANTHROPIC_API_KEY` | none | When set, the label reader sends photos to Claude (`claude-opus-5-5`, vision) and returns structured JSON. Otherwise it returns the mock reading. |
| `DATABASE_URL` | `careagent.db` | SQLite file for the agent's memory, alerts and readings. |
| `FAKES_STATE_DIR` | `data/fakes/state` | Where the older fake services record bookings and messages. |
| `DEMO_PERSIST` | unset | `1` keeps the agent's database across restarts. |

## Demo panel

Long-press the CareAgent logo on the home (about a second), or add `?demo` to any URL. It can:

- **Reset to fresh install** (back to onboarding, and clears the agent's database and mock state)
- **Jump to any state**: onboarding steps, each step of the three flows, the fall alert, all caught up
- **Fire fall alert** (through `WearableService.simulateFall()`)
- **Fire post-visit notification** (the one scheduled 15 minutes after the Dr. Lee visit)
- **Make watch data stale** or fresh again

## How it works

```
UI (src/components/care, src/app/*)            never knows mock vs real
  store (src/store)                            zustand + localStorage; the home renders only from it
  client services (src/services/client.ts)     same interfaces, over POST /api/care/services
    services (src/services)                    interface + mock + real, picked by CAREAGENT_MOCKS
  agent (POST /api/care/ask, src/agent)        read tools run; write tools return pending actions
```

**Services** (`src/services`). `ZocdocService`, `WalgreensService`, `WearableService`, `HealthRecordsService`, `LabelReaderService` and a local `NotificationService` (in-app banners, scheduled in the store). Each has a mock, and `getServices()` picks it unless `CAREAGENT_MOCKS=false`. The Walgreens mock is shaped like the real Rx API: `submitRefill` returns a `landingUrl` and a callback status (`done`, `cancel`, `back`, `error`); refills left, copay and the order timeline are demo data because the real API doesn't return them. Only Walgreens is supported.

**Store** (`src/store`). One persisted store for onboarding, meds, appointments, Needs you cards, the status line, the activity log, vitals and alerts. Every flow changes it through `src/store/actions.ts`. Long tasks (the Zocdoc search, the Walgreens lookup) run outside the sheet, so closing the sheet doesn't stop them; the result shows up as a Needs you card.

**Agent** (`src/agent`). One OpenAI tool loop. The app calls it through `/api/care/ask` with the sheet's context (task, provider or drug, current step). On that surface it gets:

| Kind | Tools |
|---|---|
| Read, run on their own | `get_vitals`, `search_availability`, `lookup_rx`, `search_pharmacies`, `read_label`, `get_care_profile`, `get_alerts`, `get_medications`, `get_appointments`, `get_providers` |
| Write, return a pending action | `book_appointment`, `submit_refill`, `share_brief`, `draft_note` |

A write tool never executes. It streams a `{type: "action"}` event, the sheet shows it as an approval button with a one-line note ("Tapping Book is your approval. Nothing is booked until you do."), and only a tap runs it, through the same store action the screen's own button uses. Every approved action lands in the activity log as "you approved".

**Stack:** Next.js 15, TypeScript, Tailwind CSS 4 (DM Sans, tokens in `src/app/globals.css`), Radix Dialog, zustand, jsPDF, OpenAI tool calling, Anthropic SDK (label reader), SQLite + Drizzle, Vitest, Playwright.

```
src/app/              pages (home, onboarding, booked, refill-sent, brief, visit-notes) and API routes
src/components/care/  home, agent sheet, sheets, pages, onboarding, camera, fall takeover, demo panel
src/store/            the store, flow actions, demo states, selectors
src/services/         service interfaces, mocks, real implementations, browser client
src/agent/            the loop, tools (service-tools.ts for the new ones), system prompt, safety
tests/                unit tests (mock services, pending actions, agent loop, approvals)
e2e/                  Playwright, one test per flow
```

## Tests

- `npm test`: 60 unit tests. Each mock service, the `CAREAGENT_MOCKS` switch, write tools returning pending actions instead of executing, read tools running, the agent loop and its safety checks, and the older approval gate.
- `npm run test:e2e`: onboarding, Flow 1 (card path, chart path, and closing the sheet mid-search), Flow 2 (brief, PDF, text, print, post-visit notification, notes), Flow 3, and the fall alert. Each checks there are no console errors, and the flows check that a refresh keeps the new state.

## Disclaimer

A class prototype. Synthetic data only, no real bookings, orders or messages, and no medical advice. In an emergency, call 911.
