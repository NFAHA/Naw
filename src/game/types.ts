export type GameScreen = 'menu' | 'playing' | 'paused' | 'garage' | 'missions' | 'map' | 'settings' | 'shop' | 'style';

export type CharacterOutfitId = 'crown_black' | 'saudi_thobe' | 'royal_navy' | 'desert_sand' | 'emerald_ksa' | 'crimson_drift' | 'police_uniform';
export type CharacterHatId = 'none' | 'ghutra' | 'shemagh' | 'cap_black' | 'cap_gold' | 'bucket_hat';
export type CharacterHairStyle = 'spiky' | 'short' | 'wavy' | 'buzz';

export interface CharacterStyle {
  outfitId: CharacterOutfitId;
  hatId: CharacterHatId;
  hairStyle: CharacterHairStyle;
  hairColor: string;
}

export type TimeMode = 'auto' | 'day' | 'sunset' | 'night';

export type CameraMode = 'chase' | 'far' | 'hood' | 'cinematic' | 'topdown';

export type SteeringStyle = 'buttons' | 'wheel';

export type WeaponId = 'cane' | 'slipper';

export type GraphicsQuality = 'high' | 'balanced' | 'mobile';

export type VehicleCategory =
  | 'luxury_sedan'
  | 'family_sedan'
  | 'german_sport_sedan'
  | 'german_luxury_sedan'
  | 'truck'
  | 'supercar'
  | 'hypercar_chiron'
  | 'porsche_911'
  | 'sports_car'
  | 'luxury_suv_box'
  | 'luxury_suv_sleek'
  | 'expedition_suv'
  | 'patrol_suv'
  | 'sports_coupe'
  | 'pickup'
  | 'taxi'
  | 'police'
  | 'coupe_911'
  | 'wedge_verde'
  | 'hyper_azraq'
  | 'family_mpv';

export interface VehicleSpec {
  id: string;
  name: string;
  subtitle: string;
  category: VehicleCategory;
  price: number;
  defaultColor: string;
  secondaryColor?: string;
  topSpeed: number; // km/h
  acceleration: number; // 0-100 display score
  handling: number; // 0-100 display score
  physicsAccel: number;
  physicsBrake: number;
  physicsTurn: number;
  physicsGrip: number;
  engineType: 'v12' | 'v8' | 'luxury' | 'suv' | 'electric_hybrid' | 'turbo';
  length: number;
  width: number;
  height: number;
  isLuxuryOrSports: boolean;
  unlockedByDefault?: boolean;
}

export interface PaintSwatch {
  id: string;
  name: string;
  hex: string;
  metalness: number;
  roughness: number;
}

export interface RoadSegment {
  id: string;
  x: number;
  z: number;
  width: number;
  length: number;
  axis: 'x' | 'z'; // direction of travel
  isHighway?: boolean;
  lanes: number;
}

export interface RoundaboutDef {
  id: string;
  name: string;
  x: number;
  z: number;
  outerRadius: number;
  innerRadius: number;
}

export interface LandmarkDef {
  id: string;
  name: string;
  arabicHint: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  visitRadius: number;
  color: string;
  description: string;
  type:
    | 'kingdom_centre'
    | 'al_faisaliah'
    | 'kafd'
    | 'boulevard'
    | 'kingdom_arena'
    | 'masmak'
    | 'national_museum'
    | 'grand_mosque'
    | 'airport'
    | 'train_station';
}

export interface BusinessDef {
  id: string;
  name: string;
  category:
    | 'shawarma'
    | 'saudi_restaurant'
    | 'coffee'
    | 'burger'
    | 'pizza'
    | 'supermarket'
    | 'clothing'
    | 'pharmacy'
    | 'bank'
    | 'mall'
    | 'gas_station'
    | 'garage'
    | 'workshop'
    | 'hospital'
    | 'police_station';
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotation: number; // radians, doorway faces local +Z
  signColor: string;
  signAccent: string;
  wallColor: string;
  hasInterior: boolean;
  interiorTheme?: 'shawarma' | 'coffee' | 'saudi' | 'garage' | 'bank' | 'grocery' | 'pharmacy' | 'modern';
  tagline: string;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  isBuilding?: boolean;
  /** Blocks vehicles only (doorways): player walks in, car never can. */
  vehicleOnly?: boolean;
}

export interface ColliderCircle {
  x: number;
  z: number;
  r: number;
  maxY?: number;
}

export interface InteriorTaskDef {
  businessName: string;
  kind: 'equation' | 'talk' | 'find';
  promptLabel: string;
  question: string;
  choices: string[];
  correctIndex: number;
  successText: string;
  /** Harder second stage: must also be answered to finish the task. */
  stage2?: { question: string; choices: string[]; correctIndex: number };
}

export interface MissionDef {
  id: string;
  title: string;
  description: string;
  targetName: string;
  targetX: number;
  targetZ: number;
  targetRadius: number;
  reward: number;
  requireVehicleLuxury?: boolean;
  requireVehicle?: boolean;
  chapter?: string;
  jobType?: 'story' | 'delivery' | 'taxi' | 'job';
  storyText?: string;
  requireNight?: boolean;
  requireOnFoot?: boolean;
  requireInsideBusiness?: string;
  requireAction?: 'bank_visit' | 'rob_store' | 'escape_heat' | 'take_milk' | 'buy_house' | 'sleep_home';
  interiorTask?: InteriorTaskDef;
}

export interface RadioStation {
  id: string;
  name: string;
  genre: string;
  origin: string;
  bpm: number;
  scale: string;
  description: string;
  accentColor: string;
  freqLabel: string;
}

