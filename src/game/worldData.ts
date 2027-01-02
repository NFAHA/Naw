import { BusinessDef, LandmarkDef, RoadSegment, RoundaboutDef } from './types';

export const WORLD_HALF_SIZE = 900; // Playable city area: -900..900 (v30 grand map, was ±720)
export const TERRAIN_SIZE = 3400; // Distant desert dunes out to horizon

// Major roads: right-hand drive grid inspired by King Fahd Road, Olaya Street, Tahlia Street & Ring Roads
export const ROADS: RoadSegment[] = [
  // North-South King Fahd Highway (central spine)
  { id: 'king_fahd_hw', x: 0, z: 0, width: 34, length: 1800, axis: 'z', isHighway: true, lanes: 4 },
  // Parallel Olaya avenues
  { id: 'olaya_w', x: -160, z: 0, width: 22, length: 1760, axis: 'z', lanes: 2 },
  { id: 'olaya_e', x: 160, z: 0, width: 22, length: 1760, axis: 'z', lanes: 2 },
  // Outer N-S boulevards
  { id: 'ring_w', x: -340, z: 0, width: 24, length: 1760, axis: 'z', isHighway: true, lanes: 2 },
  { id: 'ring_e', x: 340, z: 0, width: 24, length: 1760, axis: 'z', isHighway: true, lanes: 2 },

  // East-West Tahlia / Boulevard Axis (central spine)
  { id: 'tahlia_st', x: 0, z: 0, width: 30, length: 1800, axis: 'x', isHighway: true, lanes: 4 },
  // Parallel E-W avenues
  { id: 'north_ave', x: 0, z: -160, width: 22, length: 1760, axis: 'x', lanes: 2 },
  { id: 'south_ave', x: 0, z: 160, width: 22, length: 1760, axis: 'x', lanes: 2 },
  // Outer E-W ring roads
  { id: 'ring_n', x: 0, z: -340, width: 24, length: 1760, axis: 'x', isHighway: true, lanes: 2 },
  { id: 'ring_s', x: 0, z: 340, width: 24, length: 1760, axis: 'x', isHighway: true, lanes: 2 },
  // New outer luxury boulevards (enlarged map ring)
  { id: 'outer_w', x: -520, z: 0, width: 26, length: 1760, axis: 'z', isHighway: true, lanes: 3 },
  { id: 'outer_e', x: 520, z: 0, width: 26, length: 1760, axis: 'z', isHighway: true, lanes: 3 },
  { id: 'outer_n', x: 0, z: -520, width: 26, length: 1760, axis: 'x', isHighway: true, lanes: 3 },
  { id: 'outer_s', x: 0, z: 520, width: 26, length: 1760, axis: 'x', isHighway: true, lanes: 3 },
  // v30 grand ring: the new city edge, with fresh districts beyond it
  { id: 'grand_w', x: -760, z: 0, width: 28, length: 1760, axis: 'z', isHighway: true, lanes: 3 },
  { id: 'grand_e', x: 760, z: 0, width: 28, length: 1760, axis: 'z', isHighway: true, lanes: 3 },
  { id: 'grand_n', x: 0, z: -760, width: 28, length: 1760, axis: 'x', isHighway: true, lanes: 3 },
  { id: 'grand_s', x: 0, z: 760, width: 28, length: 1760, axis: 'x', isHighway: true, lanes: 3 },
];

