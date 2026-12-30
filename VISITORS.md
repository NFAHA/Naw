# عدّاد زوار اللعبة — كيف نعرف عدد الزوار؟

Le asked (2026-12-30): how many people visited the game, tell him when
someone visits, and how do we know? He then clarified: the count must
NOT be shown inside the game to players — only he wants to know,
privately, connected to him. So counting is silent; nothing is
displayed in the game (no pill, no number anywhere in the UI).

## How it works

The game is static GitHub Pages (no server), so counting uses **Abacus**
(`abacus.jasoncameron.dev`), a free public counter API with CORS.
Code: `src/game/visitors.ts`. On game load:

- `visitors` counter: **+1 once per browser per day** (localStorage day
  flag), so refreshing does not inflate it. **Not shown in the game** —
  players never see it; Muse reads it and tells Le privately.
- `loads` counter: **+1 on every game open** (total opens).

If the service is down, counting silently does not happen and the game
works normally.

## Read the current count (for Muse, any session)

```bash
curl -s https://abacus.jasoncameron.dev/get/apex-drop-riyadh-le-8f42kq/visitors
curl -s https://abacus.jasoncameron.dev/get/apex-drop-riyadh-le-8f42kq/loads
# or: bash scripts/check-visitors.sh
```

`/get/` only reads — it does not increment. (`/hit/` increments; the game
itself calls it, do not call it when just checking.)

## Telling Le when someone visits

There is no push notification: the counter is a number we read, not an
event feed. To report new visits, compare the `visitors` value with the
last reported value (e.g. in the daily report) and tell Le the increase.
The count starts from 0 on 2026-12-30 (visits before the counter existed
were not recorded).

## Limits, honestly

- One person on phone + computer counts twice; same browser next day
  counts again (it is "visitor-days", not unique people forever).
- Free public service: anyone who knows the namespace could increment it;
  the namespace has a random suffix to make that unlikely.
- Abacus keys expire after ~5.5 months without a hit; normal play keeps
  refreshing them.
