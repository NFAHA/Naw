import { BusinessDef, LandmarkDef, RoadSegment, RoundaboutDef } from './types';

export const WORLD_HALF_SIZE = 540; // Playable city area: -540..540
export const TERRAIN_SIZE = 2400; // Distant desert dunes out to horizon

// Major roads: right-hand drive grid inspired by King Fahd Road, Olaya Street, Tahlia Street & Ring Roads
export const ROADS: RoadSegment[] = [
  // North-South King Fahd Highway (central spine)
  { id: 'king_fahd_hw', x: 0, z: 0, width: 34, length: 1080, axis: 'z', isHighway: true, lanes: 4 },
  // Parallel Olaya avenues
  { id: 'olaya_w', x: -160, z: 0, width: 22, length: 1040, axis: 'z', lanes: 2 },
  { id: 'olaya_e', x: 160, z: 0, width: 22, length: 1040, axis: 'z', lanes: 2 },
  // Outer N-S boulevards
  { id: 'ring_w', x: -340, z: 0, width: 24, length: 1040, axis: 'z', isHighway: true, lanes: 2 },
  { id: 'ring_e', x: 340, z: 0, width: 24, length: 1040, axis: 'z', isHighway: true, lanes: 2 },

  // East-West Tahlia / Boulevard Axis (central spine)
  { id: 'tahlia_st', x: 0, z: 0, width: 30, length: 1080, axis: 'x', isHighway: true, lanes: 4 },
  // Parallel E-W avenues
  { id: 'north_ave', x: 0, z: -160, width: 22, length: 1040, axis: 'x', lanes: 2 },
  { id: 'south_ave', x: 0, z: 160, width: 22, length: 1040, axis: 'x', lanes: 2 },
  // Outer E-W ring roads
  { id: 'ring_n', x: 0, z: -340, width: 24, length: 1040, axis: 'x', isHighway: true, lanes: 2 },
  { id: 'ring_s', x: 0, z: 340, width: 24, length: 1040, axis: 'x', isHighway: true, lanes: 2 },
];

export const ROUNDABOUTS: RoundaboutDef[] = [
  { id: 'rb_kafd', name: 'KAFD Gateway Plaza', x: 0, z: -340, outerRadius: 34, innerRadius: 14 },
  { id: 'rb_heritage', name: 'Diriyah Heritage Circle', x: 0, z: 340, outerRadius: 34, innerRadius: 14 },
  { id: 'rb_boulevard', name: 'Boulevard West Circle', x: -340, z: 0, outerRadius: 32, innerRadius: 13 },
  { id: 'rb_arena', name: 'Arena East Circle', x: 340, z: 0, outerRadius: 32, innerRadius: 13 },
];

export const INTERSECTIONS: Array<{ x: number; z: number; size: number; hasSignals: boolean }> = [
  { x: 0, z: 0, size: 36, hasSignals: true },
  { x: -160, z: 0, size: 32, hasSignals: true },
  { x: 160, z: 0, size: 32, hasSignals: true },
  { x: 0, z: -160, size: 36, hasSignals: true },
  { x: 0, z: 160, size: 36, hasSignals: true },
  { x: -160, z: -160, size: 26, hasSignals: true },
  { x: 160, z: -160, size: 26, hasSignals: true },
  { x: -160, z: 160, size: 26, hasSignals: true },
  { x: 160, z: 160, size: 26, hasSignals: true },
  { x: -340, z: -160, size: 26, hasSignals: false },
  { x: 340, z: -160, size: 26, hasSignals: false },
  { x: -340, z: 160, size: 26, hasSignals: false },
  { x: 340, z: 160, size: 26, hasSignals: false },
  { x: -160, z: -340, size: 26, hasSignals: false },
  { x: 160, z: -340, size: 26, hasSignals: false },
  { x: -160, z: 340, size: 26, hasSignals: false },
  { x: 160, z: 340, size: 26, hasSignals: false },
];