export const ROUNDABOUTS: RoundaboutDef[] = [
  { id: 'rb_kafd', name: 'ساحة كافد', x: 0, z: -340, outerRadius: 34, innerRadius: 14 },
  { id: 'rb_heritage', name: 'دوار الدرعية', x: 0, z: 340, outerRadius: 34, innerRadius: 14 },
  { id: 'rb_boulevard', name: 'دوار البوليفارد', x: -340, z: 0, outerRadius: 32, innerRadius: 13 },
  { id: 'rb_arena', name: 'دوار الأرينا', x: 340, z: 0, outerRadius: 32, innerRadius: 13 },
  { id: 'rb_grand_e', name: 'دوار الشرق الكبير', x: 760, z: 0, outerRadius: 36, innerRadius: 15 },
  { id: 'rb_grand_w', name: 'دوار الغرب الكبير', x: -760, z: 0, outerRadius: 36, innerRadius: 15 },
  { id: 'rb_grand_n', name: 'دوار الشمال الكبير', x: 0, z: -760, outerRadius: 36, innerRadius: 15 },
  { id: 'rb_grand_s', name: 'دوار الجنوب الكبير', x: 0, z: 760, outerRadius: 36, innerRadius: 15 },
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
  { x: -340, z: -160, size: 26, hasSignals: true },
  { x: 340, z: -160, size: 26, hasSignals: true },
  { x: -340, z: 160, size: 26, hasSignals: true },
  { x: 340, z: 160, size: 26, hasSignals: true },
  { x: -160, z: -340, size: 26, hasSignals: true },
  { x: 160, z: -340, size: 26, hasSignals: true },
  { x: -160, z: 340, size: 26, hasSignals: true },
  { x: 160, z: 340, size: 26, hasSignals: true },
  // Outer boulevard crossings (enlarged map)
  { x: 0, z: -520, size: 34, hasSignals: true },
  { x: 0, z: 520, size: 34, hasSignals: true },
  { x: -520, z: 0, size: 34, hasSignals: true },
  { x: 520, z: 0, size: 34, hasSignals: true },
  { x: -520, z: -340, size: 28, hasSignals: true },
  { x: 520, z: -340, size: 28, hasSignals: true },
  { x: -520, z: 340, size: 28, hasSignals: true },
  { x: 520, z: 340, size: 28, hasSignals: true },
  { x: -340, z: -520, size: 28, hasSignals: true },
  { x: 340, z: -520, size: 28, hasSignals: true },
  { x: -340, z: 520, size: 28, hasSignals: true },
  { x: 340, z: 520, size: 28, hasSignals: true },
  { x: -520, z: -520, size: 30, hasSignals: true },
  { x: 520, z: -520, size: 30, hasSignals: true },
  { x: -520, z: 520, size: 30, hasSignals: true },
  { x: 520, z: 520, size: 30, hasSignals: true },
  // v30 grand-ring crossings
  { x: -760, z: -760, size: 30, hasSignals: true },
  { x: -760, z: 760, size: 30, hasSignals: true },
  { x: 760, z: -760, size: 30, hasSignals: true },
  { x: -520, z: -760, size: 30, hasSignals: true },
  { x: -520, z: 760, size: 30, hasSignals: true },
  { x: -760, z: -520, size: 30, hasSignals: true },
  { x: 760, z: -520, size: 30, hasSignals: true },
  { x: -340, z: -760, size: 30, hasSignals: true },
  { x: -340, z: 760, size: 30, hasSignals: true },
  { x: -760, z: -340, size: 30, hasSignals: true },
  { x: 760, z: -340, size: 30, hasSignals: true },
  { x: -160, z: -760, size: 30, hasSignals: true },
  { x: -160, z: 760, size: 30, hasSignals: true },
  { x: -760, z: -160, size: 30, hasSignals: true },
  { x: 760, z: -160, size: 30, hasSignals: true },
  { x: 160, z: -760, size: 30, hasSignals: true },
  { x: 160, z: 760, size: 30, hasSignals: true },
  { x: -760, z: 160, size: 30, hasSignals: true },
  { x: 760, z: 160, size: 30, hasSignals: true },
  { x: 340, z: -760, size: 30, hasSignals: true },
  { x: 340, z: 760, size: 30, hasSignals: true },
  { x: -760, z: 340, size: 30, hasSignals: true },
  { x: 760, z: 340, size: 30, hasSignals: true },
  { x: 520, z: -760, size: 30, hasSignals: true },
  { x: 520, z: 760, size: 30, hasSignals: true },
  { x: -760, z: 520, size: 30, hasSignals: true },
  { x: 760, z: 520, size: 30, hasSignals: true },
  { x: 760, z: 760, size: 30, hasSignals: true },
];