export interface RadioState {
  poweredOn: boolean;
  isPlaying: boolean;
  stationIndex: number;
  volume: number; // 0..1
  trackElapsed: number;
  isOpen: boolean;
}

export interface AudioSettings {
  masterVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
  radioVolume: number;
}

export interface GameSettings {
  timeMode: TimeMode;
  manualHour: number; // 0..24
  graphicsQuality: GraphicsQuality;
  steeringStyle: SteeringStyle;
  showTouchControls: boolean;
  invertStickY: boolean; // عكس عصا يد التحكم (قدام/ورا)
  padSensitivity: number; // حساسية يد سوني 0.5..1.5
  showWeapon: boolean; // إظهار الخيزرانة/الشبشب وزر اضرب
  showHud: boolean; // إظهار الواجهة أثناء اللعب (إخفاء الواجهة = false)
  audio: AudioSettings;
}

export type CityId = 'riyadh' | 'jeddah' | 'dubai' | 'kuwait';

export interface InteractPrompt {
  type: 'vehicle' | 'door' | 'garage' | 'business_exit' | 'fuel' | 'rob_store' | 'bank_action' | 'repair' | 'interior_task' | 'take_milk' | 'buy_house' | 'sleep_bed' | 'neighbor' | 'airport_gate' | 'city_shop' | 'hospital_heal' | 'police_fines' | 'ride_friend';
  label: string;
  sublabel?: string;
  targetId: string;
}

export interface ChatBubble {
  id: string;
  fromName: string;
  text: string;
  time: number;
  isSelf?: boolean;
}

export interface NotificationToast {
  id: number;
  title: string;
  subtitle?: string;
  amount?: number;
  tone: 'gold' | 'info' | 'success';
}

export interface WaypointTarget {
  id: string;
  name: string;
  x: number;
  z: number;
  kind: 'mission' | 'custom';
}

/** Last place the player stood/drove, restored on the next visit. */
export interface SavedPlayerPosition {
  city: CityId;
  x: number;
  z: number;
  yaw: number;
  /** Vehicle spec id if the player left while driving, else null. */
  drivingVehicleId: string | null;
}

export interface SaveData {
  coins: number;
  level: number;
  xp: number;
  ownedUpgrades: string[];
  unlockedVehicles: string[];
  selectedVehicleId: string;
  vehicleColors: Record<string, string>;
  vehicleDamage?: Record<string, number>; // 0..100 per vehicle
  vehicleFuel?: Record<string, number>; // 0..100 per vehicle
  trafficFines?: number; // accumulated unpaid fines in coins
  completedMissions: string[];
  ownedHouse?: boolean; // اشترى بيت حي البحيرة
  username?: string; // اسم المستخدم — mirrored to the legacy name key too
  playerPosition?: SavedPlayerPosition | null; // آخر موقع، يرجع له عند الدخول
  savedAt?: number; // epoch ms of the last write (diagnostics)
  characterStyle: CharacterStyle;
  settings: GameSettings;
}

export interface HudSnapshot {
  screen: GameScreen;
  coins: number;
  level: number;
  xp: number;
  xpNextLevel: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  isDriving: boolean;
  currentVehicleId: string | null;
  currentVehicleName: string;
  speedKmh: number;
  gear: string;
  rpmRatio: number; // 0..1
  headlightsOn: boolean;
  hourOfDay: number;
  timeMode: TimeMode;
  cameraMode: CameraMode;
  insideBusinessName: string | null;
  interactPrompt: InteractPrompt | null;
  activeMission: MissionDef | null;
  activeMissionDistance: number;
  completedMissions: string[];
  waypoint: WaypointTarget | null;
  wantedLevel: number;
  jailed: boolean;
  bailCost: number;
  arrestProgress: number; // 0..1 police catching you
  playerHp: number;
  vehicleDamage: number; // 0..100 for current/selected car
  fuel: number; // 0..100 for current/selected car
  trafficFines: number; // unpaid traffic fines in coins
  weatherLabel: string;
  ridingWithName: string | null;
  chatMessages: ChatBubble[];
  weapon: WeaponId;
  weaponVisible: boolean;
  ownedHouse: boolean;
  hitCount: number;
  wantedTimer: number;
  nearestPoliceDist?: number;
  bustProgress?: number; // 0..1 when police are close & player stopped
  bustedBanner?: boolean;
  bankCooldown?: number;
  storeRobbedCooldown: number;
  radio: RadioState;
  fpsEstimate: number;
  districtName: string;
  toast: NotificationToast | null;
  missionCompleteCard: { title: string; reward: number; xp: number } | null;
  onlineStatus: 'connecting' | 'online' | 'offline';
  onlineCount: number;
  onlineNames: string[];
  playerName: string;
  roomCode: string | null;
  puzzle: { title: string; question: string; choices: string[] } | null;
  gamepad: { connected: boolean; name: string };
  voice: {
    status: 'off' | 'joining' | 'on' | 'error';
    muted: boolean;
    talkingNames: string[];
    peerCount: number;
    error: string;
  };
  currentCity: CityId;
  flightMenuOpen: boolean;
  flightState: {
    active: boolean;
    from: CityId;
    to: CityId;
    progress: number;
    phase: 'takeoff' | 'cruise' | 'landing';
  } | null;
}

export interface TouchInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (positive = forward)
  sprint: boolean;
  jump: boolean;
  steer: number; // -1 (left) .. 1 (right)
  throttle: boolean;
  brake: boolean;
  reverse: boolean;
  handbrake: boolean;
  nitro: boolean;
}