export const LANDMARKS: LandmarkDef[] = [
  {
    id: 'kingdom_centre',
    name: 'Kingdom Centre Tower',
    arabicHint: 'برج المملكة',
    x: -44,
    z: -118,
    width: 66,
    depth: 42,
    visitRadius: 68,
    color: '#6ec2ff',
    description: 'Iconic 99-story parabolic skyscraper crowned by its gleaming illuminated skybridge arch.',
    type: 'kingdom_centre',
  },
  {
    id: 'al_faisaliah',
    name: 'Al Faisaliah Tower',
    arabicHint: 'برج الفيصلية',
    x: 68,
    z: -118,
    width: 48,
    depth: 48,
    visitRadius: 62,
    color: '#facc15',
    description: 'Tapered pyramidal landmark cradling a radiant golden geodesic glass sphere.',
    type: 'al_faisaliah',
  },
  {
    id: 'kafd',
    name: 'KAFD Financial District',
    arabicHint: 'مركز الملك عبدالله المالي',
    x: -250,
    z: -250,
    width: 112,
    depth: 112,
    visitRadius: 82,
    color: '#4fc3f7',
    description: 'Sculptural cluster of crystalline skyscrapers connected by elevated skywalks.',
    type: 'kafd',
  },
  {
    id: 'boulevard',
    name: 'Boulevard City',
    arabicHint: 'بوليفارد سيتي الرياض',
    x: -250,
    z: 82,
    width: 118,
    depth: 108,
    visitRadius: 82,
    color: '#ff9e40',
    description: 'Bustling open-air entertainment city with glowing arches, dancing fountains, cafe terraces, and crowds.',
    type: 'boulevard',
  },
  {
    id: 'kingdom_arena',
    name: 'Kingdom Arena',
    arabicHint: 'المملكة أرينا',
    x: 252,
    z: -250,
    width: 118,
    depth: 100,
    visitRadius: 82,
    color: '#60a5fa',
    description: 'Monumental illuminated indoor stadium hosting global spectacles and championship matches.',
    type: 'kingdom_arena',
  },
  {
    id: 'masmak',
    name: 'Masmak Fortress',
    arabicHint: 'قصر المصمك',
    x: 88,
    z: 250,
    width: 72,
    depth: 64,
    visitRadius: 64,
    color: '#d49a6a',
    description: 'Historic Najdi clay-brick citadel with four corner watchtowers and serrated battlements.',
    type: 'masmak',
  },
  {
    id: 'national_museum',
    name: 'National Museum of Saudi Arabia',
    arabicHint: 'المتحف الوطني',
    x: -88,
    z: 250,
    width: 96,
    depth: 68,
    visitRadius: 66,
    color: '#e0c097',
    description: 'Sweeping limestone crescent galleries celebrating millennia of Arabian heritage.',
    type: 'national_museum',
  },
  {
    id: 'grand_mosque',
    name: 'Imam Turki bin Abdullah Mosque',
    arabicHint: 'جامع الإمام تركي بن عبدالله',
    x: 252,
    z: 82,
    width: 92,
    depth: 86,
    visitRadius: 70,
    color: '#f2dfb8',
    description: 'Serene grand sanctuary with colonnaded courtyards, twin minarets, and central dome.',
    type: 'grand_mosque',
  },
];