export const LANDMARKS: LandmarkDef[] = [
  {
    id: 'kingdom_centre',
    name: 'برج المملكة',
    arabicHint: 'برج المملكة',
    x: -54,
    z: -118,
    width: 66,
    depth: 42,
    visitRadius: 68,
    color: '#6ec2ff',
    description: 'برج أيقوني بقوس مضيء وجسر سماوي.',
    type: 'kingdom_centre',
  },
  {
    id: 'al_faisaliah',
    name: 'برج الفيصلية',
    arabicHint: 'برج الفيصلية',
    x: 68,
    z: -118,
    width: 48,
    depth: 48,
    visitRadius: 62,
    color: '#facc15',
    description: 'برج هرمي فيه كرة زجاجية ذهبية مضيئة.',
    type: 'al_faisaliah',
  },
  {
    id: 'kafd',
    name: 'مركز الملك عبدالله المالي',
    arabicHint: 'مركز الملك عبدالله المالي',
    x: -250,
    z: -250,
    width: 112,
    depth: 112,
    visitRadius: 82,
    color: '#4fc3f7',
    description: 'أبراج مالية بلورية تربطها جسور عالية.',
    type: 'kafd',
  },
  {
    id: 'boulevard',
    name: 'بوليفارد سيتي',
    arabicHint: 'بوليفارد سيتي الرياض',
    x: -250,
    z: 82,
    width: 118,
    depth: 108,
    visitRadius: 82,
    color: '#ff9e40',
    description: 'مدينة ترفيه بأقواس مضيئة ونوافير وكافيهات.',
    type: 'boulevard',
  },
  {
    id: 'kingdom_arena',
    name: 'المملكة أرينا',
    arabicHint: 'المملكة أرينا',
    x: 252,
    z: -250,
    width: 118,
    depth: 100,
    visitRadius: 82,
    color: '#60a5fa',
    description: 'ملعب مغلق مضيء للمباريات والعروض العالمية.',
    type: 'kingdom_arena',
  },
  {
    id: 'masmak',
    name: 'قصر المصمك',
    arabicHint: 'قصر المصمك',
    x: 88,
    z: 250,
    width: 72,
    depth: 64,
    visitRadius: 64,
    color: '#d49a6a',
    description: 'قصر طيني نجدي تاريخي بأربعة أبراج.',
    type: 'masmak',
  },
  {
    id: 'national_museum',
    name: 'المتحف الوطني',
    arabicHint: 'المتحف الوطني',
    x: -88,
    z: 250,
    width: 96,
    depth: 68,
    visitRadius: 66,
    color: '#e0c097',
    description: 'متحف هلالي يحكي تاريخ الجزيرة العربية.',
    type: 'national_museum',
  },
  {
    id: 'grand_mosque',
    name: 'جامع الإمام تركي بن عبدالله',
    arabicHint: 'جامع الإمام تركي بن عبدالله',
    x: 252,
    z: 82,
    width: 92,
    depth: 86,
    visitRadius: 70,
    color: '#f2dfb8',
    description: 'جامع كبير بمئذنتين وقبة وسطية.',
    type: 'grand_mosque',
  },
  {
    id: 'airport',
    name: 'مطار الرياض ✈️',
    arabicHint: 'مطار الرياض',
    x: -625,
    z: -615,
    width: 170,
    depth: 90,
    visitRadius: 90,
    color: '#38bdf8',
    description: 'مطار فيه مدرج وطيارات تقلع وتهبط وبرج مراقبة.',
    type: 'airport',
  },
  {
    id: 'train_station',
    name: 'محطة مترو الرياض 🚇',
    arabicHint: 'محطة المترو',
    x: -612,
    z: 420,
    width: 120,
    depth: 50,
    visitRadius: 70,
    color: '#34d399',
    description: 'محطة مترو الرياض، المترو يوصل ويوقف وتفتح أبوابه.',
    type: 'train_station',
  },
];

