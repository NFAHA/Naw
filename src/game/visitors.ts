/**
 * Visitor counter for APEX DROP: RIYADH (Le asked: how many people visited
 * the game, and how do we know?).
 *
 * How it works: the game is static GitHub Pages (no server of our own), so
 * counting uses Abacus (abacus.jasoncameron.dev), a free public counter API
 * with CORS (`access-control-allow-origin: *`), verified 2026-12-30.
 *
 * Two counters in namespace `apex-drop-riyadh-le-8f42kq`:
 *  - `visitors`: +1 once per browser per day (localStorage day flag), so
 *    refreshes do not inflate it. PRIVATE: never shown in the game;
 *    only Le learns the number, via Muse reading the counter.
 *  - `loads`: +1 on every game load (total opens).
 *
 * Read the current numbers any time (no increment):
 *   curl https://abacus.jasoncameron.dev/get/apex-drop-riyadh-le-8f42kq/visitors
 *   curl https://abacus.jasoncameron.dev/get/apex-drop-riyadh-le-8f42kq/loads
 * See VISITORS.md in the repo root for the full note.
 *
 * Failure mode: silent. If the service is down or slow, counting just
 * does not happen and the game is unaffected. Nothing is displayed.
 */

// DISCLOSED tracking (v29.21): the username gate and main menu tell the
// player, before entering, that their chosen username and a visit count
// are sent to the game owner for entry alerts. With that disclosure the
// same reporting runs on BOTH builds (GitHub Pages + PlayDrop) so Le
// reliably learns who entered from either link. No other data is sent:
// no location, no device info, no account — just the typed username.
const NS = 'apex-drop-riyadh-le-8f42kq';
const BASE = 'https://abacus.jasoncameron.dev';
const DAY_FLAG = 'apex-visitor-day';

async function hit(key: string): Promise<number | null> {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${BASE}/hit/${NS}/${key}`, { signal: ctrl.signal }).catch(() => null);
    window.clearTimeout(timer);
    if (!res || !res.ok) return null;
    const data = (await res.json().catch(() => null)) as { value?: unknown } | null;
    return typeof data?.value === 'number' && data.value >= 0 ? data.value : null;
  } catch {
    return null;
  }
}

/**
 * Count this visit silently (nothing is shown to the player).
 * Safe to call once on game load; never throws.
 */
export async function countVisit(): Promise<void> {
  // Total opens: every load counts (disclosed on the username gate).
  void hit('loads');

  const today = new Date();
  const dayKey = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
  let alreadyCountedToday = false;
  try {
    alreadyCountedToday = window.localStorage.getItem(DAY_FLAG) === dayKey;
  } catch {
    alreadyCountedToday = false;
  }

  if (alreadyCountedToday) {
    return;
  }
  const value = await hit('visitors');
  if (value !== null) {
    try {
      window.localStorage.setItem(DAY_FLAG, dayKey);
    } catch {
      /* private mode etc. — counting still worked */
    }
  }
}

// ---------- Visitor names (private to Le) ----------
// Le asked to see WHO entered («خلها تطلع لك»). On load (and when the
// player sets their online name) the game publishes ONE retained MQTT
// message to a secret-suffixed topic on the same public broker the
// multiplayer uses: apex-drop-riyadh/le-visitors-8f42kq/<browser-id>
// payload {"name": "...", "at": "<ISO time>"}. The public broker does
// NOT retain messages (verified 2026-12-30), so the game re-publishes
// every 25s while open and Muse's alert hook listens ~50s each minute
// to catch names live. Nothing is shown in the game; other
// players never see this topic (it is not the room topic). Name is the
// player's chosen online name, or «زائر NNN» if they never set one.
// Read names: python3 scripts/read-visitor-names.py  (see VISITORS.md)

const VISITOR_TOPIC = 'apex-drop-riyadh/le-visitors-8f42kq';
const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];
const ID_KEY = 'apex-visitor-id';
const NAME_KEY = 'apex-drop-player-name';
const GUEST_KEY = 'apex-visitor-guest-no';

function visitorId(): string {
  try {
    let id = window.localStorage.getItem(ID_KEY);
    if (!id) {
      id = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
      window.localStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch {
    return 'anon' + Math.floor(Math.random() * 1e6);
  }
}

export function visitorName(explicit?: string): string {
  const clean = (s: string) =>
    s.replace(/[<>&"'`\\]/g, '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16);
  if (explicit && clean(explicit)) return clean(explicit);
  try {
    const saved = window.localStorage.getItem(NAME_KEY);
    if (saved && clean(saved)) return clean(saved);
    let guest = window.localStorage.getItem(GUEST_KEY);
    if (!guest) {
      guest = String(Math.floor(100 + Math.random() * 900));
      window.localStorage.setItem(GUEST_KEY, guest);
    }
    return `زائر ${guest}`;
  } catch {
    return 'زائر';
  }
}

