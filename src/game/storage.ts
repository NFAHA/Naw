import { CityId, SaveData, SavedPlayerPosition } from './types';
import { VEHICLE_SPECS } from './vehicleSpecs';

// Per-player progress lives in this device's localStorage (per origin:
// the GitHub Pages link and the PlayDrop link each keep their own save).
// A second backup copy is written on every save so a corrupt/truncated
// main entry can never wipe a player's money, cars, house or missions.
const STORAGE_KEY = 'apex_drop_riyadh_save_v1';
const BACKUP_KEY = 'apex_drop_riyadh_save_v1_backup';
// Legacy standalone username key, shared with App/multiplayer/visitors.
// The username also lives inside SaveData; both copies are kept in sync.
export const USERNAME_KEY = 'apex-drop-player-name';

const CITY_IDS: CityId[] = ['riyadh', 'jeddah', 'dubai', 'kuwait'];

export function cleanSavedUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[<>&"'`\\]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 16);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter((v): v is string => typeof v === 'string' && v.length > 0)));
}

function percentMap(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (value && typeof value === 'object') {
    for (const [id, v] of Object.entries(value as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) out[id] = Math.max(0, Math.min(100, v));
    }
  }
  return out;
}

function sanitizePosition(value: unknown): SavedPlayerPosition | null {
  if (!value || typeof value !== 'object') return null;
  const p = value as Partial<SavedPlayerPosition>;
  if (!CITY_IDS.includes(p.city as CityId)) return null;
  const x = finiteNumber(p.x, NaN);
  const z = finiteNumber(p.z, NaN);
  const yaw = finiteNumber(p.yaw, 0);
  // Cities sit within ±3000 of the origin; anything beyond is corrupt.
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 3200 || Math.abs(z) > 3200) return null;
  const drivingVehicleId =
    typeof p.drivingVehicleId === 'string' && VEHICLE_SPECS.some((v) => v.id === p.drivingVehicleId)
      ? p.drivingVehicleId
      : null;
  return { city: p.city as CityId, x, z, yaw, drivingVehicleId };
}

export function getDefaultSave(): SaveData {
  const vehicleColors: Record<string, string> = {};
  for (const v of VEHICLE_SPECS) {
    vehicleColors[v.id] = v.defaultColor;
  }

  return {
    coins: 25750,
    level: 12,
    xp: 480,
    ownedUpgrades: [],
    unlockedVehicles: VEHICLE_SPECS.filter((v) => v.unlockedByDefault).map((v) => v.id),
    selectedVehicleId: 'azraq_w16',
    vehicleColors,
    vehicleDamage: {},
    vehicleFuel: {},
    trafficFines: 0,
    completedMissions: [],
    ownedHouse: true,
    username: '',
    playerPosition: null,
    savedAt: 0,
    characterStyle: {
      outfitId: 'crown_black',
      hatId: 'none',
      hairStyle: 'spiky',
      hairColor: '#452414',
    },
    settings: {
      timeMode: 'day',
      manualHour: 11.4, // Crisp bright sunny coastal sky!
      graphicsQuality: 'high',
      steeringStyle: 'wheel',
      showTouchControls: true,
      invertStickY: false,
      padSensitivity: 1,
      showWeapon: false,
      showHud: true,
      audio: {
        masterVolume: 0.78,
        sfxVolume: 0.7,
        ambienceVolume: 0.45,
        radioVolume: 0.65,
      },
    },
  };
}

// Old saves may carry the plain-white paint Le rejected — swap near-white
// paints (except the police livery) for each car's new company-style colour.
function migrateVehicleColors(
  defaults: Record<string, string>,
  saved: Record<string, string>
): Record<string, string> {
  const out = { ...defaults, ...saved };
  const nearWhite = new Set(['#f4f4f2', '#f1efe8', '#e8eaed', '#eef0f3', '#f5f5f5', '#ffffff']);
  for (const [id, hex] of Object.entries(out)) {
    if (id !== 'interceptor' && typeof hex === 'string' && nearWhite.has(hex.toLowerCase())) {
      out[id] = defaults[id] ?? hex;
    }
  }
  return out;
}