// Interactive businesses placed cleanly along sidewalks facing roads
export const BUSINESSES: BusinessDef[] = [
  {
    id: 'page_shawarma',
    name: 'بيت شاورما بيج',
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
    tagline: 'شاورما على الفحم · صاج طازج',
  },
  {
    id: 'careplus_pharmacy',
    name: 'صيدلية كير بلس',
    category: 'pharmacy',
    x: 64,
    z: 32,
    width: 18,
    depth: 14,
    height: 7.2,
    rotation: Math.PI, // South side of Tahlia, facing the street (was in the road!)
    signColor: '#0c2b22',
    signAccent: '#34d399',
    wallColor: '#dde6ea',
    hasInterior: true,
    interiorTheme: 'pharmacy',
    tagline: 'مفتوحة ٢٤ ساعة',
  },
  {
    id: 'apex_garage',
    name: 'قراج أبيكس',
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
    tagline: 'معرض · صبغ · سيارات',
  },
  {
    id: 'diriyah_coffee',
    name: 'قهوة الدرعية',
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
    tagline: 'قهوة عربية وإسبريسو',
  },
  {
    id: 'najd_heritage_kitchen',
    name: 'مطبخ نجد التراثي',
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
    tagline: 'كبسة تقليدية ومجلس',
  },
  {
    id: 'smash_burger',
    name: 'سماش برجر',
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
    tagline: 'برجر واغيو دبل',
  },
  {
    id: 'milano_pizza',
    name: 'بيتزا ميلانو',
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
    tagline: 'بيتزا على الحطب',
  },
  {
    id: 'fresh_market',
    name: 'سوبرماركت الرياض',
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
    tagline: 'بقالة ٢٤ ساعة · كاشير داخل',
  },
  {
    id: 'olaya_apparel',
    name: 'ملابس العليا',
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
    tagline: 'أزياء وخياطة فخمة',
  },
  {
    id: 'al_riyadh_bank',
    name: 'بنك الرياض',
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
    tagline: 'اسحب فلوس · خدمات بنكية',
  },
  {
    id: 'apex_mall',
    name: 'مول أبيكس الفخم',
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
    tagline: 'محلات فخمة ومطاعم',
  },
  {
    id: 'fuelpoint',
    name: 'محطة البنزين',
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
    tagline: 'بنزين ٩٥ و٩٨ · شحن سريع',
  },
  {
    id: 'workshop_west',
    name: 'ورشة التصليح 🔧',
    category: 'workshop',
    x: -54,
    z: 66,
    width: 26,
    depth: 18,
    height: 8,
    rotation: Math.PI,
    signColor: '#7c2d12',
    signAccent: '#fb923c',
    wallColor: '#d6c7b2',
    hasInterior: false,
    tagline: 'تصليح الصدمات · سمكرة ودهان',
  },
  {
    id: 'workshop_east',
    name: 'ورشة الشرق 🔧',
    category: 'workshop',
    x: 116,
    z: 112,
    width: 26,
    depth: 18,
    height: 8,
    rotation: 0,
    signColor: '#7c2d12',
    signAccent: '#fb923c',
    wallColor: '#d6c7b2',
    hasInterior: false,
    tagline: 'تصليح الصدمات · سمكرة ودهان',
  },
  {
    id: 'riyadh_hospital',
    name: 'مستشفى الرياض 🏥',
    category: 'hospital',
    x: 420,
    z: 130,
    width: 30,
    depth: 18,
    height: 12,
    rotation: 0,
    signColor: '#0f3d2e',
    signAccent: '#ef4444',
    wallColor: '#f1f5f9',
    hasInterior: false,
    tagline: 'طوارئ ٢٤ ساعة · علاج فوري',
  },
  {
    id: 'riyadh_police_station',
    name: 'مركز شرطة الرياض 🚔',
    category: 'police_station',
    x: 420,
    z: -130,
    width: 28,
    depth: 18,
    height: 10,
    rotation: Math.PI,
    signColor: '#0a4f38',
    signAccent: '#38bdf8',
    wallColor: '#e2e8f0',
    hasInterior: false,
    tagline: 'دفع المخالفات · خدمات المرور',
  },
];

// Green parks for visual relief, palms & walkways
export const PARKS: Array<{ x: number; z: number; w: number; d: number; name: string }> = [
  { x: -78, z: 92, w: 48, d: 34, name: 'حديقة نخيل العليا' },
  { x: 96, z: 102, w: 44, d: 38, name: 'حدائق الفيصلية' },
  { x: -250, z: 245, w: 92, d: 88, name: 'واحة الملك عبدالله' },
  { x: 245, z: 245, w: 92, d: 88, name: 'حديقة السلام التراثية' },
  { x: 640, z: -640, w: 96, d: 84, name: 'حديقة الشمال الشرقي' },
  { x: -640, z: 640, w: 96, d: 84, name: 'حديقة الجنوب الغربي' },
  { x: 640, z: 640, w: 88, d: 76, name: 'واحة حي البحيرة الكبيرة' },
  { x: -430, z: 640, w: 96, d: 84, name: 'حديقة الجنوب الغربي الكبيرة' },
];