function mqttPacket(type: number, payload: Uint8Array): Uint8Array<ArrayBuffer> {
  const len: number[] = [];
  let n = payload.length;
  do {
    let b = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) b |= 0x80;
    len.push(b);
  } while (n > 0);
  const out = new Uint8Array(1 + len.length + payload.length);
  out[0] = type;
  out.set(len, 1);
  out.set(payload, 1 + len.length);
  return out;
}

function mqttString(s: string): Uint8Array<ArrayBuffer> {
  const b = new TextEncoder().encode(s);
  const out = new Uint8Array(2 + b.length);
  out[0] = (b.length >> 8) & 0xff;
  out[1] = b.length & 0xff;
  out.set(b, 2);
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

let nameTimer: number | undefined;

/** Publish this visitor's name privately for Le (and keep re-publishing
 * every 25s while the game is open, since the broker retains nothing).
 * Silent, never throws. */
export function reportVisitorName(explicit?: string): void {
  // Disclosed on the username gate + menu, so this runs on both links.
  // Burst retries at entry (a short visit must still land), then keep
  // re-publishing while open since public brokers may drop retained msgs.
  publishVisitorName(explicit);
  for (const delay of [2000, 5000, 10000, 20000]) {
    window.setTimeout(() => publishVisitorName(explicit), delay);
  }
  if (nameTimer === undefined) {
    nameTimer = window.setInterval(() => publishVisitorName(), 15000);
  }
}

function publishVisitorName(explicit?: string): void {
  try {
    const id = visitorId();
    const payload = JSON.stringify({
      name: visitorName(explicit),
      at: new Date().toISOString(),
      src: window.location.hostname,
    });
    // Publish to every public broker: if one is down/blocked for this
    // player, another still carries the name to Le's alert listener.
    for (const broker of BROKERS) publishToBroker(broker, id, payload);
  } catch {
    /* silent: names are best-effort, game unaffected */
  }
}

function publishToBroker(broker: string, id: string, payload: string): void {
  try {
    const ws = new WebSocket(broker, 'mqtt');
    ws.binaryType = 'arraybuffer';
    const timer = window.setTimeout(() => { try { ws.close(); } catch { /* noop */ } }, 6000);
    ws.onopen = () => {
      const connect = mqttPacket(0x10, concat([
        mqttString('MQTT'),
        new Uint8Array([4, 2, 0, 30]),
        mqttString('apex-visitor-' + id),
      ]));
      ws.send(connect);
    };
    ws.onmessage = (ev) => {
      const data = new Uint8Array(ev.data as ArrayBuffer);
      if (data[0] === 0x20) { // CONNACK -> publish retained (0x31), then disconnect
        const pub = mqttPacket(0x31, concat([
          mqttString(`${VISITOR_TOPIC}/${id}`),
          new TextEncoder().encode(payload),
        ]));
        ws.send(pub);
        ws.send(mqttPacket(0xe0, new Uint8Array(0)));
        window.clearTimeout(timer);
        window.setTimeout(() => { try { ws.close(); } catch { /* noop */ } }, 300);
      }
    };
    ws.onerror = () => { window.clearTimeout(timer); };
  } catch {
    /* silent: names are best-effort, game unaffected */
  }
}