function sanitizeSave(parsed: Partial<SaveData>): SaveData {
  const def = getDefaultSave();
  // Username: prefer the copy inside the save, fall back to the legacy
  // standalone key written by older builds / the username gate.
  let username = cleanSavedUsername(parsed.username);
  if (username.length < 2) {
    try {
      username = cleanSavedUsername(localStorage.getItem(USERNAME_KEY));
    } catch {
      /* storage unavailable */
    }
  }
  return {
    ...def,
    ...parsed,
    coins: Math.max(0, Math.round(finiteNumber(parsed.coins, def.coins))),
    level: Math.max(1, Math.round(finiteNumber(parsed.level, def.level))),
    xp: Math.max(0, finiteNumber(parsed.xp, def.xp)),
    ownedUpgrades: stringList(parsed.ownedUpgrades),
    unlockedVehicles: (() => {
      const validIds = new Set(VEHICLE_SPECS.map((v) => v.id));
      const saved = stringList(parsed.unlockedVehicles).filter((id) => validIds.has(id));
      return Array.from(new Set([...def.unlockedVehicles, ...saved]));
    })(),
    selectedVehicleId: VEHICLE_SPECS.some((v) => v.id === parsed.selectedVehicleId)
      ? (parsed.selectedVehicleId as string)
      : def.selectedVehicleId,
    vehicleColors: migrateVehicleColors(def.vehicleColors, parsed.vehicleColors ?? {}),
    vehicleDamage: percentMap(parsed.vehicleDamage),
    vehicleFuel: percentMap(parsed.vehicleFuel),
    trafficFines: Math.max(0, finiteNumber(parsed.trafficFines, 0)),
    completedMissions: stringList(parsed.completedMissions),
    // Respect the saved flag (buying the house persists); saves written by
    // older builds always carry true, and new players keep the default.
    ownedHouse: typeof parsed.ownedHouse === 'boolean' ? parsed.ownedHouse : def.ownedHouse,
    username,
    playerPosition: sanitizePosition(parsed.playerPosition),
    savedAt: finiteNumber(parsed.savedAt, 0),
    characterStyle: {
      ...def.characterStyle,
      ...(parsed.characterStyle ?? {}),
    },
    settings: {
      ...def.settings,
      ...(parsed.settings ?? {}),
      steeringStyle: parsed.settings?.steeringStyle === 'buttons' ? 'buttons' : 'wheel',
      audio: {
        ...def.settings.audio,
        ...(parsed.settings?.audio ?? {}),
      },
    },
  };
}

function readSaveKey(key: string): SaveData | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (!parsed || typeof parsed !== 'object') return null;
    return sanitizeSave(parsed);
  } catch {
    return null;
  }
}

export function loadSave(): SaveData {
  // Main copy first; if it is missing/corrupt, recover from the backup
  // instead of resetting the player to a fresh save.
  return readSaveKey(STORAGE_KEY) ?? readSaveKey(BACKUP_KEY) ?? sanitizeSave({});
}

/** Username from either stored copy, for the gate before the engine boots. */
export function loadSavedUsername(): string {
  try {
    const fromKey = cleanSavedUsername(localStorage.getItem(USERNAME_KEY));
    if (fromKey.length >= 2) return fromKey;
  } catch {
    /* storage unavailable */
  }
  return loadSave().username ?? '';
}

export function persistSave(data: SaveData): void {
  try {
    data.savedAt = Date.now();
    data.username = cleanSavedUsername(data.username);
    const raw = JSON.stringify(data);
    localStorage.setItem(STORAGE_KEY, raw);
    // Backup copy: same payload, so either entry alone can restore progress.
    try {
      localStorage.setItem(BACKUP_KEY, raw);
    } catch {
      /* main copy already written */
    }
    if (data.username.length >= 2) {
      try {
        localStorage.setItem(USERNAME_KEY, data.username);
      } catch {
        /* ignore */
      }
    }
  } catch {
    // ignore quota errors — the in-memory save keeps the session going
  }
}

/** Save just the username (username gate, before the engine exists). */
export function persistUsername(name: string): void {
  const clean = cleanSavedUsername(name);
  if (clean.length < 2) return;
  try {
    localStorage.setItem(USERNAME_KEY, clean);
  } catch {
    /* ignore */
  }
  const save = loadSave();
  save.username = clean;
  persistSave(save);
}

let persistRequested = false;
/**
 * Ask the browser to keep this site's storage permanently (not evicted
 * under storage pressure). Best-effort: silently does nothing where the
 * API is missing or the browser declines.
 */
export function requestPersistentStorage(): void {
  if (persistRequested) return;
  persistRequested = true;
  try {
    if (navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
  } catch {
    /* ignore */
  }
}