// Small paved vehicle drop-off/service zones connected to roads (cars cannot leave roads/zones onto sidewalks!)
// Luxury parking lots (مواقف): paved, marked bays, gold trim, parked cars.
// Every lot sits fully off the road lanes with a drivable entrance apron.
export const PARKING_LOTS: Array<{ x: number; z: number; w: number; d: number; name: string }> = [
  { x: 84, z: -40, w: 48, d: 32, name: 'مواقف العليا الفاخرة' },
  { x: 256, z: -40, w: 60, d: 34, name: 'مواقف مول أبيكس' },
  { x: -250, z: 190, w: 70, d: 36, name: 'مواقف البوليفارد' },
  { x: 252, z: -190, w: 64, d: 36, name: 'مواقف المملكة أرينا' },
  { x: 612, z: 84, w: 72, d: 42, name: 'مواقف الحي الشرقي الجديد' },
  { x: -612, z: -84, w: 72, d: 42, name: 'مواقف الحي الغربي الجديد' },
  { x: 84, z: 612, w: 72, d: 42, name: 'مواقف الحي الجنوبي الجديد' },
  { x: -84, z: -612, w: 72, d: 42, name: 'مواقف الحي الشمالي الجديد' },
  { x: 832, z: -84, w: 72, d: 44, name: 'مواقف مستودع التوصيل الشرقي' },
  { x: -832, z: 84, w: 72, d: 44, name: 'مواقف الحي الغربي الكبير' },
  { x: 84, z: -832, w: 72, d: 44, name: 'مواقف حي الشمال الكبير' },
  { x: -84, z: 832, w: 72, d: 44, name: 'مواقف حي الجنوب الكبير' },
];


// Drive-in places (workshops, gas station, garage): paved driveway apron from
// the road to a drive-in bay in front of the building, crossing the sidewalk
// on a flush ramp so cars enter by car without mounting the curb.
export const DRIVEWAYS: Array<{
  id: string; businessId: string;
  minX: number; maxX: number; minZ: number; maxZ: number;
  roadX: number; roadZ: number; mouthX: number; mouthZ: number; bayX: number; bayZ: number;
}> = [
  // ورشة التصليح: east-side driveway from King Fahd Road
  { id: 'dw_workshop_west', businessId: 'workshop_west', minX: -41, maxX: -14, minZ: 56.5, maxZ: 75.5, roadX: 0, roadZ: 66, mouthX: -15, mouthZ: 66, bayX: -35, bayZ: 66 },
  // ورشة الشرق: front driveway from South Avenue
  { id: 'dw_workshop_east', businessId: 'workshop_east', minX: 106.5, maxX: 125.5, minZ: 120, maxZ: 151, roadX: 116, roadZ: 160, mouthX: 116, mouthZ: 150, bayX: 116, bayZ: 128 },
  // محطة البنزين: front forecourt from South Avenue
  { id: 'dw_fuelpoint', businessId: 'fuelpoint', minX: -124, maxX: -108, minZ: 121, maxZ: 151, roadX: -116, roadZ: 160, mouthX: -116, mouthZ: 150, bayX: -116, bayZ: 129 },
  // أبيكس قراج: apron from Tahlia Street
  { id: 'dw_apex_garage', businessId: 'apex_garage', minX: -61, maxX: -47, minZ: 14, maxZ: 29, roadX: -54, roadZ: 0, mouthX: -54, mouthZ: 15, bayX: -54, bayZ: 23 },
  // مستشفى الرياض: ambulance apron from South Avenue
  { id: 'dw_hospital', businessId: 'riyadh_hospital', minX: 410, maxX: 430, minZ: 138, maxZ: 152, roadX: 420, roadZ: 160, mouthX: 420, mouthZ: 150, bayX: 420, bayZ: 144 },
  // مركز شرطة الرياض: patrol apron from North Avenue
  { id: 'dw_police', businessId: 'riyadh_police_station', minX: 410, maxX: 430, minZ: -152, maxZ: -138, roadX: 420, roadZ: -160, mouthX: 420, mouthZ: -150, bayX: 420, bayZ: -144 },
];

