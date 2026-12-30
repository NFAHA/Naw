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
  // Total opens: every load counts.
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