// Interactive businesses placed cleanly along sidewalks facing roads
export const BUSINESSES: BusinessDef[] = [
  {
    id: 'page_shawarma',
    name: 'Page Shawarma House',
    category: 'shawarma',
    x: 36,
    z: 36,
    width: 22,
    depth: 16,
    height: 7.5,
    rotation: -Math.PI / 2, // Faces -X right onto the hero boulevard sidewalk!
    signColor: '#8c1512',
    signAccent: '#facc15',
    wallColor: '#ded1bd',
    hasInterior: true,
    interiorTheme: 'shawarma',
    tagline: 'Charcoal Shawarma · Fresh Saj',
  },
  {
    id: 'careplus_pharmacy',
    name: 'CarePlus Pharmacy',
    category: 'pharmacy',
    x: 36,
    z: -4,
    width: 18,
    depth: 14,
    height: 7.2,
    rotation: -Math.PI / 2, // Glowing green cross right beyond Page Shawarma!
    signColor: '#0c2b22',
    signAccent: '#34d399',
    wallColor: '#dde6ea',
    hasInterior: false,
    tagline: '24-Hour Health & Wellness',
  },
  {
    id: 'apex_garage',
    name: 'Apex Motors Garage',
    category: 'garage',
    x: -54,
    z: 38,
    width: 24,
    depth: 18,
    height: 9.5,
    rotation: Math.PI, // faces Tahlia Street
    signColor: '#0b1526',
    signAccent: '#d4a64a',
    wallColor: '#212c3e',
    hasInterior: true,
    interiorTheme: 'garage',
    tagline: 'Showroom · Paint · Fleet',
  },
  {
    id: 'diriyah_coffee',
    name: 'Diriyah Roast Coffee',
    category: 'coffee',
    x: -124,
    z: 34,
    width: 16,
    depth: 14,
    height: 7,
    rotation: Math.PI,
    signColor: '#2b1e16',
    signAccent: '#e2b882',
    wallColor: '#dfd0ba',
    hasInterior: true,
    interiorTheme: 'coffee',
    tagline: 'Specialty Arabic Coffee & Espresso',
  },
  {
    id: 'najd_heritage_kitchen',
    name: 'Najd Heritage Kitchen',
    category: 'saudi_restaurant',
    x: 118,
    z: 42,
    width: 20,
    depth: 15,
    height: 8,
    rotation: Math.PI,
    signColor: '#332215',
    signAccent: '#d4a64a',
    wallColor: '#d9bfa0',
    hasInterior: true,
    interiorTheme: 'saudi',
    tagline: 'Traditional Kabsa & Majlis Dining',
  },
  {
    id: 'smash_burger',
    name: 'Smash Burger Lab',
    category: 'burger',
    x: -206,
    z: -32,
    width: 16,
    depth: 13,
    height: 7,
    rotation: 0,
    signColor: '#1f1616',
    signAccent: '#f97316',
    wallColor: '#d2c9c2',
    hasInterior: false,
    tagline: 'Double Wagyu Smashburgers',
  },
  {
    id: 'milano_pizza',
    name: 'Milano Pizza Co.',
    category: 'pizza',
    x: -250,
    z: -32,
    width: 16,
    depth: 13,
    height: 7,
    rotation: 0,
    signColor: '#193524',
    signAccent: '#f87171',
    wallColor: '#ede0d4',
    hasInterior: false,
    tagline: 'Wood-Fired Artisan Pizza',
  },
  {
    id: 'fresh_market',
    name: 'Riyadh Fresh Market',
    category: 'supermarket',
    x: 36,
    z: -70,
    width: 22,
    depth: 16,
    height: 8.2,
    rotation: -Math.PI / 2, // Walk-in Grocery Store right along King Fahd East promenade!
    signColor: '#0e3b2e',
    signAccent: '#34d399',
    wallColor: '#e9ecef',
    hasInterior: true,
    interiorTheme: 'grocery',
    tagline: '24/7 Groceries · Cash Register Inside',
  },
  {
    id: 'olaya_apparel',
    name: 'Olaya Apparel',
    category: 'clothing',
    x: -36,
    z: 118,
    width: 20,
    depth: 14,
    height: 9,
    rotation: Math.PI / 2,
    signColor: '#121826',
    signAccent: '#e2c275',
    wallColor: '#f1eee8',
    hasInterior: false,
    tagline: 'Luxury Fashion & Tailoring',
  },
  {
    id: 'al_riyadh_bank',
    name: 'Al-Riyadh Private Bank',
    category: 'bank',
    x: -38,
    z: -28,
    width: 22,
    depth: 16,
    height: 10.5,
    rotation: Math.PI / 2, // Walk-in Bank right across King Fahd Blvd!
    signColor: '#0c2340',
    signAccent: '#d4a64a',
    wallColor: '#d7dce3',
    hasInterior: true,
    interiorTheme: 'bank',
    tagline: 'Withdraw Cash · Wealth & Banking',
  },
  {
    id: 'apex_mall',
    name: 'Apex Luxury Mall',
    category: 'mall',
    x: 256,
    z: -80,
    width: 48,
    depth: 30,
    height: 16,
    rotation: 0,
    signColor: '#111827',
    signAccent: '#e5b85c',
    wallColor: '#e6dfd3',
    hasInterior: false,
    tagline: 'Flagship Boutiques & Dining Terrace',
  },
  {
    id: 'fuelpoint',
    name: 'FuelPoint Express',
    category: 'gas_station',
    x: -116,
    z: 112,
    width: 28,
    depth: 20,
    height: 6.8,
    rotation: 0,
    signColor: '#0c2d23',
    signAccent: '#f59e0b',
    wallColor: '#e5e7eb',
    hasInterior: false,
    tagline: '95 / 98 Octane · Quick Charge',
  },
];

// Green parks for visual relief, palms & walkways
export const PARKS: Array<{ x: number; z: number; w: number; d: number; name: string }> = [
  { x: -78, z: 92, w: 48, d: 34, name: 'Al-Olaya Palm Park' },
  { x: 96, z: 102, w: 44, d: 38, name: 'Faisaliah Gardens' },
  { x: -250, z: 245, w: 92, d: 88, name: 'King Abdullah Oasis Park' },
  { x: 245, z: 245, w: 92, d: 88, name: 'Salam Heritage Park' },
];

// Small paved vehicle drop-off/service zones connected to roads (cars cannot leave roads/zones onto sidewalks!)
export const DRIVABLE_ZONES: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [
  { minX: -72, maxX: -17, minZ: 15, maxZ: 30 }, // Apex Garage street apron
  { minX: -134, maxX: -98, minZ: 96, maxZ: 130 }, // FuelPoint gas station apron
  { minX: -130, maxX: -102, minZ: 15, maxZ: 100 }, // FuelPoint entry lane
  { minX: -206, maxX: -160, minZ: 42, maxZ: 66 }, // Boulevard City curbside drop-off lane
  { minX: -222, maxX: -160, minZ: -224, maxZ: -196 }, // KAFD plaza drop-off
];