export const DRIVABLE_ZONES: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [
  ...DRIVEWAYS.map((d) => ({ minX: d.minX, maxX: d.maxX, minZ: d.minZ, maxZ: d.maxZ })),
  { minX: -72, maxX: -17, minZ: 15, maxZ: 30 }, // Apex Garage street apron
  { minX: -134, maxX: -98, minZ: 96, maxZ: 130 }, // FuelPoint gas station apron
  { minX: -130, maxX: -102, minZ: 15, maxZ: 100 }, // FuelPoint entry lane
  { minX: -206, maxX: -160, minZ: 42, maxZ: 66 }, // Boulevard City curbside drop-off lane
  { minX: -222, maxX: -160, minZ: -224, maxZ: -196 }, // KAFD plaza drop-off
  // Parking lots + their entrance aprons to the nearest road
  { minX: 60, maxX: 108, minZ: -56, maxZ: -24 },
  { minX: 17, maxX: 60, minZ: -56, maxZ: -48 },
  { minX: 226, maxX: 286, minZ: -57, maxZ: -23 },
  { minX: 286, maxX: 340, minZ: -46, maxZ: -34 },
  { minX: -285, maxX: -215, minZ: 172, maxZ: 208 },
  { minX: -215, maxX: -160, minZ: 184, maxZ: 196 },
  { minX: 220, maxX: 284, minZ: -208, maxZ: -172 },
  { minX: 284, maxX: 340, minZ: -196, maxZ: -184 },
  { minX: 576, maxX: 648, minZ: 63, maxZ: 105 },
  { minX: 520, maxX: 576, minZ: 78, maxZ: 90 },
  { minX: -648, maxX: -576, minZ: -105, maxZ: -63 },
  { minX: -576, maxX: -520, minZ: -90, maxZ: -78 },
  { minX: 48, maxX: 120, minZ: 591, maxZ: 633 },
  { minX: 78, maxX: 90, minZ: 520, maxZ: 591 },
  { minX: -120, maxX: -48, minZ: -633, maxZ: -591 },
  { minX: -90, maxX: -78, minZ: -591, maxZ: -520 },
  // حي البحيرة street + driveway into the attached home garage
  { minX: 500, maxX: 700, minZ: 394, maxZ: 414 },
  { minX: 616, maxX: 640, minZ: 404, maxZ: 458 },
  // v30 grand-ring parking lots + entrance aprons
  { minX: 796, maxX: 868, minZ: -106, maxZ: -62 },
  { minX: 760, maxX: 796, minZ: -90, maxZ: -78 },
  { minX: -868, maxX: -796, minZ: 62, maxZ: 106 },
  { minX: -796, maxX: -760, minZ: 78, maxZ: 90 },
  { minX: 48, maxX: 120, minZ: -854, maxZ: -810 },
  { minX: 78, maxX: 90, minZ: -810, maxZ: -760 },
  { minX: -120, maxX: -48, minZ: 810, maxZ: 854 },
  { minX: -90, maxX: -78, minZ: 760, maxZ: 810 },
  // Riyadh Airport entrance gatehouse & shaded parking plaza (connected to outer_n at z=-520)
  { minX: -668, maxX: -582, minZ: -568, maxZ: -518 },
];

