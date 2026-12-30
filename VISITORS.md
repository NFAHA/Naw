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

## Visitor names (private to Le, added 2026-12-30)

Le asked to see WHO entered («خلها تطلع لك»). On game load, and when a
player sets their online name, the game publishes one **retained** MQTT
message per browser (re-published every 25s while the game is open,
because the public broker does **not** retain messages — verified
2026-12-30) to the secret-suffixed topic
`apex-drop-riyadh/le-visitors-8f42kq/<browser-id>` on the same public
broker as multiplayer (broker.emqx.io), payload
`{"name": "...", "at": "<ISO time>"}`. Name = the player's chosen online
name, or «زائر NNN» if they never set one. Nothing is shown in the game
and other players never see this topic.

Read the names any time:

```bash
python3 scripts/read-visitor-names.py 50
# listens 50s, prints JSON list newest first:
# [{"id": "...", "name": "...", "at": "..."}]
```

The `apex-drop-visitor-alert` hook polls every minute: it reads the
counters and listens ~50s for visitor names, then alerts Le with the
new name(s) plus total visitors/opens since counting started
(2026-12-30). A visit shorter than the listen gap could be counted
without its name being caught.

Limits: a name is only what the player typed (or «زائر NNN») — it does
not identify a real person. Retained messages live on a free public
broker: anyone who knew the exact secret topic could read/spoof them
(the random suffix makes that unlikely), and the broker may drop
retained messages eventually. Best effort without an account/server.

## Update v29.21 (2026-12-30): disclosed, both links, reliable name
Username gate + main menu now disclose: «اسم المستخدم وعدد مرات الدخول
توصل لصاحب اللعبة لتنبيه الدخول». With disclosure, counting + name
reporting run on BOTH GitHub Pages and PlayDrop builds (previously
PlayDrop had none, so PlayDrop visitors' names never arrived).
Name is published retained to THREE public brokers (EMQX, HiveMQ,
Mosquitto) with entry burst retries (0/2/5/10/20s) then every 15s;
reader listens to all three and dedupes. Username is mandatory
(Fortnite-style): same name above own head, online list, remote
players, and Le's alert. Limit: still best-effort free public
brokers — a player whose network blocks all three, or who kills the
tab within ~1s, may count without a name; PlayDrop review could
still object despite disclosure (then PlayDrop names stop again).