// Parked cars positioned cleanly INSIDE road curb lanes (never on pedestrian sidewalks!)
export const SPAWN_CARS: Array<{
  vehicleId: string;
  x: number;
  z: number;
  yaw: number;
  color?: string;
}> = [
  // Hero white luxury sedan parked cleanly along east curb lane of King Fahd Blvd!
  { vehicleId: 'sovereign', x: 11.8, z: 42, yaw: 0.12, color: '#f4f4f2' },
  // Crimson sports exotic parked across the road on west curb lane
  { vehicleId: 'rosso_strada', x: -11.4, z: 32, yaw: 0.08 },
  { vehicleId: 'dune_cruiser', x: -34, z: 10, yaw: Math.PI / 2 },
  { vehicleId: 'veloce_r88', x: -54, z: 22, yaw: Math.PI / 2 }, // Parked on Apex Garage forecourt
  { vehicleId: 'goliath_g', x: -11.8, z: -78, yaw: 0 }, // King Fahd lane near Kingdom Centre
  { vehicleId: 'regent_rover', x: 12.2, z: -78, yaw: Math.PI }, // King Fahd lane near Al Faisaliah
  { vehicleId: 'patrol_titan', x: -182, z: 54, yaw: Math.PI / 2 }, // Boulevard City drop-off lane
  { vehicleId: 'korsair_gt', x: -192, z: -210, yaw: Math.PI / 2 }, // KAFD drop-off
  { vehicleId: 'riyadh_hauler', x: -116, z: 112, yaw: Math.PI / 2 }, // FuelPoint gas station forecourt
  { vehicleId: 'city_taxi', x: 12.2, z: 8, yaw: Math.PI },
  { vehicleId: 'interceptor', x: -11.4, z: -18, yaw: 0 },
  // New hero trio: silver coupe & green wedge on Apex Garage forecourt, blue hypercar on King Fahd curb
  { vehicleId: 'falcon_gt', x: -64, z: 22, yaw: Math.PI / 2 },
  { vehicleId: 'saqr_verde', x: -44, z: 22, yaw: Math.PI / 2 },
  { vehicleId: 'azraq_w16', x: 11.8, z: -38, yaw: 0 },
];

export const PLAYER_SPAWN = {
  x: 19.6,
  z: 53.5,
  yaw: Math.PI, // Facing straight north down King Fahd Blvd toward Kingdom Centre, Al Faisaliah & Saudi flag!
};

// Returns true if a vehicle center (with safety margin from curb) is on a road lane, roundabout, or service apron.
// Keeps cars strictly off sidewalks where crowds walk!
export function isOnDrivableSurface(x: number, z: number, margin = 1.25): boolean {
  for (const r of ROADS) {
    const hw = (r.axis === 'z' ? r.width : r.length) * 0.5 - (r.axis === 'z' ? margin : 0);
    const hd = (r.axis === 'z' ? r.length : r.width) * 0.5 - (r.axis === 'x' ? margin : 0);
    if (x >= r.x - hw && x <= r.x + hw && z >= r.z - hd && z <= r.z + hd) {
      return true;
    }
  }
  for (const rb of ROUNDABOUTS) {
    const d = Math.hypot(x - rb.x, z - rb.z);
    if (d >= rb.innerRadius + margin && d <= rb.outerRadius - margin) {
      return true;
    }
  }
  for (const zone of DRIVABLE_ZONES) {
    if (x >= zone.minX + margin && x <= zone.maxX - margin && z >= zone.minZ + margin && z <= zone.maxZ - margin) {
      return true;
    }
  }
  return false;
}

export function getDistrictName(x: number, z: number): string {
  if (Math.hypot(x - -250, z - -250) < 120) return 'KAFD Financial District';
  if (Math.hypot(x - -250, z - 82) < 125) return 'Boulevard City';
  if (Math.hypot(x - 252, z - -250) < 125) return 'Kingdom Arena District';
  if (Math.hypot(x - 88, z - 250) < 105) return 'Al-Masmak Old City';
  if (Math.hypot(x - -88, z - 250) < 115) return 'Al-Murabba Heritage';
  if (Math.hypot(x - 252, z - 82) < 110) return 'Qasr Al-Hukm Quarter';
  if (x < 0 && z < 0) return 'Al-Olaya West';
  if (x >= 0 && z < 0) return 'Al-Olaya East';
  if (Math.abs(x) < 28) return 'King Fahd Boulevard';
  if (Math.abs(z) < 24) return 'Tahlia Street';
  return 'Central Riyadh';
}