// Curated company-style fleet: your FULL garage fleet is parked right at your house in حي البحيرة!
export const SPAWN_CARS: Array<{
  vehicleId: string;
  x: number;
  z: number;
  yaw: number;
  color?: string;
}> = [
  // ===== Inside attached home garage (كراج بيتك) =====
  { vehicleId: 'azraq_w16', x: 622.6, z: 447.5, yaw: Math.PI, color: '#1447c8' }, // بوجاتي
  { vehicleId: 'saqr_verde', x: 629.4, z: 447.5, yaw: Math.PI, color: '#57c40e' }, // لامبورغيني
  // ===== Home garage driveway =====
  { vehicleId: 'german_luxury', x: 622.6, z: 423.5, yaw: Math.PI, color: '#15181e' }, // مرسيدس S-Class
  { vehicleId: 'goliath_g', x: 629.4, z: 423.5, yaw: Math.PI, color: '#1b2029' }, // مرسيدس G63
  // ===== Full home street lineup right outside your front door (leaving driveway x:616..636 wide open!) =====
  { vehicleId: 'datsun_pickup', x: 610, z: 405.5, yaw: Math.PI / 2, color: '#b31d25' }, // ددسن كلاسيك
  { vehicleId: 'falcon_gt', x: 600, z: 405.5, yaw: Math.PI / 2, color: '#9aa1a9' }, // بورش 911
  { vehicleId: 'german_sport', x: 590, z: 405.5, yaw: Math.PI / 2, color: '#1d4ed8' }, // بي إم دبليو
  { vehicleId: 'sovereign', x: 579, z: 405.5, yaw: Math.PI / 2, color: '#15181e' }, // رولز رويس
  { vehicleId: 'patrol_titan', x: 568, z: 405.5, yaw: Math.PI / 2, color: '#6c737f' }, // نيسان باترول
  { vehicleId: 'regent_rover', x: 557, z: 405.5, yaw: Math.PI / 2, color: '#0d4f3c' }, // رينج روفر
  { vehicleId: 'riyadh_hauler', x: 641, z: 405.5, yaw: -Math.PI / 2, color: '#9e4c2a' }, // وانيت هايلكس
  { vehicleId: 'dune_cruiser', x: 652, z: 405.5, yaw: -Math.PI / 2, color: '#334155' }, // تويوتا لاندكروزر
  { vehicleId: 'riyadh_sedan', x: 663, z: 405.5, yaw: -Math.PI / 2, color: '#7f1d1d' }, // تويوتا كامري
  // ===== Iconic city cars & police patrol around Riyadh =====
  { vehicleId: 'sovereign', x: 11.8, z: 42, yaw: 0.12, color: '#15181e' },
  { vehicleId: 'german_sport', x: -11.4, z: 32, yaw: 0.08 },
  { vehicleId: 'dune_cruiser', x: -34, z: 10, yaw: Math.PI / 2 },
  { vehicleId: 'goliath_g', x: -11.8, z: -78, yaw: 0 },
  { vehicleId: 'regent_rover', x: 12.2, z: -78, yaw: Math.PI },
  { vehicleId: 'patrol_titan', x: -182, z: 54, yaw: Math.PI / 2 },
  { vehicleId: 'riyadh_hauler', x: -116, z: 112, yaw: Math.PI / 2 },
  { vehicleId: 'datsun_pickup', x: 12.2, z: 8, yaw: Math.PI },
  { vehicleId: 'interceptor', x: -11.4, z: -18, yaw: 0 },
  { vehicleId: 'falcon_gt', x: -64, z: 22, yaw: Math.PI / 2 },
  { vehicleId: 'saqr_verde', x: -44, z: 22, yaw: Math.PI / 2 },
  { vehicleId: 'azraq_w16', x: 11.8, z: -38, yaw: 0 },
  { vehicleId: 'german_luxury', x: 70, z: -50, yaw: Math.PI / 2 },
  { vehicleId: 'riyadh_sedan', x: 84, z: -50, yaw: Math.PI / 2 },
];

// ===== حي البحيرة: purchasable house, attached garage, lake, neighbors =====
export const HOME = {
  x: 600, z: 448, // house center (26 x 18, door on north side)
  doorX: 600, doorZ: 436.5,
  bedX: 590.5, bedZ: 453,
  garageX: 626, garageZ: 448, // attached garage east of the house
  price: 15000,
  name: 'بيت حي البحيرة',
};
export const LAKE = { x: 612, z: 372, rx: 48, rz: 17, name: 'بحيرة الحي' };
// Milk fridge inside سوبرماركت الرياض (world point in front of ثلاجة الحليب)
export const MILK_POINT = { x: 41.5, z: -75.6 }; // aisle in front of ثلاجة الحليب

// سجن الرياض: police jail cell (arrest -> pay bail or escape)
export const JAIL = {
  x: 420, z: -420,
  cellX: 420, cellZ: -424,
  outX: 420, outZ: -398,
  name: 'سجن الرياض',
};

