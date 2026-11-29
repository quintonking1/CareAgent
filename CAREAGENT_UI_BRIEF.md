# CareAgent UI Brief

> Added to the repo on 2026-11-28 from the brief shared in the build session. Since then the primary user
> was renamed from Maya to **Lucia**, and the build prompt adds onboarding, the fall alert, sharing the
> brief and a services layer. See `docs/BUILD_PLAN.md` for what is built.

Hand this to Claude when rebuilding the CareAgent app UI in the repo (https://github.com/quintonking1/CareAgent). The agent backend already exists. The current UI is barebones and mostly a chat window. This brief describes the app we designed instead.

Design reference: the "CareAgent Home" Claude Design canvas, **Page 2** (https://claude.ai/artifact/J3SqfwL6tQztu6H5D1Z3PZ). Page 2 is the source of truth. Page 1 holds older explorations.

## 1. Product direction

CareAgent helps an adult child (Lucia) look after an aging parent (Dad) using his Apple Watch data, his medications and his doctors.

The big shift: **the UI leads and the agent works behind it.** The old build was a chatbot. The new app is a calm home page. The agent watches the data, prepares actions and asks for approval through buttons. Chat stays available everywhere, but it is a side door.

Core principles:
- **The home page answers "Is Dad okay?" in one glance.** The answer is a plain-language headline plus a status line.
- **Buttons are the approval.** The agent never books or orders anything on its own. Tapping Book or Approve refill is the consent, and the screen says so under the button.
- **Show the agent's work.** While the agent is doing something, show its steps (done, in progress) so the user trusts it.
- **Let people ask in context.** Every card, chart and sheet has a way to ask about it ("Ask about this", suggestion chips, an ask box).
- **Calm by default.** One accent color, plain copy, no alarm styling unless something is urgent.
- **Phone first.** Design for a 390 px wide phone. A desktop version is out of scope for now.

## 2. Integrations (what's real and what to fake)

**Appointments: Zocdoc.** Fake it for the demo. The real Zocdoc API needs partner approval. It offers a provider directory, availability (a 30-day window, up to 150 days out) and booking with patient and insurance details, and it returns an appointment_id. Mock those shapes.

**Prescriptions: Walgreens Rx API.**
- What it can do: refill an **existing** Walgreens prescription by Rx number. It returns a `landingUrl`. Checkout finishes in a WebView, and the callback reports `back`, `cancel`, `done` or `error`.
- What it can't do: return price, refills left or order status, so fake those for the demo. It also can't create or transfer a **new** prescription. Doctors e-prescribe straight to the pharmacy, so the app has no "set up a new Rx" action.

**Wearable: Apple Watch** (resting heart rate, sleep, blood oxygen, steps). Show when it last synced, and show a "no data since Tuesday" warning when it goes stale.

## 3. Design system

Clean and white, in the spirit of Airbnb components. The chart tiles take some inspiration from Withings Health Mate.

| Token | Value |
|---|---|
| Font | DM Sans (400, 500, 600, 700) |
| Background | #FFFFFF, soft surface #F7F7F7 |
| Ink | #222222, secondary #6A6A6A, body #3F3F3F |
| Borders | #EBEBEB (cards), #DDDDDD (inputs, chips) |
| Accent / agent | Teal #0A7A74, tint #E8F4F2 |
| Alert | Coral #B1361A, tint #FDF0EC |
| Warning | Amber #8A5100, tint #FFF4DB |
| Success | #17602F on #EAF5EE |
| Card | radius 20, shadow 0 6px 20px rgba(0,0,0,0.08) |
| Buttons | black #222222, radius 12 to 14, min height 44 (primary 52). Small actions like Refill are pills |
| Spacing | 4/8/12/16/20/24/32/40/48/64 only. 40 between major home sections |
| Headings | h1 28px, section h2 20px, all weight 600 |

Vital tiles each have their own soft tint: coral for resting heart rate (when it's high), indigo for sleep, teal for blood oxygen, tan for steps. Each tile has a value, unit, sparkline, "Usual X" line, a chip (Normal, +12%) and an "Ask about this" link.

Copy rules (we ran the unslop-ui skill):
- Card titles of 5 words or fewer.
- No eyebrow labels, step numbers, decorative icons or fake badges.
- No "·"-joined status strings in body text.
- No arrows in labels.
- No em dashes.
- Plain sentences.

## 4. Home page (one component, content driven by state)

Section order is fixed. Content inside each section changes with state.

1. **Header:** CareAgent logo.
2. **Headline + status:** "Good evening, Lucia. Tonight Dad's mostly okay" with one supporting sentence.
   - A green status line appears after an agent action finishes ("Dr. Lee, Thu 10 AM, booked" or "Lisinopril ready for pickup Wed").
   - Watch sync text sits under it. A stale-sync warning has Call Dad and Text a reminder buttons.
3. **Needs you:** a count badge and approval cards (title, one line of context, primary button, "Not now"). Empty state: "You're all caught up." The demo home shows two items:
   - "Book a follow-up with Dr. Lee?" leads to Book (Flow 1).
   - "5 days of Lisinopril left" leads to Check refill (Flow 3).
4. **Health this week:** four vital tiles in a 2x2 grid and an "All charts" link.
5. **Medications:** pharmacy name, then a row per med with days left. A Refill pill appears when a med is due. The row changes to "Sent to Walgreens" or "Ready for pickup Wed" during Flow 3.
6. **Upcoming:** appointment rows with a date block. An optional chip links to the visit brief ("Brief Wed").
7. **What CareAgent did:** a collapsed activity log. It shows a one-line summary and expands to a list. Approved actions say "you approved".
8. **Quick call:** Dad, Dr. Lee, Walgreens.
9. **Message CareAgent:** a pinned composer at the bottom.

The only layout change allowed is an urgent takeover, such as a fall alert, which replaces the home with a full-screen alert.

## 5. The bottom sheet pattern

Flows 1 and 3 run in one shared **bottom sheet** that slides up over the dimmed home. Swipe it down or tap outside to dismiss. The sheet holds:
- A header: the CareAgent mark, a task title ("Booking Dr. Lee"), a source line ("Cardiology follow-up through Zocdoc") and a close X.
- The user's request as a chat bubble.
- An **agent progress block**: steps with a teal check when done and a spinner when in progress.
- A short agent message.
- The task content (time options, refill details).
- **Suggestion chips** for questions and tweaks ("Mornings only", "Deliver it instead").
- A footer with the **approval button** and an "Ask about this…" input.

After approval, the sheet hands off to a full-screen confirmation page. Done on that page returns to the home, which now shows the status line.

## 6. Flows

### Flow 1: Appointment (Zocdoc)
Entry points: Dad's resting heart rate runs high on his wearable, a follow-up is due, Lucia asks, or a med is out of refills.
1. **Home:** Needs you shows "Book a follow-up with Dr. Lee?" The Resting HR tile's "Ask about this" offers the explain-first path.
2. **Chart sheet:** a 14-day heart rate chart against his usual, plus the agent's explanation and a "not a doctor, call 911 if…" line. Chips: Show me the month, Book Dr. Lee.
3. **Month sheet:** the sheet expands to a 30-day chart with stats (30-day avg, highest, days over 70), an insight and chips. Find a time with Dr. Lee leads to step 4.
4. **Sheet, agent working:** searched Zocdoc, checked Blue Shield PPO coverage, matching your calendar.
5. **Sheet, pick a time:** three in-network times as radio rows. The agent does not recommend one. Questions as chips. **Book Thu 10 AM** is the approval.
6. **Booked page:** check mark, Dr. Marcus Lee card, a list (added to calendar, heart rate trend attached, brief coming Wednesday evening). Done, or Change time.
7. **Home:** the status line reads booked. Upcoming shows Dr. Lee with a "Brief Wed" chip. The activity log adds the booking.

### Flow 2: Pre-visit brief
1. **24h before:** Needs you shows "Dr. Lee brief is ready" with Review brief.
2. **Brief:** wearable trends, current meds, recent alerts, three suggested questions, an add-your-own-question field, and Mark ready.
3. **Ready:** Show at the visit (a full-screen view for the doctor) or Share.
4. **About 15 minutes after the visit:** a push notification, "How did Dr. Lee's visit go? Add notes and any new prescriptions."
5. **Notes:** a notes field, any new prescription, follow-up timing, and Save notes.

### Flow 3: Refill (Walgreens)
Entry points: 5 days of supply left, or a new Rx shows up at Walgreens.
1. **Home:** Needs you shows "5 days of Lisinopril left" with Check refill, or tap Refill in Medications.
2. **Sheet, agent working:** found it at Walgreens Folsom Blvd, 2 refills left, checking price and pickup time. Chips: Deliver it instead, Switch to a 90-day supply.
3. **Sheet, approve:** tiles for 2 refills left, $4.00 copay and 30-day supply. Choose Pickup (ready Wed) or Delivery (arrives Thu). **Approve refill** is the approval: "Tapping Approve sends it to Walgreens."
4. **Refill sent page:** check mark and a tracking stepper (sent, being filled, ready for pickup). Done.
5. **Home:** the status line reads "Lisinopril ready for pickup Wed", with a Ready at Walgreens card.

## 7. Build notes

- Build a few shared components: `Home` (takes a state), `NeedsYouCard` (kinds: approval, progress, refill, track), `AgentSheet` (takes a step), `ConfirmationPage`, `VitalTile`. In the canvas these are PHome, PCard, PSheet and PScreen.
- Drive the home from one state object: status line, Needs you cards, medication row states, upcoming visits, activity log, sync freshness. Keep the demo states switchable so we can jump to any step.
- Fake data for the demo: Dad's vitals (resting HR 72 vs usual 64, rising over 5 days), Dr. Marcus Lee (cardiology, Blue Shield PPO), Dr. Anita Patel (primary care), Lisinopril 10 mg (Rx ending 4471), Atorvastatin 20 mg, Metformin 500 mg, Walgreens Folsom Blvd.
- Connect the existing agent where it fits: the sheet's progress steps, chip answers, the "Ask about this" replies and the Message CareAgent composer.
- Accessibility: 44 px minimum tap targets, labeled inputs, `role="dialog"` on sheets, visible status text for screen readers.

## 8. Out of scope for now

Desktop layout, a care circle or family sharing, full chart history screens, chat history, and edge cases (slot taken, pharmacy needs sign-off, insurance errors).
