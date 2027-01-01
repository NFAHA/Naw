import { SaveData } from './types';
import { VEHICLE_SPECS } from './vehicleSpecs';

const STORAGE_KEY = 'apex_drop_riyadh_save_v1';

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
    if (id !== 'interceptor' && nearWhite.has(hex.toLowerCase())) out[id] = defaults[id] ?? hex;
  }
  return out;
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const def = getDefaultSave();
    return {
      ...def,
      ...parsed,
      level: typeof parsed.level === 'number' ? parsed.level : def.level,
      xp: typeof parsed.xp === 'number' ? parsed.xp : def.xp,
      ownedUpgrades: Array.isArray(parsed.ownedUpgrades) ? parsed.ownedUpgrades : [],
      unlockedVehicles: (() => {
        const validIds = new Set(VEHICLE_SPECS.map((v) => v.id));
        const saved = Array.isArray(parsed.unlockedVehicles) ? parsed.unlockedVehicles.filter((id) => validIds.has(id)) : [];
        return Array.from(new Set([...def.unlockedVehicles, ...saved]));
      })(),
      selectedVehicleId: VEHICLE_SPECS.some((v) => v.id === parsed.selectedVehicleId)
        ? (parsed.selectedVehicleId as string)
        : def.selectedVehicleId,
      vehicleColors: migrateVehicleColors(def.vehicleColors, parsed.vehicleColors ?? {}),
      vehicleDamage: { ...(parsed.vehicleDamage ?? {}) },
      vehicleFuel: { ...(parsed.vehicleFuel ?? {}) },
      trafficFines: typeof parsed.trafficFines === 'number' && Number.isFinite(parsed.trafficFines) ? Math.max(0, parsed.trafficFines) : 0,
      completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
      ownedHouse: true,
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
  } catch {
    return getDefaultSave();
  }
}

export function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}