export const PLAYER_SPAWN = {
  x: 600,
  z: 427,
  yaw: Math.PI, // Spawn at the front door of بيت حي البحيرة (outside, camera clear) facing the lake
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

// True if a point is on a traffic surface (road lanes / roundabout ring).
// Pedestrians and bots must never walk or stand there — sidewalks, plazas
// and parks are safe. `margin` widens the road band (curb safety buffer).
export function isOnRoadSurface(x: number, z: number, margin = 0): boolean {
  for (const r of ROADS) {
    const hw = (r.axis === 'z' ? r.width : r.length) * 0.5 + margin;
    const hd = (r.axis === 'z' ? r.length : r.width) * 0.5 + margin;
    if (x >= r.x - hw && x <= r.x + hw && z >= r.z - hd && z <= r.z + hd) {
      return true;
    }
  }
  for (const rb of ROUNDABOUTS) {
    const d = Math.hypot(x - rb.x, z - rb.z);
    // The island centre is safe; the circulating ring is traffic.
    if (d > rb.innerRadius - 1 && d <= rb.outerRadius + margin) return true;
  }
  return false;
}

// Nearest point that is safely off the traffic surface (on a sidewalk).
// Points already safe are returned unchanged. Used to keep every
// pedestrian/bot out of the street: spawns, wander targets, fleeing,
// knockback and waiting at the curb.
export function nearestPedestrianSafePoint(
  x: number,
  z: number,
  clearance = 2.4
): { x: number; z: number } {
  let px = Math.max(-(WORLD_HALF_SIZE - 25), Math.min(WORLD_HALF_SIZE - 25, x));
  let pz = Math.max(-(WORLD_HALF_SIZE - 25), Math.min(WORLD_HALF_SIZE - 25, z));
  // Iteratively push out of each road band through its nearest edge;
  // at intersections this lands on the sidewalk corner.
  for (let iter = 0; iter < 6; iter++) {
    let moved = false;
    for (const r of ROADS) {
      const hw = (r.axis === 'z' ? r.width : r.length) * 0.5;
      const hd = (r.axis === 'z' ? r.length : r.width) * 0.5;
      if (px > r.x - hw && px < r.x + hw && pz > r.z - hd && pz < r.z + hd) {
        // Only push across the road's width, never along its length
        // (pushing along the length could fling someone across the city).
        if (r.axis === 'z') {
          px = px >= r.x ? r.x + hw + clearance : r.x - hw - clearance;
        } else {
          pz = pz >= r.z ? r.z + hd + clearance : r.z - hd - clearance;
        }
        moved = true;
      }
    }
    for (const rb of ROUNDABOUTS) {
      const dx = px - rb.x;
      const dz = pz - rb.z;
      const d = Math.hypot(dx, dz);
      if (d > rb.innerRadius - 1 && d <= rb.outerRadius + clearance) {
        const s = (rb.outerRadius + clearance) / Math.max(d, 0.001);
        px = rb.x + dx * s;
        pz = rb.z + dz * s;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return {
    x: Math.max(-(WORLD_HALF_SIZE - 25), Math.min(WORLD_HALF_SIZE - 25, px)),
    z: Math.max(-(WORLD_HALF_SIZE - 25), Math.min(WORLD_HALF_SIZE - 25, pz)),
  };
}

export function getDistrictName(x: number, z: number): string {
  if (Math.hypot(x - -250, z - -250) < 120) return 'مركز الملك عبدالله المالي';
  if (Math.hypot(x - -250, z - 82) < 125) return 'بوليفارد سيتي';
  if (Math.hypot(x - 252, z - -250) < 125) return 'حي المملكة أرينا';
  if (Math.hypot(x - 88, z - 250) < 105) return 'حي المصمك القديم';
  if (Math.hypot(x - -88, z - 250) < 115) return 'حي المربع التراثي';
  if (Math.hypot(x - 252, z - 82) < 110) return 'حي قصر الحكم';
  if (x > 760) return 'حي الشرق الكبير 📦';
  if (x < -760) return 'حي الغرب الكبير';
  if (z < -760) return 'حي الشمال الكبير';
  if (z > 760) return 'حي الجنوب الكبير';
  if (x > 520 && z > 320 && z < 520) return 'حي البحيرة 🏡';
  if (Math.hypot(x + 560, z + 560) < 170) return 'مطار الرياض ✈️';
  if (Math.hypot(x + 420, z - 420) < 120) return 'محطة القطار 🚆';
  if (Math.hypot(x - 420, z + 420) < 80) return 'سجن الرياض 🚔';
  if (x < 0 && z < 0) return 'العليا الغربية';
  if (x >= 0 && z < 0) return 'العليا الشرقية';
  if (Math.abs(x) < 28) return 'طريق الملك فهد';
  if (Math.abs(z) < 24) return 'شارع التحلية';
  return 'وسط الرياض';
}
