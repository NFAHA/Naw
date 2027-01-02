import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AudioEngine } from './audio';
import { createBots, BotsSystem } from './bots';
import { buildRiyadhCity, CityBuildResult } from './cityBuilder';
import { MISSIONS } from './missions';
import {
  ChatMsg,
  MultiplayerClient,
  OnlineStatus,
  PlayerStateMsg,
  generateRoomCode,
  normalizeRoomCode,
} from './multiplayer';
import { reportVisitorName } from './visitors';
import { computeNavRoute, entrancePoint, GroundNavLine } from './navigation';
import { buildPlayerCharacter, PlayerCharacter } from './player';
import { createSkySystem, SkySystem } from './sky';
import { cleanSavedUsername, loadSave, persistSave, requestPersistentStorage } from './storage';
import { createProceduralTextures, TextureBundle } from './textures';
import { createCityLife, CityLifeSystem } from './traffic';
import {
  CameraMode,
  CharacterStyle,
  ChatBubble,
  GameScreen,
  CityId,
  GameSettings,
  HudSnapshot,
  InteractPrompt,
  NotificationToast,
  SaveData,
  TimeMode,
  TouchInputState,
  VehicleSpec,
  WaypointTarget,
  WeaponId,
} from './types';
import { buildVehicleModel, VehicleVisual } from './vehicles';
import { VoiceChat } from './voice';
import { createWeatherSystem, WeatherSystem, WEATHER_LABELS } from './weather';
import { getVehicleSpec, VEHICLE_SPECS } from './vehicleSpecs';
import { BUSINESSES, getDistrictName, HOME, isOnDrivableSurface, JAIL, MILK_POINT, PLAYER_SPAWN, ROADS, SPAWN_CARS, WORLD_HALF_SIZE } from './worldData';
import { buildFlightJet, buildOtherCities, CITIES, OtherCitiesSystem } from './otherCities';

interface LiveVehicle {
  uid: number;
  spec: VehicleSpec;
  visual: VehicleVisual;
  city: CityId;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  speed: number; // forward signed m/s
  steerAngle: number;
  wheelSpin: number;
  paintHex: string;
  doorOpenTarget: number;
  doorOpenCurrent: number;
  doorAutoCloseAt: number;
  suspPitch: number;
  suspRoll: number;
  prevSpeed: number;
}

const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _tempDir = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: HudSnapshot) => void;

  private isSoftwareGl = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: TextureBundle;
  private sky!: SkySystem;
  private city!: CityBuildResult;
  private cityLife!: CityLifeSystem;
  private bots!: BotsSystem;
  private player!: PlayerCharacter;
  private ownNameSprite: THREE.Sprite | null = null;
  private ownNameTex: THREE.CanvasTexture | null = null;
  private vehicles: LiveVehicle[] = [];
  private beaconGroup!: THREE.Group;
  private beaconRing!: THREE.Mesh;
  private navLine!: GroundNavLine;
  private weather!: WeatherSystem;
  private audio!: AudioEngine;

  // Game state
  private save: SaveData;
  private screen: GameScreen = 'menu';
  private cameraMode: CameraMode = 'chase';
  private hourOfDay = 15.5;
  private headlightsManual = false;
  private headlightSpot: THREE.SpotLight | null = null;
  private interiorLight: THREE.PointLight | null = null;
  private nightFactor = 0;

  // Player state
  private playerX = PLAYER_SPAWN.x;
  private playerY = 0;
  private playerZ = PLAYER_SPAWN.z;
  private playerVy = 0;
  private playerYaw = PLAYER_SPAWN.yaw;
  private isGrounded = true;
  private activeVehicle: LiveVehicle | null = null;
  private insideBusinessName: string | null = null;

  // Waypoint, missions & wanted heat
  private customWaypoint: WaypointTarget | null = null;
  private currentToast: NotificationToast | null = null;
  private toastTimer = 0;
  private toastCounter = 0;
  private wantedLevel = 0; // stars 0..5
  private wantedTimer = 0; // seconds until heat starts decaying (display)
  private crimePoints = 0;
  private lastCrimeAt = -100;
  private crimeDecayAccum = 0;
  private weapon: WeaponId = 'cane';
  private neighbors: Array<{
    name: string; phrase: string; char: PlayerCharacter;
    x: number; z: number; yaw: number; tx: number; tz: number; wait: number; greetCd: number;
  }> = [];
  private hitCount = 0;
  private lastSwingAt = -10;
  private policeVehicles: LiveVehicle[] = [];
  private vehicleUidSeq = 0;
  private officers: Array<{ char: PlayerCharacter; x: number; z: number; yaw: number; hx: number; hz: number; phase: number }> = [];
  private copRoute: Array<{ x: number; z: number }> = [];
  private copRouteTimer = 0;
  private damageToastedAt = -1;
  private displaySpeedKmh = 0;
  private displayMissionDist = -1;
  private displayMissionId: string | null = null;
  private lastDistElapsed = 0;
  private playerHp = 100;
  private lastHurtAt = -100;
  private knockVx = 0;
  private knockVz = 0;
  private stuckTimer = 0;
  private ramCrimeCooldown = 0;
  private crashCooldown = 0;
  private camShake = 0;
  private jailed = false;
  private bailCost = 0;
  private arrestTimer = 0;
  private sparkPoints: THREE.Points | null = null;
  private sparkVel: Float32Array | null = null;
  private sparkLife = 0;
  private swingSeq = 0;

  // Online multiplayer (free public broker, see multiplayer.ts)
  private mp: MultiplayerClient | null = null;
  private voice: VoiceChat | null = null;
  private onlineStatus: OnlineStatus = 'offline';
  private autosaveTimer: number | null = null;
  private handleSaveOnHideBound: ((event?: Event) => void) | null = null;
  private remotePlayers = new Map<string, {
    char: PlayerCharacter;
    nameSprite: THREE.Sprite;
    nameTex: THREE.CanvasTexture;
    car: VehicleVisual | null;
    carKey: string;
    state: PlayerStateMsg;
    lastSeen: number;
    speedEst: number;
  }>();
  private mpPublishAccum = 0;
  private ridingWithId: string | null = null;
  private chatMessages: ChatBubble[] = [];
  private fineCooldown = 0;
  private lowFuelWarned = false;
  private fuelSaveAccum = 0;
  private currentRainIntensity = 0;
  private currentWeatherLabel = 'الجو صافي ☀️';
  private storeRobbedCooldown = 0;
  private bankWithdrawn = false;
  private missionCompleteCard: { title: string; reward: number; xp: number } | null = null;
  private puzzleOpen = false;
  private puzzleStage = 0;
  // Multi-city airport flight system (الرياض ↔ جدة ↔ دبي ↔ الكويت)
  private otherCities!: OtherCitiesSystem;
  private currentCity: CityId = 'riyadh';
  private flightMenuOpen = false;
  private cityBankCooldown = 0;
  private flightJet!: THREE.Group;
  private flightState: {
    active: boolean;
    from: CityId;
    to: CityId;
    elapsed: number;
    duration: number;
    swapped: boolean;
  } | null = null;
  // PlayStation / gamepad state
  private padConnected = false;
  private padName = '';
  private padPrevButtons: boolean[] = [];
  private padSteer = 0;
  private padThrottle = 0;
  private padBrake = 0;
  private padMoveX = 0;
  private padMoveY = 0;
  private padSprint = false;

  // Camera orbit & zoom
  private camYawOffset = 0;
  private walkCamYaw = PLAYER_SPAWN.yaw; // Decoupled from playerYaw so walking never spins the camera!
  private camPitch = 0.24;
  private camDistance = 10.5;
  private garageOrbitAngle = 0.7;
  private styleOrbitAngle = 0.35;
  private timeSinceDrag = 10;

  // Inputs
  private keys: Record<string, boolean> = {};
  public touchInput: TouchInputState = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jump: false,
    steer: 0,
    throttle: false,
    brake: false,
    reverse: false,
    handbrake: false,
    nitro: false,
  };
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Loop tracking
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private snapshotAccum = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fpsEstimate = 60;
  private interactPrompt: InteractPrompt | null = null;

  private baseFov = 62;
  private resizeTimer = 0;

  // Bound listeners
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleWheelBound: (e: WheelEvent) => void;
  private handleContextLostBound: (e: Event) => void;
  private handleContextRestoredBound: () => void;

  constructor(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.save = loadSave();
    this.hourOfDay = this.save.settings.manualHour;
    // Permanent progress: return to the exact city/spot (and car) the
    // player left from, instead of always spawning at the house.
    const savedPos = this.save.playerPosition;
    if (savedPos) {
      const meta = CITIES[savedPos.city];
      const inCity =
        Math.abs(savedPos.x - meta.centerX) <= meta.halfSize &&
        Math.abs(savedPos.z - meta.centerZ) <= meta.halfSize;
      if (inCity) {
        this.currentCity = savedPos.city;
        this.playerX = savedPos.x;
        this.playerZ = savedPos.z;
        this.playerYaw = savedPos.yaw;
        this.walkCamYaw = savedPos.yaw;
      } else {
        this.save.playerPosition = null;
      }
    }
    this.audio = new AudioEngine(this.save.settings.audio);

    this.handleResizeBound = this.handleResize.bind(this);
    this.handleKeyDownBound = this.handleKeyDown.bind(this);
    this.handleKeyUpBound = this.handleKeyUp.bind(this);
    this.handleWheelBound = this.handleWheel.bind(this);
    this.handleContextLostBound = (e: Event) => e.preventDefault();
    this.handleContextRestoredBound = () => this.renderer.resetState();

    this.initScene();
    this.applyCityVisibility(this.currentCity);
    // Clamp spawn cleanly inside the active city bounds and ground level,
    // then put the player back in their car if they left while driving.
    {
      const drivingId = this.save.playerPosition?.drivingVehicleId ?? null;
      const restoreCar =
        drivingId && this.save.unlockedVehicles.includes(drivingId)
          ? this.vehicles.find((v) => v.spec.id === drivingId && v.city === this.currentCity) ??
            this.vehicles.find((v) => v.spec.id === drivingId)
          : undefined;
      const safeSpawn = this.resolveCollisions(
        this.playerX,
        this.playerZ,
        restoreCar ? restoreCar.spec.width * 0.55 : 0.55,
        !!restoreCar
      );
      this.playerX = safeSpawn.x;
      this.playerZ = safeSpawn.z;
      this.playerY = 0;
      this.playerVy = 0;
      this.isGrounded = true;
      if (restoreCar) {
        restoreCar.city = this.currentCity;
        restoreCar.x = safeSpawn.x;
        restoreCar.z = safeSpawn.z;
        restoreCar.yaw = this.playerYaw;
        restoreCar.speed = 0;
        restoreCar.vx = 0;
        restoreCar.vz = 0;
        restoreCar.visual.root.visible = true;
        restoreCar.visual.root.position.set(safeSpawn.x, this.currentCity === 'riyadh' ? 0.11 : 0.04, safeSpawn.z);
        restoreCar.visual.root.rotation.y = this.playerYaw;
        this.enterVehicle(restoreCar);
      } else {
        this.player.root.position.set(this.playerX, 0, this.playerZ);
        this.player.root.rotation.y = this.playerYaw;
      }
    }
    this.initMultiplayer();
    if (this.mp && cleanSavedUsername(this.mp.name).length >= 2) {
      this.save.username = cleanSavedUsername(this.mp.name);
    }
    // Per-player progress (money, cars, house, missions, position,
    // username, style) lives only in this device's localStorage;
    // multiplayer never writes another player's save. Autosave every
    // 2s and whenever the tab is hidden/closed so leaving mid-drive
    // still keeps everything, and ask the browser not to evict it.
    requestPersistentStorage();
    this.persistProgress();
    this.autosaveTimer = window.setInterval(() => this.persistProgress(), 2000);
    this.handleSaveOnHideBound = (event?: Event) => {
      if (event?.type !== 'visibilitychange' || document.visibilityState === 'hidden') {
        this.persistProgress();
      }
    };
    document.addEventListener('visibilitychange', this.handleSaveOnHideBound);
    window.addEventListener('pagehide', this.handleSaveOnHideBound);
    window.addEventListener('beforeunload', this.handleSaveOnHideBound);
    this.bindEvents();
    this.lastTime = performance.now();
    this.pushSnapshot();
    this.tick();
  }

  /**
   * Capture the live progress (position/city/car + username) into the
   * save and write it to this device. Money, cars, house and missions
   * already live on this.save, so every write keeps the whole profile.
   * Position is not captured mid-flight, in jail, or while riding with
   * a friend — those keep the last normal spot (flights pre-save the
   * destination arrival in flyToCity).
   */
  private persistProgress(): void {
    if (!this.flightState?.active && !this.jailed && !this.ridingWithId) {
      this.save.playerPosition = {
        city: this.currentCity,
        x: Math.round(this.playerX * 100) / 100,
        z: Math.round(this.playerZ * 100) / 100,
        yaw: this.activeVehicle ? this.activeVehicle.yaw : this.playerYaw,
        drivingVehicleId: this.activeVehicle ? this.activeVehicle.spec.id : null,
      };
    }
    const name = cleanSavedUsername(this.mp?.name ?? this.save.username);
    if (name.length >= 2) this.save.username = name;
    persistSave(this.save);
  }

  private initScene(): void {
    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    // v29.33 strong grade: visibly richer colour/contrast like the new game
    this.renderer.domElement.style.filter = 'saturate(1.18) contrast(1.12) brightness(1.01)';
    this.applyQualityPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.save.settings.graphicsQuality !== 'mobile';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Studio environment reflection map for rich car clearcoat & skyscraper glass
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      // Keep IBL as reflection fill only — strong sun + sky do the lighting,
      // so facades keep depth instead of flattening to a washed-out white.
      this.scene.environmentIntensity = 0.9;
      pmrem.dispose();
    } catch {
      // Fallback safely on restricted WebGL devices without failing game boot
    }

    const aspect = (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight);
    this.baseFov = GameEngine.fovForAspect(aspect);
    this.camera = new THREE.PerspectiveCamera(this.baseFov, aspect, 0.6, 3600);

    // Zero-404 procedural texture library
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(Math.min(16, maxAniso));

    // Sky & lighting rig
    this.sky = createSkySystem(this.scene, this.isSoftwareGl);

    // Build sprawling Riyadh city & landmarks
    this.city = buildRiyadhCity(this.scene, this.textures, this.isSoftwareGl);
    this.weather = createWeatherSystem(this.scene, this.city.roadMats);

    // Build destination cities (جدة، دبي، الكويت) + widebody passenger jet for live flights
    this.otherCities = buildOtherCities(this.scene, this.isSoftwareGl, this.textures.contactShadow, this.textures.riyadhPlate);
    this.flightJet = buildFlightJet('#0e7490');
    this.flightJet.visible = false;
    this.scene.add(this.flightJet);

    // Traffic & pedestrians
    this.cityLife = createCityLife(this.scene, this.isSoftwareGl);

    // «بوتات»: wandering people, one suddenly shouts and attacks now and then
    this.bots = createBots(this.scene, this.isSoftwareGl);

    // Spawn all parked/showcase cars around Riyadh
    for (const sc of SPAWN_CARS) {
      const spec = getVehicleSpec(sc.vehicleId);
      const color = sc.color ?? this.save.vehicleColors[spec.id] ?? spec.defaultColor;
      this.spawnVehicle(spec, sc.x, sc.z, sc.yaw, color, 'riyadh');
    }
    // Spawn waiting arrival cars in Jeddah, Dubai & Kuwait
    for (const cityId of ['jeddah', 'dubai', 'kuwait'] as const) {
      for (const sc of CITIES[cityId].parkedCars) {
        const spec = getVehicleSpec(sc.vehicleId);
        const color = sc.color ?? this.save.vehicleColors[spec.id] ?? spec.defaultColor;
        const v = this.spawnVehicle(spec, sc.x, sc.z, sc.yaw, color, cityId);
        v.visual.root.visible = false;
      }
    }

    // Player character with customizable outfits, hats & hair!
    this.player = buildPlayerCharacter(this.textures.contactShadow, this.textures.crownBack);
    this.player.applyStyle(this.save.characterStyle);
    this.player.setWeapon(this.save.settings.showWeapon ? this.weapon : null);
    this.initNeighbors();
    this.initOfficers();
    this.player.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.player.root.rotation.y = this.playerYaw;
    this.scene.add(this.player.root);
    this.refreshOwnNameSprite();

    // 3D Glowing Waypoint / Mission Beacon
    this.beaconGroup = new THREE.Group();
    this.beaconRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.5, 0.42, 10, 32),
      new THREE.MeshBasicMaterial({ color: '#f5b041', transparent: true, opacity: 0.88 })
    );
    this.beaconRing.rotation.x = Math.PI / 2;
    this.beaconRing.position.y = 0.55;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 3.2, 110, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#f5b041',
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    pillar.position.y = 55;
    this.beaconGroup.add(this.beaconRing, pillar);
    this.scene.add(this.beaconGroup);

    // Forza-style glowing arrow line on the ground to the destination
    this.navLine = new GroundNavLine();
    this.scene.add(this.navLine.group);

    // Set initial hero boulevard camera framing Kingdom Centre, Al Faisaliah, Saudi Flag, White Sovereign & Page Shawarma House
    this.camera.position.set(18.6, 3.1, 60.5);
    this.camera.lookAt(14, 7.2, -32);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private applyQualityPixelRatio(): void {
    const q = this.save.settings.graphicsQuality;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
    } else if (q === 'mobile') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    } else if (q === 'balanced') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    }
  }

  private spawnVehicle(spec: VehicleSpec, x: number, z: number, yaw: number, paintHex: string, city: CityId = this.currentCity): LiveVehicle {
    const visual = buildVehicleModel(spec, paintHex, this.textures.contactShadow, this.isSoftwareGl, this.textures.riyadhPlate);
    visual.setDamage((this.save.vehicleDamage?.[spec.id] ?? 0) / 100);
    visual.root.position.set(x, city === 'riyadh' ? 0.11 : 0.04, z);
    visual.root.rotation.y = yaw;
    visual.root.visible = city === this.currentCity;
    this.scene.add(visual.root);
    const v: LiveVehicle = {
      uid: ++this.vehicleUidSeq,
      spec,
      visual,
      city,
      x,
      z,
      yaw,
      vx: 0,
      vz: 0,
      speed: 0,
      steerAngle: 0,
      wheelSpin: 0,
      paintHex,
      doorOpenTarget: 0,
      doorOpenCurrent: 0,
      doorAutoCloseAt: 0,
      suspPitch: 0,
      suspRoll: 0,
      prevSpeed: 0,
    };
    this.vehicles.push(v);
    return v;
  }

  /** Vertical FOV by aspect: wide landscape needs less, or the view looks stretched. */
  private static fovForAspect(aspect: number): number {
    if (aspect >= 1.7) return 54;
    if (aspect >= 1.3) return 58;
    if (aspect >= 1) return 62;
    return 68;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('orientationchange', this.handleResizeBound);
    window.visualViewport?.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.addEventListener('wheel', this.handleWheelBound, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);
  }

  private handleResize(): void {
    if (!this.camera || !this.renderer) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.baseFov = GameEngine.fovForAspect(this.camera.aspect);
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyQualityPixelRatio();
    // Safari settles its chrome a moment after rotation — resize once more.
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => {
      const w2 = this.container.clientWidth || window.innerWidth;
      const h2 = Math.max(1, this.container.clientHeight || window.innerHeight);
      if (w2 === w && h2 === h) return;
      this.camera.aspect = w2 / h2;
      this.baseFov = GameEngine.fovForAspect(this.camera.aspect);
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w2, h2);
    }, 350);
  }

  private handleWheel(e: WheelEvent): void {
    if (this.screen !== 'playing' && this.screen !== 'garage') return;
    this.camDistance = THREE.MathUtils.clamp(this.camDistance + e.deltaY * 0.01, 5.2, 22);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.audio.unlock();
    const code = e.code;
    this.keys[code] = true;

    if (this.screen === 'playing') {
      if (code === 'KeyE' || code === 'KeyF') {
        this.triggerInteract();
      } else if (code === 'KeyR' && this.activeVehicle) {
        this.audio.setRadioOpen(!this.audio.radioState.isOpen);
        this.pushSnapshot();
      } else if (code === 'KeyR') {
        this.respawnPlayer();
      } else if (code === 'KeyC') {
        this.cycleCameraMode();
      } else if (code === 'KeyV') {
        this.recenterCamera();
      } else if (code === 'KeyL') {
        this.toggleHeadlights();
      } else if (code === 'KeyH' && this.activeVehicle) {
        this.audio.playHorn();
      } else if (code === 'KeyH' || code === 'Digit3') {
        this.toggleWeaponVisible();
      } else if (code === 'Digit1') {
        this.selectWeapon('cane');
      } else if (code === 'Digit2') {
        this.selectWeapon('slipper');
      } else if (code === 'KeyX') {
        this.swingWeapon();
      } else if (code === 'KeyT') {
        this.summonCar();
      } else if (code === 'KeyM') {
        this.setScreen('map');
      } else if (code === 'KeyG') {
        this.setScreen('garage');
      } else if (code === 'KeyO') {
        this.toggleDoors();
      } else if (code === 'Escape' || code === 'KeyP') {
        this.setScreen('paused');
      } else if (code === 'BracketRight' && this.activeVehicle) {
        this.audio.nextStation();
        this.pushSnapshot();
      } else if (code === 'BracketLeft' && this.activeVehicle) {
        this.audio.prevStation();
        this.pushSnapshot();
      }
    } else if (code === 'Escape' && this.screen !== 'menu') {
      this.setScreen('playing');
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys[e.code] = false;
  }

  // ---------- Online multiplayer ----------
  private initMultiplayer(): void {
    this.mp = new MultiplayerClient({
      onStatus: (status) => {
        this.onlineStatus = status;
        if (status === 'online') {
          this.publishOnlineState();
          this.voice?.announce();
        }
        this.pushSnapshot();
      },
      onPeerState: (state) => this.upsertRemotePlayer(state),
      onPeerLeave: (id) => {
        this.voice?.peerLeft(id);
        this.removeRemotePlayer(id);
      },
      onSignal: (fromId, fromName, data) => {
        void this.voice?.handleSignal(fromId, fromName, data);
      },
      onHit: (hit) => {
        this.showToast(
          hit.weapon === 'cane' ? 'انضربت بالخيزرانة! 🎋' : 'انضربت بالشبشب! 🩴',
          `${hit.fromName} ضربك`,
          'info'
        );
        this.pushSnapshot();
      },
      onChat: (chat: ChatMsg) => {
        this.chatMessages = [
          ...this.chatMessages.slice(-24),
          { id: chat.id, fromName: chat.fromName, text: chat.text, time: Date.now() },
        ];
        this.pushSnapshot();
      },
    });
    this.voice = new VoiceChat(
      this.mp.id,
      (to, data) => this.mp?.publishSignal(to, data),
      () => this.pushSnapshot()
    );
    this.mp.connect();
    this.refreshOwnNameSprite();
  }

  /** Party voice: join (asks mic permission) or leave if already in. */
  public toggleVoice(): void {
    if (!this.voice) return;
    if (this.voice.status === 'on' || this.voice.status === 'joining') {
      this.voice.leave();
      this.showToast('طلعت من الصوت 🔇', 'المايك طفى', 'info');
    } else {
      void this.voice.join().then(() => {
        if (this.voice?.status === 'on') {
          this.showToast('دخلت الصوت 🎙️', 'أخوياك بالغرفة يسمعونك وتسمعهم', 'success');
        }
        this.pushSnapshot();
      });
    }
    this.pushSnapshot();
  }

  public toggleVoiceMute(): void {
    this.voice?.resumeAudio();
    this.voice?.toggleMute();
    this.pushSnapshot();
  }

  /** Create a private room and return its 6-character code to share. */
  public createRoom(): string {
    const code = generateRoomCode();
    this.voice?.roomChanged();
    this.mp?.setRoom(code);
    this.showToast('سويت غرفة خاصة 🏠', `الكود: ${code} — ارسله لأخوياك`, 'info');
    this.pushSnapshot();
    return code;
  }

  /** Join a private room by code. Returns false if the code shape is wrong. */
  public joinRoom(rawCode: string): boolean {
    const code = normalizeRoomCode(rawCode);
    if (!code) return false;
    this.voice?.roomChanged();
    this.mp?.setRoom(code);
    this.showToast('دخلت الغرفة 🏠', `كود الغرفة: ${code}`, 'info');
    this.pushSnapshot();
    return true;
  }

  /** Leave the private room and go back to the public quick-join room. */
  public leaveRoom(): void {
    this.voice?.roomChanged();
    this.mp?.setRoom(null);
    this.showToast('رجعت للعب العام 🌍', 'كل اللي بدون كود يلعبون هنا', 'info');
    this.pushSnapshot();
  }

  public sendChatMessage(rawText: string): boolean {
    if (!this.mp) return false;
    const sent = this.mp.publishChat(rawText);
    if (!sent) return false;
    this.chatMessages = [
      ...this.chatMessages.slice(-24),
      { id: sent.id, fromName: sent.fromName, text: sent.text, time: Date.now(), isSelf: true },
    ];
    this.audio.playButtonClick();
    this.pushSnapshot();
    return true;
  }

  private exitRideAlong(): void {
    if (!this.ridingWithId) return;
    const rp = this.remotePlayers.get(this.ridingWithId);
    this.ridingWithId = null;
    this.player.root.visible = true;
    this.player.setSeatedScale(1);
    const baseX = rp ? rp.char.root.position.x + Math.cos(rp.char.root.rotation.y) * 2.6 : this.playerX + 2.4;
    const baseZ = rp ? rp.char.root.position.z - Math.sin(rp.char.root.rotation.y) * 2.6 : this.playerZ;
    const safe = this.resolveCollisions(baseX, baseZ, 0.55, false);
    this.playerX = safe.x;
    this.playerZ = safe.z;
    this.playerY = 0;
    this.playerVy = 0;
    this.isGrounded = true;
    this.player.root.position.set(safe.x, 0, safe.z);
    this.audio.playDoorSound(false);
    this.showToast('نزلت من السيارة 🚪', 'تقدر تكمل مشي أو تسوق سيارتك', 'info');
    this.pushSnapshot();
  }

  private fuelOf(id: string): number {
    const val = this.save.vehicleFuel?.[id];
    return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : 100;
  }

  private refuelVehicle(id: string, quiet = false): void {
    if (!this.save.vehicleFuel) this.save.vehicleFuel = {};
    const cur = this.fuelOf(id);
    if (cur >= 99 && !quiet) {
      this.showToast('التانكي فل ⛽', 'سيارتك ما تحتاج بنزين الحين', 'info');
      return;
    }
    const cost = Math.min(this.save.coins, Math.round((100 - cur) * 2.2));
    if (cost > 0) this.save.coins -= cost;
    this.save.vehicleFuel[id] = 100;
    this.lowFuelWarned = false;
    this.persistProgress();
    if (!quiet) {
      this.audio.playMissionComplete();
      this.showToast('عبّيت التانكي فل ⛽', cost > 0 ? `تم الخصم ${cost} عملة` : 'تعبئة مجانية للطوارئ', 'success');
    }
    this.pushSnapshot();
  }

  public setPlayerName(name: string): void {
    this.mp?.setName(name);
    const clean = cleanSavedUsername(name);
    if (clean.length >= 2) this.save.username = clean;
    this.persistProgress();
    this.refreshOwnNameSprite();
    reportVisitorName(name);
    this.publishOnlineState();
    this.pushSnapshot();
  }

  private publishOnlineState(): void {
    if (!this.mp || this.screen !== 'playing') return;
    this.mp.publishState({
      x: Math.round(this.playerX * 100) / 100,
      y: Math.round(this.playerY * 100) / 100,
      z: Math.round(this.playerZ * 100) / 100,
      yaw: Math.round(this.playerYaw * 1000) / 1000,
      driving: !!this.activeVehicle,
      vehicleId: this.activeVehicle ? this.activeVehicle.spec.id : '',
      vehicleColor: this.activeVehicle ? this.activeVehicle.paintHex : '#facc15',
      weapon: this.weapon,
      swingSeq: this.swingSeq,
      outfitId: this.save.characterStyle.outfitId,
      hatId: this.save.characterStyle.hatId,
    });
  }

  /** Username above the player's own head, like Fortnite (and remote
   * players see the same name). Refreshed when the name changes. */
  private refreshOwnNameSprite(): void {
    const name = this.mp?.name;
    if (!name || !this.player) return;
    if (this.ownNameSprite) {
      this.player.root.remove(this.ownNameSprite);
      this.ownNameTex?.dispose();
    }
    const { sprite, tex } = this.makeNameSprite(name);
    this.ownNameSprite = sprite;
    this.ownNameTex = tex;
    this.player.root.add(sprite);
  }

  private makeNameSprite(name: string): { sprite: THREE.Sprite; tex: THREE.CanvasTexture } {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 80;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(7,15,30,0.78)';
    const r = 34;
    ctx.beginPath();
    ctx.roundRect(6, 10, 308, 60, r);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 160, 42, 290);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    sprite.scale.set(0.92, 0.23, 1);
    sprite.position.y = 2.32;
    return { sprite, tex };
  }

  private upsertRemotePlayer(state: PlayerStateMsg): void {
    let rp = this.remotePlayers.get(state.id);
    if (!rp) {
      const char = buildPlayerCharacter(this.textures.contactShadow, this.textures.crownBack);
      char.root.position.set(state.x, state.y, state.z);
      char.root.rotation.y = state.yaw;
      const { sprite, tex } = this.makeNameSprite(state.name);
      char.root.add(sprite);
      this.scene.add(char.root);
      rp = {
        char,
        nameSprite: sprite,
        nameTex: tex,
        car: null,
        carKey: '',
        state,
        lastSeen: this.elapsed,
        speedEst: 0,
      };
      this.remotePlayers.set(state.id, rp);
      this.showToast('دخل لاعب أونلاين 🟢', state.name, 'success');
    }
    if (state.swingSeq !== rp.state.swingSeq && rp.lastSeen !== this.elapsed) {
      rp.char.swingWeapon();
    }
    if (state.name !== rp.state.name) {
      const { sprite, tex } = this.makeNameSprite(state.name);
      rp.char.root.remove(rp.nameSprite);
      rp.nameTex.dispose();
      rp.nameSprite = sprite;
      rp.nameTex = tex;
      rp.char.root.add(sprite);
    }
    rp.state = state;
    rp.lastSeen = this.elapsed;
    rp.char.applyStyle({
      ...this.save.characterStyle,
      outfitId: state.outfitId,
      hatId: state.hatId,
    });
    rp.char.setWeapon(state.weapon);
  }

  private removeRemotePlayer(id: string): void {
    const rp = this.remotePlayers.get(id);
    if (!rp) return;
    this.scene.remove(rp.char.root);
    if (rp.car) this.scene.remove(rp.car.root);
    rp.nameTex.dispose();
    this.remotePlayers.delete(id);
  }

  private updateRemotePlayers(dt: number): void {
    for (const [id, rp] of this.remotePlayers) {
      if (this.elapsed - rp.lastSeen > 6) {
        this.removeRemotePlayer(id);
        continue;
      }
      const st = rp.state;
      const root = rp.char.root;
      const prevX = root.position.x;
      const prevZ = root.position.z;
      const k = 1 - Math.exp(-10 * dt);
      root.position.x += (st.x - root.position.x) * k;
      root.position.y += (st.y - root.position.y) * k;
      root.position.z += (st.z - root.position.z) * k;
      let dyaw = st.yaw - root.rotation.y;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      root.rotation.y += dyaw * k;
      const instSpeed = dt > 0 ? Math.hypot(root.position.x - prevX, root.position.z - prevZ) / dt : 0;
      rp.speedEst += (instSpeed - rp.speedEst) * Math.min(1, dt * 6);

      if (st.driving && st.vehicleId) {
        const key = `${st.vehicleId}:${st.vehicleColor}`;
        if (rp.carKey !== key) {
          if (rp.car) this.scene.remove(rp.car.root);
          try {
            rp.car = buildVehicleModel(
              getVehicleSpec(st.vehicleId),
              st.vehicleColor,
              this.textures.contactShadow,
              true,
              this.textures.riyadhPlate
            );
            this.scene.add(rp.car.root);
          } catch {
            rp.car = null;
          }
          rp.carKey = key;
        }
        if (rp.car) {
          rp.car.root.position.set(root.position.x, 0, root.position.z);
          rp.car.root.rotation.y = root.rotation.y;
          rp.car.setLights(this.nightFactor > 0.35, false, this.nightFactor);
        }
        rp.char.root.visible = true;
        rp.nameSprite.position.y = 2.75;
        // hide the standing body while driving, keep the name tag visible
        rp.char.updateAnimation(dt, 0, false, true, true);
      } else {
        if (rp.car) {
          this.scene.remove(rp.car.root);
          rp.car = null;
          rp.carKey = '';
        }
        rp.nameSprite.position.y = 2.32;
        rp.char.updateAnimation(dt, rp.speedEst, rp.speedEst > 6, true, false);
      }
    }

    // publish own state ~8x/sec while playing
    this.mpPublishAccum += dt;
    if (this.mpPublishAccum >= 0.125) {
      this.mpPublishAccum = 0;
      this.publishOnlineState();
    }
  }

  // Called by React camera-look touch/mouse surface
  public onLookStart(x: number, y: number): void {
    this.isDraggingLook = true;
    this.lastPointerX = x;
    this.lastPointerY = y;
  }

  public onLookMove(x: number, y: number): void {
    if (!this.isDraggingLook) return;
    const dx = x - this.lastPointerX;
    const dy = y - this.lastPointerY;
    this.lastPointerX = x;
    this.lastPointerY = y;
    if (this.screen === 'garage') {
      this.garageOrbitAngle -= dx * 0.008;
    } else if (this.screen === 'style') {
      this.styleOrbitAngle -= dx * 0.01;
    } else if (!this.activeVehicle) {
      this.walkCamYaw -= dx * 0.009;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, 0.08, 0.95);
    } else {
      this.camYawOffset -= dx * 0.009;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, 0.08, 1.05);
    }
  }

  public onLookEnd(): void {
    this.isDraggingLook = false;
    this.timeSinceDrag = 0;
  }

  public recenterCamera(): void {
    this.walkCamYaw = this.playerYaw;
    this.camYawOffset = 0;
    this.camPitch = 0.24;
    this.audio.playButtonClick();
  }

  public updateCharacterStyle(partial: Partial<CharacterStyle>): void {
    this.audio.unlock();
    this.audio.playButtonClick();
    this.save.characterStyle = { ...this.save.characterStyle, ...partial };
    this.player.applyStyle(this.save.characterStyle);
    this.persistProgress();
    this.pushSnapshot();
  }

  // --- Public UI Controls ---
  private resetInputs(): void {
    this.keys = {};
    this.touchInput.moveX = 0;
    this.touchInput.moveY = 0;
    this.touchInput.sprint = false;
    this.touchInput.jump = false;
    this.touchInput.steer = 0;
    this.touchInput.throttle = false;
    this.touchInput.brake = false;
    this.touchInput.reverse = false;
    this.touchInput.handbrake = false;
    this.touchInput.nitro = false;
  }

  public startGame(): void {
    this.audio.unlock();
    this.audio.playButtonClick();
    this.resetInputs();
    if (!this.activeVehicle) {
      const safe = this.resolveCollisions(this.playerX, this.playerZ, 0.55, false);
      this.playerX = safe.x;
      this.playerZ = safe.z;
      this.playerY = 0;
      this.playerVy = 0;
      this.isGrounded = true;
      this.player.root.position.set(this.playerX, 0, this.playerZ);
    } else {
      const safe = this.resolveCollisions(this.activeVehicle.x, this.activeVehicle.z, this.activeVehicle.spec.width * 0.55, true);
      this.activeVehicle.x = safe.x;
      this.activeVehicle.z = safe.z;
      this.syncVehicleVisual(this.activeVehicle);
      this.playerX = safe.x;
      this.playerZ = safe.z;
    }
    this.walkCamYaw = this.playerYaw;
    this.camYawOffset = 0;
    // Snap the camera behind the player: after a reload the player may
    // resume in another city, far from the menu's Riyadh hero shot.
    {
      const dist = this.activeVehicle ? this.camDistance : Math.min(9.5, this.camDistance * 0.72);
      this.camera.position.set(
        this.playerX - Math.sin(this.playerYaw) * Math.cos(this.camPitch) * dist,
        Math.max(2.0, Math.sin(this.camPitch) * dist + (this.activeVehicle ? 1.15 : 0.4)),
        this.playerZ - Math.cos(this.playerYaw) * Math.cos(this.camPitch) * dist
      );
      this.camera.lookAt(this.playerX, 1.2, this.playerZ);
    }
    this.screen = 'playing';
    this.persistProgress();
    this.pushSnapshot();
  }

  public saveNow(): void {
    this.persistProgress();
    this.audio.playButtonClick();
    this.showToast('تم حفظ التقدم ✅', `عملاتك: $${this.save.coins.toLocaleString()}`, 'success');
    this.pushSnapshot();
  }

  public setScreen(screen: GameScreen): void {
    this.audio.unlock();
    this.audio.playButtonClick();
    if (screen === 'menu' || screen === 'paused') {
      this.resetInputs();
      this.persistProgress();
    }
    this.screen = screen;
    if (screen === 'garage') {
      this.garageOrbitAngle = 0.68;
      this.audio.setRadioOpen(false);
    } else if (screen === 'style') {
      this.styleOrbitAngle = this.playerYaw + 0.25;
      this.audio.setRadioOpen(false);
    }
    this.pushSnapshot();
  }

  public cycleCameraMode(): void {
    const order: CameraMode[] = ['chase', 'far', 'hood', 'topdown', 'cinematic'];
    const labels: Record<CameraMode, string> = {
      chase: 'مطاردة خلفية',
      far: 'واسعة',
      hood: 'من داخل السيارة',
      topdown: 'من فوق',
      cinematic: 'سينمائية دائرية',
    };
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.camYawOffset = 0;
    this.walkCamYaw = this.playerYaw;
    this.audio.playButtonClick();
    this.showToast(`الكاميرا: ${labels[this.cameraMode]}`, 'اسحب عشان تناظر حولك · اضغط V لرجوع الكاميرا', 'info');
    this.pushSnapshot();
  }

  public toggleHeadlights(): void {
    this.headlightsManual = !this.headlightsManual;
    this.audio.playButtonClick();
    this.pushSnapshot();
  }

  public playHorn(): void {
    this.audio.playHorn();
  }

  public setTimeMode(mode: TimeMode): void {
    this.save.settings.timeMode = mode;
    if (mode === 'day') this.hourOfDay = 14.5;
    else if (mode === 'sunset') this.hourOfDay = 18.0;
    else if (mode === 'night') this.hourOfDay = 22.0;
    this.save.settings.manualHour = this.hourOfDay;
    this.persistProgress();
    this.pushSnapshot();
  }

  public setManualHour(hour: number): void {
    this.hourOfDay = Math.max(0, Math.min(24, hour));
    this.save.settings.manualHour = this.hourOfDay;
    this.save.settings.timeMode =
      this.hourOfDay >= 7 && this.hourOfDay < 17
        ? 'day'
        : this.hourOfDay >= 17 && this.hourOfDay < 20
        ? 'sunset'
        : 'night';
    this.persistProgress();
    this.pushSnapshot();
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.save.settings = {
      ...this.save.settings,
      ...partial,
      audio: partial.audio ? { ...this.save.settings.audio, ...partial.audio } : this.save.settings.audio,
    };
    this.audio.applySettings(this.save.settings.audio);
    if (partial.showWeapon !== undefined) {
      this.player.setWeapon(partial.showWeapon ? this.weapon : null);
    }
    this.applyQualityPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.save.settings.graphicsQuality !== 'mobile';
    this.persistProgress();
    this.pushSnapshot();
  }

  // --- Radio Controls ---
  public setRadioOpen(open: boolean): void {
    this.audio.setRadioOpen(open);
    this.pushSnapshot();
  }
  public toggleRadioPower(): void {
    this.audio.toggleRadioPower();
    this.pushSnapshot();
  }
  public toggleRadioPlay(): void {
    this.audio.toggleRadioPlay();
    this.pushSnapshot();
  }
  public nextRadioStation(): void {
    this.audio.nextStation();
    this.pushSnapshot();
  }
  public prevRadioStation(): void {
    this.audio.prevStation();
    this.pushSnapshot();
  }
  public selectRadioStation(index: number): void {
    this.audio.setStation(index);
    this.pushSnapshot();
  }
  public setRadioVolume(volume: number): void {
    this.audio.setRadioVolume(volume);
    this.save.settings.audio.radioVolume = volume;
    this.persistProgress();
    this.pushSnapshot();
  }
  public getRadioSpectrum(outBars: number[]): void {
    this.audio.getSpectrumBars(outBars);
  }

  // --- Garage & Vehicle Management ---
  public getSaveData(): SaveData {
    return this.save;
  }

  public buyOrSelectVehicle(vehicleId: string): boolean {
    this.audio.unlock();
    const spec = getVehicleSpec(vehicleId);
    const unlocked = this.save.unlockedVehicles.includes(vehicleId);
    if (!unlocked) {
      if (this.save.coins < spec.price) {
        this.showToast('فلوسك ما تكفي', `تحتاج ${spec.price.toLocaleString()} عملة عشان تفتحها`, 'info');
        return false;
      }
      this.save.coins -= spec.price;
      this.save.unlockedVehicles.push(vehicleId);
      this.audio.playMissionComplete();
    } else {
      this.audio.playButtonClick();
    }
    this.save.selectedVehicleId = vehicleId;
    this.persistProgress();

    // السيارة تجي عندك: اختيار/شراء سيارة مملوكة يرسبنها جنبك جاهزة،
    // مو أنت تروح لها. بالقراج تبقى بالقراج وتشوفها، وباللعب توصل جنبك.
    this.summonCar(vehicleId, { enter: false, quiet: !unlocked, stayPut: this.screen === 'garage' });
    if (!unlocked) {
      this.showToast(`فتحت ${spec.name} 🎉`, 'وصلت عندك، جاهزة للسواقة', 'gold');
    }
    this.pushSnapshot();
    return true;
  }

  public buyUpgrade(id: string, price: number, label: string, xpReward = 250): boolean {
    this.audio.unlock();
    if (this.save.ownedUpgrades.includes(id)) {
      this.showToast('عندك إياها أصلًا', label, 'info');
      return true;
    }
    if (this.save.coins < price) {
      this.showToast('فلوسك ما تكفي', `تحتاج $${price.toLocaleString()} عشان ${label}`, 'info');
      return false;
    }
    this.save.coins -= price;
    this.save.ownedUpgrades.push(id);
    this.awardXp(xpReward);
    this.persistProgress();
    this.audio.playMissionComplete();
    this.showToast('اشتريتها! 🎉', label, 'gold');
    this.pushSnapshot();
    return true;
  }

  private awardXp(amount: number): void {
    this.save.xp += amount;
    let needed = this.save.level * 100;
    while (this.save.xp >= needed) {
      this.save.xp -= needed;
      this.save.level += 1;
      needed = this.save.level * 100;
      this.showToast(`المستوى ${this.save.level}! ⭐`, 'ترقيت، كمّل استكشاف الرياض', 'gold');
    }
  }

  public paintVehicle(vehicleId: string, hex: string): void {
    this.audio.playButtonClick();
    this.save.vehicleColors[vehicleId] = hex;
    this.persistProgress();
    const live = this.vehicles.find((v) => v.spec.id === vehicleId);
    if (live) {
      live.paintHex = hex;
      live.visual.setColor(hex);
    }
    this.pushSnapshot();
  }

  public toggleDoors(vehicleId?: string): void {
    const target = vehicleId
      ? this.vehicles.find((v) => v.spec.id === vehicleId && v.city === this.currentCity)
      : this.activeVehicle ?? this.vehicles.find((v) => v.city === this.currentCity && Math.hypot(v.x - this.playerX, v.z - this.playerZ) < 6);
    if (!target) return;
    const nextOpen = target.doorOpenTarget > 0.5 ? 0 : 1;
    target.doorOpenTarget = nextOpen;
    target.doorAutoCloseAt = 0; // manual toggle stays open/closed
    this.audio.playDoorSound(nextOpen > 0.5);
  }

  /** Safe spot on a road right beside the player for a summoned car. */
  private findSummonSpot(v: LiveVehicle): { x: number; z: number; yaw: number } {
    const px = this.playerX;
    const pz = this.playerZ;
    const facing = this.activeVehicle ? this.activeVehicle.yaw : this.playerYaw;
    const savedYaw = v.yaw;
    let best: { x: number; z: number; yaw: number; score: number } | null = null;
    const consider = (x: number, z: number, yaw: number) => {
      const dist = Math.hypot(x - px, z - pz);
      if (dist < 4.2 || dist > 30) return;
      const res = this.resolveCollisions(x, z, v.spec.width * 0.62, true);
      if (Math.hypot(res.x - x, res.z - z) > 0.6) return; // inside a wall/prop
      v.yaw = yaw;
      const blocked = this.vehicleBlockedAt(v, res.x, res.z);
      v.yaw = savedYaw;
      if (blocked) return; // would land inside another car
      const onRoad = this.currentCity === 'riyadh' ? isOnDrivableSurface(res.x, res.z, 1.6) : true;
      // Prefer: on a road, ~7m beside the player, to his side not in his face
      const side = Math.abs(Math.sin(Math.atan2(res.x - px, res.z - pz) - facing));
      const score = (onRoad ? 0 : 100) + Math.abs(dist - 7) * 2 - side * 3;
      if (!best || score < best.score) best = { x: res.x, z: res.z, yaw, score };
    };
    // Ring of candidates around the player, aligned to his facing / road grid
    for (const dist of [6, 7.5, 9, 11, 14, 18, 23]) {
      for (let i = 0; i < 16; i++) {
        const a = facing + (i / 16) * Math.PI * 2;
        const x = px + Math.sin(a) * dist;
        const z = pz + Math.cos(a) * dist;
        consider(x, z, facing);
        consider(x, z, Math.round(facing / (Math.PI / 2)) * (Math.PI / 2));
      }
      if (best && (best as { score: number }).score < 20) break;
    }
    if (best) return best;
    // Fallback: city-safe point nudged away from colliders
    if (this.currentCity !== 'riyadh') {
      const safe = this.resolveCollisions(px + 6, pz, v.spec.width * 0.62, true);
      return { x: safe.x, z: safe.z, yaw: facing };
    }
    const road = this.nearestRoadPoint(px, pz);
    for (const off of [8, -8, 14, -14, 20, -20, 0]) {
      const x = road.x + Math.sin(road.yaw) * off;
      const z = road.z + Math.cos(road.yaw) * off;
      const res = this.resolveCollisions(x, z, v.spec.width * 0.62, true);
      v.yaw = road.yaw;
      const blocked = this.vehicleBlockedAt(v, res.x, res.z);
      v.yaw = savedYaw;
      if (!blocked) return { x: res.x, z: res.z, yaw: road.yaw };
    }
    return { x: road.x, z: road.z, yaw: road.yaw };
  }

  /**
   * «استدعي سيارتي»: the chosen owned car respawns right beside the player,
   * ready to enter — he never has to go to the car. If he is driving another
   * car, it swaps cleanly (old car parked where it is, new car beside him,
   * and he ends up driving the new one).
   */
  public summonCar(
    vehicleId: string = this.save.selectedVehicleId,
    opts: { enter?: boolean; quiet?: boolean; stayPut?: boolean } = {}
  ): boolean {
    this.audio.unlock();
    const live =
      this.vehicles.find((v) => v.spec.id === vehicleId && v.city === this.currentCity) ??
      this.vehicles.find((v) => v.spec.id === vehicleId);
    if (!live || !this.save.unlockedVehicles.includes(vehicleId)) {
      if (!opts.quiet) this.showToast('هذي السيارة مو لك بعد', 'اشتريها من القراج أول', 'info');
      return false;
    }
    this.save.selectedVehicleId = vehicleId;
    this.persistProgress();
    if (this.activeVehicle === live) {
      if (!opts.quiet) this.showToast('أنت تسوقها أصلًا 🚗', live.spec.name, 'info');
      this.pushSnapshot();
      return true;
    }
    const wasDriving = !!this.activeVehicle && !opts.stayPut;
    if (wasDriving) this.exitVehicle(); // old car stays parked, player steps out
    if (live.city !== this.currentCity) {
      live.city = this.currentCity;
      live.visual.root.visible = true;
    }
    const spot = this.findSummonSpot(live);
    live.x = spot.x;
    live.z = spot.z;
    live.yaw = spot.yaw;
    live.speed = 0;
    live.vx = 0;
    live.vz = 0;
    live.steerAngle = 0;
    this.syncVehicleVisual(live);
    this.audio.playDoorSound(true);
    if (opts.enter || wasDriving) {
      this.screen = 'playing';
      this.enterVehicle(live);
      if (!opts.quiet) {
        this.showToast(
          wasDriving ? 'بدّلت سيارتك 🔄' : 'وصلت سيارتك عندك 🚗',
          `${live.spec.name} — سوق على طول`,
          'success'
        );
      }
    } else if (!opts.quiet) {
      this.showToast('وصلت سيارتك عندك 🚗', `${live.spec.name} جنبك — اضغط «تفاعل» واركبها`, 'success');
    }
    this.pushSnapshot();
    return true;
  }

  public spawnAndDriveSelected(vehicleId: string): void {
    this.summonCar(vehicleId, { enter: true });
  }

  public setCustomWaypoint(target: WaypointTarget | null): void {
    this.audio.playButtonClick();
    this.customWaypoint = target;
    if (target) {
      this.showToast('حطيت الوجهة 🧭', target.name, 'info');
    }
    this.pushSnapshot();
  }

  public fastTravelTo(x: number, z: number, name: string): void {
    this.audio.playButtonClick();
    const safe = this.resolveCollisions(x, z, this.activeVehicle ? 1.9 : 0.55, !!this.activeVehicle);
    if (this.activeVehicle) {
      this.activeVehicle.x = safe.x;
      this.activeVehicle.z = safe.z;
      this.activeVehicle.speed = 0;
      this.activeVehicle.vx = 0;
      this.activeVehicle.vz = 0;
      this.activeVehicle.visual.root.position.set(safe.x, this.currentCity === 'riyadh' ? 0.11 : 0.04, safe.z);
      this.playerX = safe.x;
      this.playerZ = safe.z;
    } else {
      this.playerX = safe.x;
      this.playerZ = safe.z;
      this.playerY = 0;
      this.playerVy = 0;
      this.isGrounded = true;
      this.player.root.position.set(safe.x, 0, safe.z);
    }
    this.screen = 'playing';
    this.showToast('وصلت 🏁', name, 'info');
    this.pushSnapshot();
  }


  private vehicleDamageOf(id: string): number {
    return Math.round(this.save.vehicleDamage?.[id] ?? 0);
  }

  private repairCost(damage: number): number {
    return Math.max(50, Math.round(damage * 18));
  }

  private nearestWorkshop(): { name: string; x: number; z: number; dist: number } | null {
    let best: { name: string; x: number; z: number; dist: number } | null = null;
    for (const b of BUSINESSES) {
      if (b.category !== 'workshop') continue;
      const dist = Math.hypot(this.playerX - b.x, this.playerZ - b.z);
      if (!best || dist < best.dist) best = { name: b.name, x: b.x, z: b.z, dist };
    }
    return best;
  }

  // Crash damage: dents/smoke (visual), weaker performance, repair at workshop.
  private applyCrashDamage(v: LiveVehicle, impactSpeed: number, atX: number, atZ: number): void {
    if (impactSpeed < 2.5 || this.crashCooldown > 0) return;
    this.crashCooldown = 0.9;
    this.camShake = Math.min(1, 0.35 + impactSpeed / 28);
    const added = Math.min(38, Math.max(2, Math.round((impactSpeed - 2) * 1.9)));
    if (added <= 0) return;
    if (!this.save.vehicleDamage) this.save.vehicleDamage = {};
    const before = this.save.vehicleDamage[v.spec.id] ?? 0;
    const after = Math.min(100, before + added);
    this.save.vehicleDamage[v.spec.id] = after;
    v.visual.setDamage(after / 100);
    this.persistProgress();
    this.burstSparks(atX, atZ);
    this.audio.playHorn();
    if (impactSpeed > 4) {
      this.showToast('صدمت! 💥', `ضرر السيارة ${after}%`, 'gold');
    }
    // Toast once per threshold (35/70/100), not on every scrape —
    // the 100% warning used to repeat constantly.
    const threshold = after >= 100 ? 100 : after >= 70 ? 70 : after >= 35 ? 35 : 0;
    if (threshold > 0 && this.damageToastedAt < threshold) {
      this.damageToastedAt = threshold;
      this.showToast(
        threshold >= 100 ? 'سيارتك خربانة ١٠٠٪! 🔧' : 'سيارتك تضررت! 🔧',
        `الضرر ${after}% — روح الورشة صلّحها`,
        'gold'
      );
    }
    this.pushSnapshot();
  }

  private burstSparks(x: number, z: number): void {
    const count = 42;
    const pos = new Float32Array(count * 3);
    this.sparkVel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = x; pos[i * 3 + 1] = 0.8; pos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 7;
      this.sparkVel[i * 3] = Math.cos(a) * sp;
      this.sparkVel[i * 3 + 1] = 2 + Math.random() * 4.5;
      this.sparkVel[i * 3 + 2] = Math.sin(a) * sp;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (this.sparkPoints) {
      this.scene.remove(this.sparkPoints);
      this.sparkPoints.geometry.dispose();
    }
    this.sparkPoints = new THREE.Points(geo, new THREE.PointsMaterial({
      color: '#fbbf24', size: 0.22, transparent: true, opacity: 1, depthWrite: false,
    }));
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);
    this.sparkLife = 0.75;
  }

  private updateSparks(dt: number): void {
    if (!this.sparkPoints || !this.sparkVel || this.sparkLife <= 0) return;
    this.sparkLife -= dt;
    const attr = this.sparkPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < arr.length / 3; i++) {
      this.sparkVel[i * 3 + 1] -= 13 * dt;
      arr[i * 3] += this.sparkVel[i * 3] * dt;
      arr[i * 3 + 1] = Math.max(0.06, arr[i * 3 + 1] + this.sparkVel[i * 3 + 1] * dt);
      arr[i * 3 + 2] += this.sparkVel[i * 3 + 2] * dt;
    }
    attr.needsUpdate = true;
    (this.sparkPoints.material as THREE.PointsMaterial).opacity = Math.max(0, this.sparkLife / 0.75);
    if (this.sparkLife <= 0) this.sparkPoints.visible = false;
  }

  public repairCurrentVehicle(): void {
    const v = this.activeVehicle
      ?? this.vehicles.find((x) => x.spec.id === this.save.selectedVehicleId)
      ?? null;
    if (!v) return;
    const damage = this.vehicleDamageOf(v.spec.id);
    if (damage <= 0) {
      this.showToast('سيارتك سليمة ✅', 'ما تحتاج تصليح', 'success');
      return;
    }
    const cost = this.repairCost(damage);
    if (this.save.coins < cost) {
      this.showToast('فلوسك ما تكفي 🔧', `التصليح يحتاج ${cost.toLocaleString()} عملة`, 'gold');
      return;
    }
    this.save.coins -= cost;
    if (!this.save.vehicleDamage) this.save.vehicleDamage = {};
    this.save.vehicleDamage[v.spec.id] = 0;
    this.damageToastedAt = -1;
    v.visual.setDamage(0);
    this.persistProgress();
    this.audio.playMissionComplete();
    this.showToast('تصلّحت السيارة 🔧✨', `رجعت جديدة — دفعت ${cost.toLocaleString()} عملة`, 'success');
    this.pushSnapshot();
  }

  // ---------- حي البحيرة: neighbors, house, sleep, milk ----------
  private initNeighbors(): void {
    const defs: Array<{ name: string; phrase: string; x: number; z: number; style: CharacterStyle }> = [
      { name: 'أبو فهد', phrase: 'هلا بالجار! تعال اشرب قهوة عندي ☕', x: 562, z: 428, style: { outfitId: 'saudi_thobe', hatId: 'shemagh', hairStyle: 'short', hairColor: '#1a1a1a' } },
      { name: 'أم سارة', phrase: 'أهلًا! البحيرة اليوم تجنن، تمشّى حولها 🌊', x: 640, z: 420, style: { outfitId: 'emerald_ksa', hatId: 'ghutra', hairStyle: 'wavy', hairColor: '#3b2410' } },
      { name: 'خالد', phrase: 'يا هلا! كراجك واسع، سيارتك بتدخل مرتاحة 🚗', x: 596, z: 416, style: { outfitId: 'royal_navy', hatId: 'cap_black', hairStyle: 'spiky', hairColor: '#111111' } },
      { name: 'نورة', phrase: 'صباح الخير يا جارنا الجديد! 🏡', x: 618, z: 478, style: { outfitId: 'crimson_drift', hatId: 'cap_gold', hairStyle: 'wavy', hairColor: '#5b3a1a' } },
    ];
    for (const d of defs) {
      const char = buildPlayerCharacter(this.textures.contactShadow);
      char.applyStyle(d.style);
      char.setWeapon(null);
      char.root.position.set(d.x, 0, d.z);
      this.scene.add(char.root);
      this.neighbors.push({ name: d.name, phrase: d.phrase, char, x: d.x, z: d.z, yaw: 0, tx: d.x, tz: d.z, wait: Math.random() * 3, greetCd: 0 });
    }
  }

  // Police officers on foot in uniform (dark navy + cap + badge), posted
  // by the parked patrol car and the main intersection.
  private initOfficers(): void {
    const posts: Array<[number, number, number]> = [
      [-14.5, -13, 0.6], [-8.5, -22.5, -0.8], // by parked دورية (-11.4,-18)
      [23.5, 23.5, -2.2], [-23.5, -23.5, 0.9], // main intersection corners
      [626, 424, 3.1], // حي البحيرة street patrol near the house
    ];
    for (const [x, z, yaw] of posts) {
      const char = buildPlayerCharacter(this.textures.contactShadow);
      char.applyStyle({ outfitId: 'police_uniform', hatId: 'cap_black', hairStyle: 'buzz', hairColor: '#111111' });
      char.setWeapon(null);
      char.root.position.set(x, 0, z);
      char.root.rotation.y = yaw;
      this.scene.add(char.root);
      this.officers.push({ char, x, z, yaw, hx: x, hz: z, phase: Math.random() * 6 });
    }
  }

  private updateOfficers(dt: number): void {
    for (const o of this.officers) {
      o.phase += dt;
      const pdx = this.playerX - o.x;
      const pdz = this.playerZ - o.z;
      const pd = Math.hypot(pdx, pdz);
      let speed = 0;
      if (this.wantedLevel > 0 && pd < 42 && pd > 2.6) {
        // Officer runs at the wanted player on foot
        const ty = Math.atan2(pdx, pdz);
        let diff = ty - o.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        o.yaw += THREE.MathUtils.clamp(diff, -4 * dt, 4 * dt);
        speed = 5.6;
        const res = this.resolveCollisions(o.x + Math.sin(o.yaw) * speed * dt, o.z + Math.cos(o.yaw) * speed * dt, 0.5);
        o.x = res.x; o.z = res.z;
      } else if (pd < 9) {
        o.yaw = Math.atan2(pdx, pdz); // watch the player
      } else {
        // Slow patrol sway around post, drift back home
        o.yaw += Math.sin(o.phase * 0.35) * 0.25 * dt;
        const hx = o.hx - o.x, hz = o.hz - o.z;
        if (Math.hypot(hx, hz) > 1.2) {
          speed = 1.6;
          const ty = Math.atan2(hx, hz);
          let diff = ty - o.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          o.yaw += THREE.MathUtils.clamp(diff, -3 * dt, 3 * dt);
          const res = this.resolveCollisions(o.x + Math.sin(o.yaw) * speed * dt, o.z + Math.cos(o.yaw) * speed * dt, 0.5);
          o.x = res.x; o.z = res.z;
        }
      }
      if (!this.activeVehicle && pd < 1.1 && pd > 0.01) {
        o.x = this.playerX + ((o.x - this.playerX) / pd) * 1.1;
        o.z = this.playerZ + ((o.z - this.playerZ) / pd) * 1.1;
      }
      o.char.root.position.set(o.x, 0, o.z);
      o.char.root.rotation.y = o.yaw;
      o.char.updateAnimation(dt, speed, speed > 4, true, false);
    }
  }

  private updateNeighbors(dt: number): void {
    // Neighbors stroll around the lake/street/houses, pause, greet the player.
    const spots: Array<[number, number]> = [
      [578, 392], [612, 391], [646, 392], [566, 414], [600, 414], [648, 414],
      [560, 432], [668, 432], [612, 476], [586, 428], [640, 428],
    ];
    for (const n of this.neighbors) {
      if (n.greetCd > 0) n.greetCd -= dt;
      const dx = n.tx - n.x;
      const dz = n.tz - n.z;
      const dist = Math.hypot(dx, dz);
      let speed = 0;
      if (n.wait > 0) {
        n.wait -= dt;
      } else if (dist < 0.6) {
        const s = spots[Math.floor(Math.random() * spots.length)];
        n.tx = s[0] + (Math.random() - 0.5) * 6;
        n.tz = s[1] + (Math.random() - 0.5) * 3;
        n.wait = 1.5 + Math.random() * 3.5;
      } else {
        speed = 2.1;
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - n.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        n.yaw += THREE.MathUtils.clamp(diff, -3.2 * dt, 3.2 * dt);
        const nx = n.x + Math.sin(n.yaw) * speed * dt;
        const nz = n.z + Math.cos(n.yaw) * speed * dt;
        const res = this.resolveCollisions(nx, nz, 0.5);
        n.x = res.x;
        n.z = res.z;
      }
      // Face the player when he is close
      const pdx = this.playerX - n.x;
      const pdz = this.playerZ - n.z;
      if (!this.activeVehicle && Math.hypot(pdx, pdz) < 4.5) {
        n.yaw = Math.atan2(pdx, pdz);
        speed = 0;
      }
      // Solid body: step aside, never clip inside the player
      if (!this.activeVehicle) {
        const sd = Math.hypot(n.x - this.playerX, n.z - this.playerZ);
        if (sd < 1.15) {
          const ux = sd > 0.01 ? (n.x - this.playerX) / sd : 1;
          const uz = sd > 0.01 ? (n.z - this.playerZ) / sd : 0;
          const res = this.resolveCollisions(this.playerX + ux * 1.15, this.playerZ + uz * 1.15, 0.5);
          n.x = res.x; n.z = res.z; speed = 0;
        }
      }
      n.char.root.position.set(n.x, 0, n.z);
      n.char.root.rotation.y = n.yaw;
      n.char.updateAnimation(dt, speed, false, true, false);
    }
  }

  private completeLifeMission(action: 'take_milk' | 'buy_house' | 'sleep_home'): void {
    const mission = MISSIONS.find((m) => m.requireAction === action);
    if (!mission || this.save.completedMissions.includes(mission.id)) return;
    this.save.completedMissions.push(mission.id);
    this.save.coins += mission.reward;
    this.awardXp(450);
    this.missionCompleteCard = { title: mission.title, reward: mission.reward, xp: 450 };
    if (this.customWaypoint && this.customWaypoint.kind === 'mission') this.customWaypoint = null;
  }

  private buyHouse(): void {
    if (this.save.ownedHouse) return;
    if (this.save.coins < HOME.price) {
      this.audio.playHorn();
      this.showToast('فلوسك ما تكفي 🏠', `البيت بـ${HOME.price.toLocaleString()} عملة، معك ${this.save.coins.toLocaleString()}`, 'info');
      return;
    }
    this.save.coins -= HOME.price;
    this.save.ownedHouse = true;
    this.completeLifeMission('buy_house');
    this.persistProgress();
    this.audio.playMissionComplete();
    this.showToast('مبروك! صار عندك بيت 🏡', 'ادخل ونام بالسرير، ووقف سياراتك بالكراج الملتصق', 'gold');
  }

  private sleepInBed(): void {
    // Sleep -> wake next morning, full health, heat cleared
    this.hourOfDay = 7.0;
    this.save.settings.manualHour = 7.0;
    this.save.settings.timeMode = 'auto';
    this.playerHp = 100;
    this.clearWanted('sleep');
    this.completeLifeMission('sleep_home');
    this.persistProgress();
    this.audio.playMissionComplete();
    this.showToast('صحيت الصباح ☀️', 'نمت زين وصحتك كاملة، يوم جديد في حي البحيرة', 'gold');
  }

  private takeMilk(): void {
    this.completeLifeMission('take_milk');
    this.persistProgress();
    this.audio.playMissionComplete();
    this.showToast('خذيت الحليب 🥛', 'من ثلاجة السوبرماركت، بالعافية!', 'gold');
  }

  public triggerInteract(): void {
    if (this.screen !== 'playing') return;
    this.audio.unlock();

    if (this.interactPrompt?.type === 'repair') {
      this.repairCurrentVehicle();
      return;
    }
    if (this.interactPrompt?.type === 'airport_gate') {
      this.openFlightMenu();
      return;
    }
    if (this.ridingWithId) {
      this.exitRideAlong();
      return;
    }
    if (this.interactPrompt?.type === 'ride_friend') {
      const rp = this.remotePlayers.get(this.interactPrompt.targetId);
      if (rp && rp.state.driving) {
        this.ridingWithId = this.interactPrompt.targetId;
        this.player.root.visible = false;
        this.audio.playDoorSound(true);
        this.showToast(`ركبت مع ${rp.state.name} 🚗`, 'اضغط تفاعل (E) للنزول بأي وقت', 'success');
        this.pushSnapshot();
        return;
      }
    }
    if (this.interactPrompt?.type === 'hospital_heal') {
      if (this.playerHp >= 100) {
        this.showToast('صحتك ممتازة 🏥', 'ما تحتاج علاج الحين', 'info');
      } else {
        this.playerHp = 100;
        const fee = Math.min(this.save.coins, 120);
        this.save.coins -= fee;
        this.persistProgress();
        this.audio.playMissionComplete();
        this.showToast('تم علاجك بالكامل 🏥✨', fee > 0 ? `رسوم المستشفى: ${fee} عملة` : 'علاج مجاني', 'success');
      }
      this.pushSnapshot();
      return;
    }
    if (this.interactPrompt?.type === 'police_fines') {
      const fines = Math.round(this.save.trafficFines ?? 0);
      if (fines <= 0 && this.wantedLevel <= 0) {
        this.showToast('سجلك نظيف 👮', 'ما عليك أي مخالفات مرورية', 'success');
      } else {
        const pay = Math.min(this.save.coins, Math.max(0, fines));
        this.save.coins -= pay;
        this.save.trafficFines = Math.max(0, fines - pay);
        if (this.wantedLevel > 0 && this.save.trafficFines === 0) {
          this.clearWanted('bail');
        }
        this.persistProgress();
        this.audio.playMissionComplete();
        this.showToast(
          this.save.trafficFines === 0 ? 'تم سداد المخالفات ✅' : 'دفعت جزء من المخالفات',
          pay > 0 ? `دفعت ${pay.toLocaleString()} عملة` : 'رصيدك ما يكفي للسداد الكامل',
          'success'
        );
      }
      this.pushSnapshot();
      return;
    }
    if (this.interactPrompt?.type === 'fuel') {
      const carId = this.activeVehicle ? this.activeVehicle.spec.id : this.save.selectedVehicleId;
      this.refuelVehicle(carId);
      return;
    }
    if (this.interactPrompt?.type === 'city_shop' && this.currentCity !== 'riyadh') {
      const shop = this.otherCities.shopTriggers[this.currentCity].find((s) => s.id === this.interactPrompt!.targetId);
      if (shop) {
        if (shop.category === 'bank') {
          if (this.cityBankCooldown > 0) {
            this.showToast(shop.name, 'انتظر قليلاً للسحب التالي', 'info');
          } else {
            this.cityBankCooldown = 12;
            const bonus = 1000;
            this.save.coins += bonus;
            this.awardXp(220);
            this.persistProgress();
            this.audio.playMissionComplete();
            this.showToast('تم السحب بنجاح 💵', shop.name, 'gold', bonus);
          }
        } else if (shop.category === 'showroom') {
          this.setScreen('garage');
        } else if (shop.category === 'boutique' || shop.category === 'barber') {
          this.setScreen('style');
        } else if (shop.category === 'gas') {
          this.repairCurrentVehicle();
          this.refuelVehicle(this.activeVehicle ? this.activeVehicle.spec.id : this.save.selectedVehicleId, true);
          this.showToast(shop.name, 'عبّيت التانكي وتمت الصيانة الكاملة! ⛽', 'success');
          this.audio.playMissionComplete();
        } else {
          this.awardXp(80);
          this.audio.playMissionComplete();
          this.showToast(shop.name, shop.promptLabel + ' — حيّاك الله! ✨', 'success');
        }
        this.pushSnapshot();
        return;
      }
    }
    if (this.activeVehicle) {
      this.exitVehicle();
      return;
    }

    if (!this.interactPrompt) return;
    if (this.interactPrompt.type === 'vehicle') {
      const target = this.vehicles.find((v) => String(v.uid) === this.interactPrompt!.targetId)
        ?? this.vehicles.find((v) => v.spec.id === this.interactPrompt!.targetId);
      if (target) {
        const isPatrol = this.policeVehicles.includes(target) || target.spec.category === 'police';
        const ownCar = this.save.unlockedVehicles.includes(target.spec.id) && !this.policeVehicles.includes(target)
          && target.spec.id === this.save.selectedVehicleId;
        if (isPatrol && !ownCar) {
          // Stealing a patrol car: instant heat, officers react
          this.crimePoints = Math.max(this.crimePoints, 10);
          this.enterVehicle(target);
          this.addCrime(1);
          this.showToast('سرقت دورية الشرطة! 🚔', 'النجوم عليك — اهرب بسرعة!', 'gold');
          this.pushSnapshot();
          return;
        }
        if (!this.save.unlockedVehicles.includes(target.spec.id)) {
          this.buyOrSelectVehicle(target.spec.id);
          if (!this.save.unlockedVehicles.includes(target.spec.id)) return;
        }
        this.enterVehicle(target);
      }
    } else if (this.interactPrompt.type === 'garage') {
      this.setScreen('garage');
    } else if (this.interactPrompt.type === 'door') {
      const door = this.city.doors.find((d) => d.business.id === this.interactPrompt!.targetId);
      if (door) {
        door.targetOpen = door.targetOpen > 0.5 ? 0 : 1;
        this.audio.playDoorSound(door.targetOpen > 0.5);
        if (door.business.category === 'garage') {
          this.setScreen('garage');
        } else if (door.targetOpen > 0.5) {
          this.showToast(door.business.name, door.business.hasInterior ? 'انفتح الباب — ادخل!' : door.business.tagline, 'info');
        }
      }
    } else if (this.interactPrompt.type === 'take_milk') {
      this.takeMilk();
    } else if (this.interactPrompt.type === 'buy_house') {
      this.buyHouse();
    } else if (this.interactPrompt.type === 'sleep_bed') {
      this.sleepInBed();
    } else if (this.interactPrompt.type === 'neighbor') {
      const n = this.neighbors.find((nb) => nb.name === this.interactPrompt!.targetId);
      if (n && n.greetCd <= 0) {
        n.greetCd = 20;
        this.awardXp(60);
        this.audio.playButtonClick();
        this.showToast(`👋 ${n.name}`, n.phrase, 'success');
      }
    } else if (this.interactPrompt.type === 'interior_task') {
      this.puzzleOpen = true;
      this.puzzleStage = 0;
      this.audio.playButtonClick();
    } else if (this.interactPrompt.type === 'bank_action') {
      this.bankWithdrawn = true;
      const bonus = 600;
      this.save.coins += bonus;
      this.awardXp(220);
      this.persistProgress();
      this.audio.playMissionComplete();
      this.showToast('سحبت فلوس 💵', 'من بنك الرياض', 'gold', bonus);
      this.completeMissionByAction('bank_visit');
    } else if (this.interactPrompt.type === 'rob_store') {
      if (this.storeRobbedCooldown > 0) {
        this.showToast('الكاشير فاضي', 'ارجع بعد شوي', 'info');
      } else {
        this.storeRobbedCooldown = 90;
        this.crimePoints = Math.max(this.crimePoints, 11);
        this.addCrime(0);
        const loot = 2600;
        this.save.coins += loot;
        this.awardXp(400);
        this.persistProgress();
        this.audio.playMissionComplete();
        this.audio.playHorn();
        this.showToast('سرقت السوبرماركت! 💰', 'اهرب لبوليفارد سيتي وضيّع الشرطة!', 'gold', loot);
        this.completeMissionByAction('rob_store');
      }
    }
    this.pushSnapshot();
  }

  public openFlightMenu(): void {
    this.audio.unlock();
    this.audio.playButtonClick();
    this.flightMenuOpen = true;
    this.pushSnapshot();
  }

  public closeFlightMenu(): void {
    this.flightMenuOpen = false;
    this.pushSnapshot();
  }

  public setWaypointToAirport(): void {
    const meta = CITIES[this.currentCity];
    this.setCustomWaypoint({
      id: `airport_${this.currentCity}`,
      name: `${meta.airportName} ✈️`,
      x: meta.gateX,
      z: meta.gateZ,
      kind: 'custom',
    });
    this.showToast(`اتجه إلى ${meta.airportName} ✈️`, 'الخط الأرضي يوديك لبوابة الصعود للطيارة', 'info');
  }

  /** Board the passenger jet and fly cinematically to another city! */
  public flyToCity(dest: CityId): void {
    if (dest === this.currentCity || this.flightState?.active) return;
    this.audio.unlock();
    this.flightMenuOpen = false;
    if (this.activeVehicle) this.exitVehicle();
    this.clearWanted('respawn');
    this.flightState = {
      active: true,
      from: this.currentCity,
      to: dest,
      elapsed: 0,
      duration: 5.4,
      swapped: false,
    };
    this.save.playerPosition = {
      city: dest,
      x: CITIES[dest].arrivalX,
      z: CITIES[dest].arrivalZ,
      yaw: CITIES[dest].arrivalYaw,
      drivingVehicleId: null,
    };
    persistSave(this.save);
    this.flightJet.visible = true;
    this.player.root.visible = false;
    this.insideBusinessName = null;
    this.customWaypoint = null;
    this.audio.playMissionComplete();
    this.showToast(`أقلعت الرحلة إلى ${CITIES[dest].name} ✈️`, 'استعد للهبوط على مدرج المدينة الجديدة!', 'gold');
    this.pushSnapshot();
  }

  private applyCityVisibility(city: CityId): void {
    this.currentCity = city;
    this.otherCities.update(this.elapsed, city, this.nightFactor);
    for (const v of this.vehicles) {
      v.visual.root.visible = v.city === city;
    }
  }

  private completeMissionByAction(action: 'bank_visit' | 'rob_store' | 'escape_heat'): void {
    const mission = this.getActiveMission();
    if (!mission || mission.requireAction !== action) return;
    this.save.completedMissions.push(mission.id);
    this.save.coins += mission.reward;
    this.awardXp(450);
    this.persistProgress();
    this.audio.playMissionComplete();
    this.missionCompleteCard = { title: mission.title, reward: mission.reward, xp: 450 };
    if (this.customWaypoint && this.customWaypoint.kind === 'mission') {
      this.customWaypoint = null;
    }
  }

  public answerPuzzle(choiceIndex: number): void {
    const mission = this.getActiveMission();
    if (!mission?.interiorTask || !this.puzzleOpen) return;
    const task = mission.interiorTask;
    const stage = this.puzzleStage === 1 && task.stage2 ? task.stage2 : task;
    if (choiceIndex !== stage.correctIndex) {
      this.audio.playHorn();
      // Wrong answers cost: no free guessing / reward farming.
      const penalty = Math.min(75, this.save.coins);
      this.save.coins -= penalty;
      if (mission.requireAction === 'rob_store') this.addCrime(2);
      this.persistProgress();
      this.showToast('غلط ❌', penalty > 0 ? `خسرت ${penalty} عملة، فكر زين وحاول مرة ثانية` : 'حاول مرة ثانية، فكر زين', 'info');
      this.pushSnapshot();
      return;
    }
    if (this.puzzleStage === 0 && task.stage2) {
      this.puzzleStage = 1;
      this.audio.playButtonClick();
      this.showToast('صح! باقي خطوة أخيرة 🔥', 'حل السؤال الثاني عشان تخلص المهمة', 'success');
      this.pushSnapshot();
      return;
    }
    this.puzzleOpen = false;
    this.puzzleStage = 0;
    if (mission.requireAction === 'rob_store') {
      this.storeRobbedCooldown = 90;
      this.crimePoints = Math.max(this.crimePoints, 11);
      this.addCrime(0);
    }
    if (mission.requireAction === 'bank_visit') this.bankWithdrawn = true;
    this.save.completedMissions.push(mission.id);
    this.save.coins += mission.reward;
    this.awardXp(450);
    this.persistProgress();
    this.audio.playMissionComplete();
    this.showToast(mission.interiorTask.successText, mission.title, 'gold', mission.reward);
    this.missionCompleteCard = { title: mission.title, reward: mission.reward, xp: 450 };
    if (this.customWaypoint && this.customWaypoint.kind === 'mission') this.customWaypoint = null;
    this.pushSnapshot();
  }

  public closePuzzle(): void {
    this.puzzleOpen = false;
    this.pushSnapshot();
  }

  /** PlayStation (DualSense/DualShock) + any standard gamepad.
   *  R2 بنزين · L2 فرامل · عصا يسار توجيه/مشي · عصا يمين كاميرا
   *  ✕ تفاعل · ○ خروج من السيارة · □ اضرب · △ تبديل السلاح · L3 ركض · Options إيقاف */
  private pollGamepad(dt: number): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad: Gamepad | null = null;
    for (const g of pads) { if (g && g.connected) { pad = g; break; } }
    if (!pad) {
      if (this.padConnected) { this.padConnected = false; this.padName = ''; this.pushSnapshot(); }
      this.padSteer = 0; this.padThrottle = 0; this.padBrake = 0;
      this.padMoveX = 0; this.padMoveY = 0; this.padSprint = false;
      return;
    }
    if (!this.padConnected) {
      this.padConnected = true;
      this.padName = /dual|playstation|sony|wireless controller/i.test(pad.id) ? 'يد سوني 🎮' : 'يد تحكم 🎮';
      this.showToast('اتصلت يد التحكم 🎮', 'R2 بنزين · L2 فرامل · ✕ تفاعل · □ اضرب', 'success');
      this.pushSnapshot();
    }
    // Standard mapping: stick up = axes Y -1, so forward = -ly.
    // BUT Safari on iPhone/iPad/Mac reports PlayStation (DualSense/DualShock)
    // stick Y inverted (up = +1), which made pushing forward walk backward.
    // Flip Y back for Sony pads on Apple Safari, and let the player override
    // with the «عكس العصا» setting if their pad behaves the other way.
    const isSonyPad = /dual|playstation|sony|wireless controller/i.test(pad.id);
    const ua = navigator.userAgent;
    const appleSafari =
      /iPhone|iPad|Macintosh/.test(ua) && /Safari/.test(ua) && !/CriOS|Chrome|Edg|FxiOS/.test(ua);
    let ySign = isSonyPad && (appleSafari || pad.mapping !== 'standard') ? -1 : 1;
    if (this.save.settings.invertStickY) ySign = -ySign;
    // Smooth stick feel («اللف صعب وقوي» fix): radial deadzone that RESCALES
    // from 0 (old per-axis cutoff jumped 0 -> 0.14 instantly = twitchy),
    // plus an expo curve so a small push turns gently and only a full push
    // gives full turn. Direction is preserved, left/right untouched.
    const shapeStick = (x: number, y: number, expo: number): [number, number] => {
      const mag = Math.hypot(x, y);
      const DEAD = 0.12;
      if (mag < DEAD) return [0, 0];
      const t = Math.min(1, (mag - DEAD) / (1 - DEAD));
      const shaped = Math.pow(t, expo);
      return [(x / mag) * shaped, (y / mag) * shaped];
    };
    const [lx, lyRaw] = shapeStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0, 1.6);
    const ly = lyRaw * ySign;
    const [rx, ryRaw] = shapeStick(pad.axes[2] ?? 0, pad.axes[3] ?? 0, 1.8);
    const ry = ryRaw * ySign;
    const sens = THREE.MathUtils.clamp(this.save.settings.padSensitivity ?? 1, 0.5, 1.5);
    // Ease the values toward the stick so turning starts/stops smoothly and
    // the wheel returns to center gently instead of snapping.
    const ease = 1 - Math.exp(-dt * 13);
    const steerTarget = THREE.MathUtils.clamp(lx * sens, -1, 1);
    this.padSteer += (steerTarget - this.padSteer) * ease;
    if (Math.abs(this.padSteer) < 0.004) this.padSteer = 0;
    this.padMoveX += (lx - this.padMoveX) * ease;
    this.padMoveY += (-ly - this.padMoveY) * ease; // stick up = forward, down = back
    if (Math.hypot(this.padMoveX, this.padMoveY) < 0.004) { this.padMoveX = 0; this.padMoveY = 0; }
    this.padThrottle = pad.buttons[7]?.value ?? 0; // R2
    this.padBrake = pad.buttons[6]?.value ?? 0; // L2
    this.padSprint = !!pad.buttons[10]?.pressed; // L3
    if (rx !== 0) {
      // Push right stick right = camera turns right, same on foot and driving.
      const camRate = 2.0 * sens;
      if (this.activeVehicle) this.camYawOffset -= rx * dt * camRate;
      else this.walkCamYaw -= rx * dt * camRate;
      this.timeSinceDrag = 0;
    }
    if (ry !== 0) {
      // Push right stick up = look up (camera lowers), down = look down.
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch + ry * dt * 1.35 * sens,
        0.08,
        this.activeVehicle ? 1.05 : 0.95
      );
    }
    const pressed = (i: number) => !!pad!.buttons[i]?.pressed;
    const edge = (i: number) => pressed(i) && !this.padPrevButtons[i];
    if (this.screen === 'playing') {
      if (edge(0)) this.triggerInteract(); // ✕
      if (edge(1) && this.activeVehicle) this.exitVehicle(); // ○
      if (edge(2)) this.swingWeapon(); // □
      if (edge(3)) this.selectWeapon(this.weapon === 'cane' ? 'slipper' : 'cane'); // △
      if (edge(4)) this.prevRadioStation(); // L1
      if (edge(5)) this.nextRadioStation(); // R1
      if (edge(9)) this.setScreen('paused'); // Options
      if (edge(11)) this.toggleWeaponVisible(); // R3 إخفاء/إظهار السلاح
      if (edge(14)) this.selectWeapon('cane');
      if (edge(15)) this.selectWeapon('slipper');
    } else if (this.screen === 'paused' && edge(9)) {
      this.setScreen('playing');
    }
    this.padPrevButtons = pad.buttons.map((b) => b.pressed);
  }

  public dismissMissionComplete(): void {
    this.audio.playButtonClick();
    this.missionCompleteCard = null;
    this.pushSnapshot();
  }

  private enterVehicle(v: LiveVehicle): void {
    this.activeVehicle = v;
    this.player.setWeapon(null); // no خيزرانة in hand while driving
    this.player.setSeatedScale(v.visual.driverScale);
    this.player.root.visible = this.cameraMode !== 'hood';
    v.visual.root.add(this.player.root);
    this.player.root.position.copy(v.visual.driverSeatPos);
    this.player.root.rotation.set(0, 0, 0);
    this.player.updateAnimation(0.016, 0, false, true, true);
    this.camYawOffset = 0;
    this.camDistance = 11.2;
    v.doorOpenTarget = 1;
    v.doorAutoCloseAt = this.elapsed + 0.85;
    this.audio.playDoorSound(true);
    this.insideBusinessName = null;
  }

  private exitVehicle(): void {
    if (!this.activeVehicle) return;
    const v = this.activeVehicle;
    const sideOffset = v.spec.width * 0.5 + 1.45;
    const endOffset = v.spec.length * 0.5 + 1.35;
    const cosY = Math.cos(v.yaw);
    const sinY = Math.sin(v.yaw);
    const candidates: Array<[number, number]> = [
      [v.x - cosY * sideOffset, v.z + sinY * sideOffset], // left door
      [v.x + cosY * sideOffset, v.z - sinY * sideOffset], // right door
      [v.x - sinY * endOffset, v.z - cosY * endOffset],   // rear
      [v.x + sinY * endOffset, v.z + cosY * endOffset],   // front
    ];
    this.activeVehicle = null;
    let ex = candidates[0][0];
    let ez = candidates[0][1];
    let foundClear = false;
    for (const [cx, cz] of candidates) {
      const res = this.resolveCollisions(cx, cz, 0.55, false);
      if (Math.hypot(res.x - cx, res.z - cz) < 0.25) {
        ex = res.x;
        ez = res.z;
        foundClear = true;
        break;
      }
    }
    if (!foundClear) {
      const fallback = this.resolveCollisions(candidates[0][0], candidates[0][1], 0.55, false);
      ex = fallback.x;
      ez = fallback.z;
    }
    this.player.setWeapon(this.save.settings.showWeapon ? this.weapon : null);
    this.scene.add(this.player.root);
    v.doorOpenTarget = 1;
    v.doorAutoCloseAt = this.elapsed + 1.15;
    this.player.root.visible = true;
    this.player.setSeatedScale(1);
    this.playerX = ex;
    this.playerZ = ez;
    this.playerY = 0;
    this.playerVy = 0;
    this.isGrounded = true;
    this.playerYaw = v.yaw;
    this.walkCamYaw = v.yaw;
    this.player.root.position.set(ex, 0, ez);
    this.player.root.rotation.y = v.yaw;
    this.player.updateAnimation(0.016, 0, false, true, false);
    this.camDistance = 7.4;
    this.audio.setRadioOpen(false);
    this.audio.playDoorSound(false);
    v.speed *= 0.25;
  }

  public toggleWeaponVisible(): void {
    const show = !this.save.settings.showWeapon;
    this.save.settings.showWeapon = show;
    this.player.setWeapon(show ? this.weapon : null);
    this.persistProgress();
    this.audio.playButtonClick();
    this.showToast(show ? 'طلعت الخيزرانة 🎋' : 'خفيت السلاح 🙈', show ? 'زر اضرب رجع' : 'الشاشة صارت أنظف، بدون زحمة', 'info');
    this.pushSnapshot();
  }

  public selectWeapon(weapon: WeaponId): void {
    this.audio.unlock();
    this.weapon = weapon;
    this.save.settings.showWeapon = true;
    this.player.setWeapon(weapon);
    this.audio.playButtonClick();
    this.showToast(weapon === 'cane' ? 'خيزرانة 🎋' : 'شبشب 🩴', 'اضغط «اضرب» عشان تضرب الناس', 'info');
    this.pushSnapshot();
  }

  public swingWeapon(): void {
    if (this.screen !== 'playing' || this.activeVehicle || !this.save.settings.showWeapon) return;
    if (this.elapsed - this.lastSwingAt < 0.42) return;
    this.lastSwingAt = this.elapsed;
    this.swingSeq++;
    this.audio.unlock();
    this.player.swingWeapon();
    this.publishOnlineState();
    // hit nearby online players
    for (const [id, rp] of this.remotePlayers) {
      if (rp.state.driving) continue;
      const dx = rp.state.x - this.playerX;
      const dz = rp.state.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      const range = this.weapon === 'cane' ? 3.4 : 2.8;
      const facing = dist > 0.01 ? (dx * Math.sin(this.playerYaw) + dz * Math.cos(this.playerYaw)) / dist : 1;
      if (dist <= range && facing > 0.35) {
        this.mp?.publishHit(id, this.weapon);
        this.showToast(
          this.weapon === 'cane' ? 'ضربة خيزرانة! 🎋' : 'ضربة شبشب! 🩴',
          `ضربت ${rp.state.name}`,
          'success'
        );
      }
    }
    const dirX = Math.sin(this.playerYaw);
    const dirZ = Math.cos(this.playerYaw);
    const range = this.weapon === 'cane' ? 3.1 : 2.5;
    const botResult = this.bots.hitBot(this.playerX, this.playerZ, dirX, dirZ, range + 0.3);
    if (botResult) {
      this.hitCount++;
      this.addCrime(botResult === 'down' ? 2 : 1);
      this.showToast(
        botResult === 'down' ? 'طيّحت البوت! 💥' : this.weapon === 'cane' ? 'ضربة خيزرانة! 🎋' : 'ضربة شبشب! 🩴',
        botResult === 'down' ? 'بيرجع بعد شوي… انتبه للباقين' : `عدد الضربات: ${this.hitCount}`,
        'success'
      );
    }
    const hit = this.cityLife.hitPedestrian(this.playerX, this.playerZ, dirX, dirZ, range);
    if (hit) {
      this.hitCount++;
      this.addCrime(1);
      if (!botResult) {
        this.showToast(this.weapon === 'cane' ? 'ضربة خيزرانة! 🎋' : 'ضربة شبشب! 🩴', `عدد الضربات: ${this.hitCount}`, 'success');
      }
    }
    // Whacking a police car is a bigger crime
    for (const cop of this.policeVehicles) {
      if (Math.hypot(cop.x - this.playerX, cop.z - this.playerZ) < 3.6) {
        this.addCrime(3);
        this.showToast('ضربت سيارة الشرطة! 🚔', 'النجوم زادت، اهرب!', 'gold');
        break;
      }
    }
    this.pushSnapshot();
  }

  // ---------- Wanted stars / crime ----------
  private starsForCrime(points: number): number {
    if (points <= 0) return 0;
    if (points < 3) return 1;
    if (points < 6) return 2;
    if (points < 10) return 3;
    if (points < 15) return 4;
    return 5;
  }

  private addCrime(points: number): void {
    this.crimePoints = Math.min(24, this.crimePoints + points);
    this.lastCrimeAt = this.elapsed;
    this.crimeDecayAccum = 0;
    const stars = this.starsForCrime(this.crimePoints);
    if (stars > this.wantedLevel) {
      this.wantedLevel = stars;
      this.showToast(
        `الشرطة جاتك! ${'⭐'.repeat(stars)}`,
        'اهرب وابتعد عنهم عشان تنقص النجوم',
        'gold'
      );
    }
    this.ensurePoliceForStars();
  }

  private clearWanted(reason: 'escaped' | 'respawn' | 'sleep' | 'bail'): void {
    this.crimePoints = 0;
    this.wantedLevel = 0;
    this.wantedTimer = 0;
    this.hitCount = 0;
    for (const cop of this.policeVehicles) {
      if (cop !== this.activeVehicle) {
        this.scene.remove(cop.visual.root);
        this.vehicles = this.vehicles.filter((v) => v !== cop);
      }
    }
    this.policeVehicles = this.policeVehicles.filter((c) => c === this.activeVehicle);
    if (reason === 'escaped') {
      this.showToast('هربت من الشرطة! ✅', 'راحت النجوم، الوضع هادي', 'success');
    }
  }

  private arrestPlayer(): void {
    this.bailCost = 500 + this.wantedLevel * 400;
    this.jailed = true;
    this.arrestTimer = 0;
    if (this.activeVehicle) this.exitVehicle();
    this.clearWanted('respawn');
    this.playerX = JAIL.cellX;
    this.playerZ = JAIL.cellZ;
    this.playerY = 0;
    this.playerYaw = 0;
    this.walkCamYaw = 0;
    this.player.root.position.set(this.playerX, 0, this.playerZ);
    this.showToast('انقبض عليك! 🚔', `أنت بسجن الرياض — ادفع كفالة ${this.bailCost.toLocaleString()} أو اهرب`, 'gold');
    this.pushSnapshot();
  }

  public payBail(): void {
    if (!this.jailed) return;
    if (this.save.coins < this.bailCost) {
      this.showToast('فلوسك ما تكفي للكفالة', `تحتاج ${this.bailCost.toLocaleString()} عملة — جرّب تهرب`, 'info');
      return;
    }
    this.save.coins -= this.bailCost;
    this.persistProgress();
    this.jailed = false;
    this.playerX = JAIL.outX;
    this.playerZ = JAIL.outZ;
    this.player.root.position.set(this.playerX, 0, this.playerZ);
    this.showToast('طلعت من السجن ✅', 'دفعت الكفالة، لا تعيدها', 'success');
    this.pushSnapshot();
  }

  public escapeJail(): void {
    if (!this.jailed) return;
    this.jailed = false;
    this.playerX = JAIL.outX;
    this.playerZ = JAIL.outZ;
    this.player.root.position.set(this.playerX, 0, this.playerZ);
    this.showToast('هربت من السجن! 🏃', 'الشرطة تلحقك من جديد', 'gold');
    this.addCrime(4);
    this.pushSnapshot();
  }

  // One real spotlight for the player's car: a soft warm pool on the road
  // ahead with natural falloff, instead of a giant additive white cone.
  private updateHeadlightSpot(): void {
    if (!this.headlightSpot) {
      const spot = new THREE.SpotLight('#ffe9bd', 0, 55, 0.52, 0.85, 1.35);
      this.scene.add(spot);
      this.scene.add(spot.target);
      this.headlightSpot = spot;
    }
    const v = this.activeVehicle;
    const on = !!v && (this.headlightsManual || this.nightFactor > 0.3);
    const spot = this.headlightSpot;
    spot.intensity = on ? THREE.MathUtils.lerp(8, 26, this.nightFactor) : 0;
    if (v && on) {
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      spot.position.set(v.x + fx * 2.2, 1.1, v.z + fz * 2.2);
      spot.target.position.set(v.x + fx * 26, 0, v.z + fz * 26);
    }
  }

  // One warm interior light following the player inside shops/house so
  // sofas/furniture read clearly; gentle intensity, never a white blob.
  private updateInteriorLight(): void {
    if (!this.interiorLight) {
      this.interiorLight = new THREE.PointLight('#ffd9a0', 0, 22, 1.6);
      this.scene.add(this.interiorLight);
    }
    const inHouse = Math.abs(this.playerX - HOME.x) < 14 && Math.abs(this.playerZ - HOME.z) < 10;
    const indoors = (!!this.insideBusinessName || inHouse) && !this.activeVehicle;
    this.interiorLight.intensity = indoors ? THREE.MathUtils.lerp(10, 18, this.nightFactor) : 0;
    if (indoors) this.interiorLight.position.set(this.playerX, 4.2, this.playerZ);
  }

  private updateWanted(dt: number): void {
    if (this.wantedLevel <= 0) {
      this.wantedTimer = 0;
      return;
    }
    const sinceCrime = this.elapsed - this.lastCrimeAt;
    // Heat only cools when no police car is close by
    const nearestCop = this.policeVehicles.reduce(
      (m, c) => Math.min(m, Math.hypot(c.x - this.playerX, c.z - this.playerZ)),
      Infinity
    );
    const hiding = sinceCrime > 14 && nearestCop > 65;
    this.wantedTimer = hiding ? Math.max(1, Math.ceil(3.5 - this.crimeDecayAccum)) : 0;
    if (hiding) {
      this.crimeDecayAccum += dt;
      if (this.crimeDecayAccum >= 3.5) {
        this.crimeDecayAccum = 0;
        this.crimePoints = Math.max(0, this.crimePoints - 1);
        const stars = this.starsForCrime(this.crimePoints);
        if (stars < this.wantedLevel) {
          this.wantedLevel = stars;
          if (stars === 0) {
            this.clearWanted('escaped');
            return;
          }
          this.showToast(`نقصت نجمة ${'⭐'.repeat(stars)}`, 'كمّل هروب وبتروح كلها', 'info');
          this.ensurePoliceForStars();
        }
      }
    } else {
      this.crimeDecayAccum = 0;
    }
  }

  // ---------- Respawn ----------
  private nearestRoadPoint(x: number, z: number): { x: number; z: number; yaw: number } {
    let best = { x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z, yaw: PLAYER_SPAWN.yaw };
    let bestDist = Infinity;
    for (const r of ROADS) {
      const hw = (r.axis === 'z' ? r.width : r.length) * 0.5 - 3.2;
      const hd = (r.axis === 'z' ? r.length : r.width) * 0.5 - 3.2;
      const cx = THREE.MathUtils.clamp(x, r.x - hw, r.x + hw);
      const cz = THREE.MathUtils.clamp(z, r.z - hd, r.z + hd);
      const d = Math.hypot(cx - x, cz - z);
      if (d < bestDist) {
        bestDist = d;
        best = { x: cx, z: cz, yaw: r.axis === 'z' ? 0 : Math.PI / 2 };
      }
    }
    return best;
  }

  /** Mute/unmute the bots' spoken Arabic taunts («هيه ورع وش عندك تناظر؟»). */
  public setBotVoiceMuted(muted: boolean): void {
    this.bots.setVoiceMuted(muted);
    this.showToast(
      muted ? 'صوت البوتات مكتوم 🔇' : 'صوت البوتات شغال 🔊',
      muted ? 'فقاعة الكلام بس' : 'بيصرخون عليك بالعربي',
      'info'
    );
  }

  /** «ريسباون»: return inside your house in Riyadh (or current city's airport when abroad). */
  public respawnPlayer(): void {
    this.audio.unlock();
    const meta = CITIES[this.currentCity];
    const spot = this.currentCity === 'riyadh'
      ? (this.activeVehicle
          ? { x: HOME.garageX, z: HOME.garageZ - 5.5, yaw: Math.PI }
          : { x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z, yaw: PLAYER_SPAWN.yaw })
      : { x: meta.arrivalX, z: meta.arrivalZ, yaw: meta.arrivalYaw };
    const res = { x: spot.x, z: spot.z };
    this.knockVx = 0;
    this.knockVz = 0;
    this.stuckTimer = 0;
    this.playerHp = Math.max(this.playerHp, 60);
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      v.x = res.x;
      v.z = res.z;
      v.yaw = spot.yaw;
      v.speed = 0;
      v.vx = 0;
      v.vz = 0;
      v.visual.root.position.set(v.x, this.currentCity === 'riyadh' ? 0.11 : 0.04, v.z);
      v.visual.root.rotation.y = v.yaw;
      this.playerX = v.x;
      this.playerZ = v.z;
      this.playerYaw = v.yaw;
    } else {
      this.playerX = res.x;
      this.playerZ = res.z;
      this.playerY = 0;
      this.playerVy = 0;
      this.playerYaw = spot.yaw;
      this.walkCamYaw = spot.yaw;
      this.camYawOffset = 0;
      this.player.root.position.set(this.playerX, 0, this.playerZ);
      this.player.root.rotation.y = this.playerYaw;
    }
    this.camYawOffset = 0;
    this.insideBusinessName = null;
    this.setScreen('playing');
    this.audio.playButtonClick();
    this.showToast('ريسباون داخل بيتك 🏡', 'رجعت لداخل بيت حي البحيرة، وكراج سياراتك جنبك', 'success');
    this.pushSnapshot();
  }

  /** Jump straight next to an online friend in your room/world. */
  public teleportToPlayer(nameOrId: string): boolean {
    this.audio.unlock();
    let target: { id: string; name: string; x: number; y: number; z: number; yaw: number } | null = null;
    for (const [id, rp] of this.remotePlayers) {
      if (id === nameOrId || rp.state.name === nameOrId) {
        target = {
          id,
          name: rp.state.name,
          x: rp.state.x,
          y: rp.state.y,
          z: rp.state.z,
          yaw: rp.state.yaw,
        };
        break;
      }
    }
    if (!target) {
      this.showToast('صديقك مو متصل الحين', 'تأكد إنه داخل نفس الغرفة أو أعد المحاولة', 'info');
      return false;
    }
    const offset = this.activeVehicle ? 4.8 : 2.8;
    const rawX = target.x + Math.cos(target.yaw) * offset;
    const rawZ = target.z - Math.sin(target.yaw) * offset;
    const res = this.resolveCollisions(rawX, rawZ, this.activeVehicle ? 1.8 : 0.7, !!this.activeVehicle);
    const faceYaw = Math.atan2(target.x - res.x, target.z - res.z);
    this.knockVx = 0;
    this.knockVz = 0;
    this.stuckTimer = 0;
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      v.x = res.x;
      v.z = res.z;
      v.yaw = faceYaw;
      v.speed = 0;
      v.vx = 0;
      v.vz = 0;
      v.visual.root.position.set(v.x, this.currentCity === 'riyadh' ? 0.11 : 0.04, v.z);
      v.visual.root.rotation.y = v.yaw;
      this.playerX = v.x;
      this.playerZ = v.z;
      this.playerYaw = v.yaw;
    } else {
      this.playerX = res.x;
      this.playerZ = res.z;
      this.playerY = 0;
      this.playerVy = 0;
      this.playerYaw = faceYaw;
      this.walkCamYaw = faceYaw;
      this.player.root.position.set(this.playerX, 0, this.playerZ);
      this.player.root.rotation.y = this.playerYaw;
    }
    this.camYawOffset = 0;
    this.insideBusinessName = null;
    this.setScreen('playing');
    this.audio.playButtonClick();
    this.showToast(`وصلت عند ${target.name} 🟢`, 'انتقلت له مباشرة', 'success');
    this.pushSnapshot();
    return true;
  }

  private ensurePoliceForStars(): void {
    const wanted = Math.min(3, this.wantedLevel);
    // Remove extra police when stars drop
    while (this.policeVehicles.length > wanted) {
      const cop = this.policeVehicles.pop()!;
      if (cop !== this.activeVehicle) {
        this.scene.remove(cop.visual.root);
        this.vehicles = this.vehicles.filter((v) => v !== cop);
      }
    }
    while (this.policeVehicles.length < wanted) {
      const spec = getVehicleSpec('interceptor');
      const i = this.policeVehicles.length;
      const backDist = 40 + i * 16;
      const side = i === 0 ? 0 : i % 2 === 1 ? 9 : -9;
      const bx = this.playerX - Math.sin(this.playerYaw) * backDist + Math.cos(this.playerYaw) * side;
      const bz = this.playerZ - Math.cos(this.playerYaw) * backDist - Math.sin(this.playerYaw) * side;
      const spot = this.nearestRoadPoint(bx, bz);
      const res = this.resolveCollisions(spot.x, spot.z, 1.4, true);
      this.policeVehicles.push(this.spawnVehicle(spec, res.x, res.z, this.playerYaw, spec.defaultColor));
    }
  }

  private updatePoliceChase(dt: number): void {
    if (this.jailed) return;
    if (this.wantedLevel <= 0) { this.arrestTimer = 0; return; }
    // Arrest: a patrol car close while you are slow/stopped = caught.
    const playerSpeed = this.activeVehicle ? Math.abs(this.activeVehicle.speed) : 0;
    const copClose = this.policeVehicles.some(
      (c) => c !== this.activeVehicle && Math.hypot(c.x - this.playerX, c.z - this.playerZ) < 8.5
    );
    if (copClose && playerSpeed < 3.2) {
      this.arrestTimer += dt;
      if (this.arrestTimer > 0.4 && this.arrestTimer - dt <= 0.4) {
        this.showToast('الشرطة مسكتك! 🚔', 'تحرك بسرعة أو بيعتقلونك ويسجنونك', 'gold');
      }
      if (this.arrestTimer >= 2.5) { this.arrestPlayer(); return; }
    } else {
      this.arrestTimer = Math.max(0, this.arrestTimer - dt * 2);
    }
    const stars = this.wantedLevel;
    for (const cop of this.policeVehicles) {
      if (cop === this.activeVehicle) continue;
      const dx = this.playerX - cop.x;
      const dz = this.playerZ - cop.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 260) {
        const spot = this.nearestRoadPoint(
          this.playerX - Math.sin(this.playerYaw) * 55,
          this.playerZ - Math.cos(this.playerYaw) * 55
        );
        const res = this.resolveCollisions(spot.x, spot.z, 1.4);
        cop.x = res.x;
        cop.z = res.z;
      }
        // Far away: follow the road route in the correct lane (never come
      // head-on down the wrong side عكس). Close in: direct ram is fine.
      let tx = this.playerX;
      let tz = this.playerZ;
      if (dist > 30) {
        this.copRouteTimer -= dt;
        if (this.copRouteTimer <= 0) {
          this.copRouteTimer = 0.8;
          this.copRoute = computeNavRoute(
            { x: cop.x, z: cop.z },
            { x: this.playerX, z: this.playerZ },
            { x: Math.sin(cop.yaw), z: Math.cos(cop.yaw) }
          );
        }
        // Aim at a point ~20m along the route
        let acc = 0;
        for (let i = 1; i < this.copRoute.length; i++) {
          const a = this.copRoute[i - 1], b = this.copRoute[i];
          const seg = Math.hypot(b.x - a.x, b.z - a.z);
          if (acc + seg >= 20) {
            const tt = seg > 0 ? (20 - acc) / seg : 0;
            tx = a.x + (b.x - a.x) * tt;
            tz = a.z + (b.z - a.z) * tt;
            break;
          }
          acc += seg;
          tx = b.x; tz = b.z;
        }
      }
      const targetYaw = Math.atan2(tx - cop.x, tz - cop.z);
      let diff = targetYaw - cop.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate = 1.5 + stars * 0.22;
      cop.yaw += THREE.MathUtils.clamp(diff, -turnRate * dt, turnRate * dt);
      const maxChase = 21 + stars * 3.4; // 1 star gentle, 5 stars relentless
      const targetSpeed = dist > 8.5 ? Math.min(maxChase, 9 + dist * 0.4) : Math.max(0, (dist - 6.2) * 2.2);
      cop.speed = THREE.MathUtils.lerp(cop.speed, targetSpeed, Math.min(1, dt * 2.4));
      // Sub-stepped solid movement: police NEVER ghost through traffic,
      // parked cars or the player, at any speed. Blocked -> steer around
      // the car ahead if a side gap is free, else brake to a stop.
      const stepDist = Math.abs(cop.speed) * dt;
      const steps = Math.max(1, Math.ceil(stepDist / 0.4));
      for (let i = 0; i < steps; i++) {
        const tryYaw = (yaw: number) => {
          const tx2 = cop.x + (Math.sin(yaw) * cop.speed * dt) / steps;
          const tz2 = cop.z + (Math.cos(yaw) * cop.speed * dt) / steps;
          const r = this.resolveCollisions(tx2, tz2, 1.25, true);
          const savedYaw = cop.yaw;
          cop.yaw = yaw;
          const blocked = this.vehicleBlockedAt(cop, r.x, r.z);
          cop.yaw = savedYaw;
          return blocked ? null : r;
        };
        let r = tryYaw(cop.yaw);
        if (!r) {
          for (const off of [0.4, -0.4, 0.8, -0.8]) {
            r = tryYaw(cop.yaw + off);
            if (r) { cop.yaw += off * Math.min(1, dt * 3); break; }
          }
        }
        if (!r) { cop.speed *= 0.35; break; }
        cop.x = r.x;
        cop.z = r.z;
      }
      cop.wheelSpin += cop.speed * dt * 2.2;
      cop.visual.root.position.set(cop.x, 0.11, cop.z);
      cop.visual.root.rotation.y = cop.yaw;
      cop.visual.updateWheels(THREE.MathUtils.clamp(diff, -0.45, 0.45), cop.wheelSpin);
    }
  }

  private showToast(title: string, subtitle?: string, tone: 'gold' | 'info' | 'success' = 'info', amount?: number): void {
    this.toastCounter++;
    this.currentToast = { id: this.toastCounter, title, subtitle, tone, amount };
    this.toastTimer = 3.8;
  }

  // --- Collision Resolution (smooth wall sliding, city-scoped!) ---
  private resolveCollisions(x: number, z: number, radius: number, forVehicle = false): { x: number; z: number; hit: boolean } {
    const meta = CITIES[this.currentCity];
    const margin = 20;
    let rx = THREE.MathUtils.clamp(x, meta.centerX - meta.halfSize + margin, meta.centerX + meta.halfSize - margin);
    let rz = THREE.MathUtils.clamp(z, meta.centerZ - meta.halfSize + margin, meta.centerZ + meta.halfSize - margin);
    let hit = rx !== x || rz !== z;

    const activeBoxes = this.currentCity === 'riyadh'
      ? this.city.collidersBox
      : this.otherCities.colliders[this.currentCity];

    for (const b of activeBoxes) {
      if (b.vehicleOnly && !forVehicle) continue;
      const cx = THREE.MathUtils.clamp(rx, b.minX, b.maxX);
      const cz = THREE.MathUtils.clamp(rz, b.minZ, b.maxZ);
      const dx = rx - cx;
      const dz = rz - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        hit = true;
        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Inside box edge fallback
          const dl = Math.abs(rx - b.minX);
          const dr = Math.abs(b.maxX - rx);
          const dt = Math.abs(rz - b.minZ);
          const db = Math.abs(b.maxZ - rz);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) rx = b.minX - radius;
          else if (m === dr) rx = b.maxX + radius;
          else if (m === dt) rz = b.minZ - radius;
          else rz = b.maxZ + radius;
        }
      }
    }

    if (this.currentCity === 'riyadh') {
      for (const c of this.city.collidersCircle) {
        const dx = rx - c.x;
        const dz = rz - c.z;
        const minDist = c.r + radius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist && dSq > 0.0001) {
          hit = true;
          const d = Math.sqrt(dSq);
          const push = minDist - d;
          rx += (dx / d) * push;
          rz += (dz / d) * push;
        }
      }
    }

    // On foot, cars are solid too: never walk/stand inside a car body
    // («السيارة تدخل فيني»). Push the player circle out of every vehicle
    // OBB (parked, police, traffic) along the shallowest exit.
    if (!forVehicle) {
      const pushOutOfCar = (cx: number, cz: number, yaw: number, hl: number, hw: number) => {
        const dx = rx - cx;
        const dz = rz - cz;
        if (dx * dx + dz * dz > (hl + radius + 1) * (hl + radius + 1)) return;
        const fx = Math.sin(yaw);
        const fz = Math.cos(yaw);
        const sx = Math.cos(yaw);
        const sz = -Math.sin(yaw);
        const lx = dx * sx + dz * sz; // lateral
        const lz = dx * fx + dz * fz; // longitudinal
        const qx = THREE.MathUtils.clamp(lx, -hw, hw);
        const qz = THREE.MathUtils.clamp(lz, -hl, hl);
        const ex = lx - qx;
        const ez = lz - qz;
        const dSq = ex * ex + ez * ez;
        if (dSq > radius * radius) return;
        hit = true;
        if (dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          const push = radius - d;
          rx += ((ex / d) * sx + (ez / d) * fx) * push;
          rz += ((ex / d) * sz + (ez / d) * fz) * push;
        } else {
          // Centre inside the car: exit through the nearest side
          const dl = lx + hw;
          const dr = hw - lx;
          const db = lz + hl;
          const df = hl - lz;
          const m = Math.min(dl, dr, db, df);
          let nlx = lx;
          let nlz = lz;
          if (m === dl) nlx = -hw - radius;
          else if (m === dr) nlx = hw + radius;
          else if (m === db) nlz = -hl - radius;
          else nlz = hl + radius;
          rx = cx + nlx * sx + nlz * fx;
          rz = cz + nlx * sz + nlz * fz;
        }
      };
      for (const v of this.vehicles) {
        if (v === this.activeVehicle || v.city !== this.currentCity) continue;
        const h = this.vehicleHalf(v);
        pushOutOfCar(v.x, v.z, v.yaw, h.hl, h.hw);
      }
      const trafficCols = this.currentCity === 'riyadh'
        ? this.cityLife?.getTrafficColliders() ?? []
        : this.otherCities?.getTrafficColliders(this.currentCity) ?? [];
      for (const tc of trafficCols) {
        pushOutOfCar(tc.x, tc.z, tc.yaw, tc.hl, tc.hw);
      }
    }

    return { x: rx, z: rz, hit };
  }


  // --- Vehicle body vs buildings (v30): the WHOLE car is solid ---
  // The old circle test (radius = half width) let the nose/tail visually
  // sink ~1.2m into walls and slip through shop doorways. Now every corner
  // and edge midpoint of the oriented car body is pushed out of every
  // building box / pole circle, iterated so corners settle cleanly.
  // Cars can still use driveways, parking lots and the home garage door
  // (those openings have no vehicle-only footprint across them).
  private resolveVehicleBody(
    x: number, z: number, yaw: number, hl: number, hw: number
  ): { x: number; z: number; hit: boolean } {
    let rx = x;
    let rz = z;
    let hit = false;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const sx = Math.cos(yaw);
    const sz = -Math.sin(yaw);
    // local sample points: 4 corners, front/rear/side midpoints, centre
    const samples: Array<[number, number]> = [
      [hw, hl], [-hw, hl], [hw, -hl], [-hw, -hl],
      [0, hl], [0, -hl], [hw, 0], [-hw, 0], [0, 0],
    ];
    const activeBoxes = this.currentCity === 'riyadh'
      ? this.city.collidersBox
      : this.otherCities.colliders[this.currentCity];
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const [lx, lz] of samples) {
        const px = rx + lx * sx + lz * fx;
        const pz = rz + lx * sz + lz * fz;
        for (const b of activeBoxes) {
          if (b.maxX < rx - hl - 2 || b.minX > rx + hl + 2 || b.maxZ < rz - hl - 2 || b.minZ > rz + hl + 2) continue;
          if (px <= b.minX || px >= b.maxX || pz <= b.minZ || pz >= b.maxZ) continue;
          // sample point inside a solid: exit through the nearest face
          const dl = px - b.minX;
          const dr = b.maxX - px;
          const dn = pz - b.minZ;
          const ds = b.maxZ - pz;
          const m = Math.min(dl, dr, dn, ds);
          if (m === dl) rx -= dl + 0.02;
          else if (m === dr) rx += dr + 0.02;
          else if (m === dn) rz -= dn + 0.02;
          else rz += ds + 0.02;
          hit = true;
          moved = true;
        }
        if (this.currentCity === 'riyadh') {
          for (const c of this.city.collidersCircle) {
            if (Math.abs(c.x - rx) > hl + c.r + 2 || Math.abs(c.z - rz) > hl + c.r + 2) continue;
            const dx = px - c.x;
            const dz = pz - c.z;
            const dSq = dx * dx + dz * dz;
            if (dSq >= c.r * c.r || dSq < 0.0001) continue;
            const d = Math.sqrt(dSq);
            rx += (dx / d) * (c.r - d + 0.02);
            rz += (dz / d) * (c.r - d + 0.02);
            hit = true;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
    const meta = CITIES[this.currentCity];
    const margin = 20;
    const cx = THREE.MathUtils.clamp(rx, meta.centerX - meta.halfSize + margin, meta.centerX + meta.halfSize - margin);
    const cz = THREE.MathUtils.clamp(rz, meta.centerZ - meta.halfSize + margin, meta.centerZ + meta.halfSize - margin);
    if (cx !== rx || cz !== rz) hit = true;
    return { x: cx, z: cz, hit };
  }

  // --- Vehicle-vs-vehicle collision (OBB / SAT) ---
  // Cars used to interpenetrate: the player car had NO collision against
  // parked/police cars (this.vehicles), so «سيارة داخلة سيارة الشرطة».
  // Now every car is a solid oriented box; pairs are separated along the
  // minimum translation axis with bounce + damage, at any speed.
  private obbHit(
    ax: number, az: number, aYaw: number, aHl: number, aHw: number,
    bx: number, bz: number, bYaw: number, bHl: number, bHw: number
  ): { nx: number; nz: number; depth: number } | null {
    const dx = ax - bx;
    const dz = az - bz;
    const reach = aHl + bHl + 1;
    if (dx * dx + dz * dz > reach * reach) return null;
    const axes: Array<[number, number]> = [
      [Math.sin(aYaw), Math.cos(aYaw)], [Math.cos(aYaw), -Math.sin(aYaw)],
      [Math.sin(bYaw), Math.cos(bYaw)], [Math.cos(bYaw), -Math.sin(bYaw)],
    ];
    let bestDepth = Infinity;
    let bestNx = 0;
    let bestNz = 0;
    for (const [ux, uz] of axes) {
      const proj = (yaw: number, hl: number, hw: number) =>
        Math.abs(ux * Math.sin(yaw) + uz * Math.cos(yaw)) * hl +
        Math.abs(ux * Math.cos(yaw) - uz * Math.sin(yaw)) * hw;
      const dist = dx * ux + dz * uz;
      const overlap = proj(aYaw, aHl, aHw) + proj(bYaw, bHl, bHw) - Math.abs(dist);
      if (overlap <= 0) return null;
      if (overlap < bestDepth) {
        bestDepth = overlap;
        const sign = dist >= 0 ? 1 : -1;
        bestNx = ux * sign;
        bestNz = uz * sign;
      }
    }
    return { nx: bestNx, nz: bestNz, depth: bestDepth };
  }

  private vehicleHalf(v: LiveVehicle): { hl: number; hw: number } {
    return { hl: (v.spec.length / 2) * 0.97, hw: v.spec.width / 2 };
  }

  /** Would vehicle v at (x,z) overlap any other solid car? (anti-tunnel) */
  private vehicleBlockedAt(v: LiveVehicle, x: number, z: number): boolean {
    const h = this.vehicleHalf(v);
    for (const o of this.vehicles) {
      if (o === v || o.city !== this.currentCity) continue;
      const oh = this.vehicleHalf(o);
      if (this.obbHit(x, z, v.yaw, h.hl, h.hw, o.x, o.z, o.yaw, oh.hl, oh.hw)) return true;
    }
    const trafficCols = this.currentCity === 'riyadh'
      ? this.cityLife.getTrafficColliders()
      : this.otherCities.getTrafficColliders(this.currentCity);
    for (const tc of trafficCols) {
      if (this.obbHit(x, z, v.yaw, h.hl, h.hw, tc.x, tc.z, tc.yaw, tc.hl, tc.hw)) return true;
    }
    return false;
  }

  private syncVehicleVisual(v: LiveVehicle): void {
    v.visual.root.position.set(v.x, v.city === 'riyadh' ? 0.11 : 0.04, v.z);
    v.visual.root.rotation.y = v.yaw;
  }

  /** Separate all overlapping cars near the player; bounce + damage. */
  private separateVehicles(): void {
    const isPolice = (v: LiveVehicle) => this.currentCity === 'riyadh' && this.policeVehicles.includes(v);
    const cityTraffic = this.currentCity === 'riyadh'
      ? this.cityLife.getTrafficColliders()
      : this.otherCities.getTrafficColliders(this.currentCity);
    let activeImpact = 0;
    let activeHitX = 0;
    let activeHitZ = 0;
    let activeHitPolice = false;

    for (let iter = 0; iter < 3; iter++) {
      // Live vehicles (player / police / parked) pairwise in active city
      for (let i = 0; i < this.vehicles.length; i++) {
        const a = this.vehicles[i];
        if (a.city !== this.currentCity) continue;
        if (!isPolice(a) && a !== this.activeVehicle && Math.hypot(a.x - this.playerX, a.z - this.playerZ) > 80) continue;
        for (let j = i + 1; j < this.vehicles.length; j++) {
          const b = this.vehicles[j];
          if (b.city !== this.currentCity) continue;
          const aMoves = a === this.activeVehicle || isPolice(a);
          const bMoves = b === this.activeVehicle || isPolice(b);
          if (!aMoves && !bMoves) continue; // parked vs parked: leave as placed
          const ah = this.vehicleHalf(a);
          const bh = this.vehicleHalf(b);
          const hit = this.obbHit(a.x, a.z, a.yaw, ah.hl, ah.hw, b.x, b.z, b.yaw, bh.hl, bh.hw);
          if (!hit) continue;
          // Share the push: driven/police cars move more, parked cars shove a little
          const wa = a === this.activeVehicle ? 0.55 : isPolice(a) ? 0.6 : 0.4;
          const wb = b === this.activeVehicle ? 0.55 : isPolice(b) ? 0.6 : 0.4;
          const total = wa + wb;
          const pushA = (hit.depth * wa) / total + 0.01;
          const pushB = (hit.depth * wb) / total + 0.01;
          const ra = this.resolveCollisions(a.x + hit.nx * pushA, a.z + hit.nz * pushA, a.spec.width * 0.55, true);
          a.x = ra.x; a.z = ra.z;
          const rb = this.resolveCollisions(b.x - hit.nx * pushB, b.z - hit.nz * pushB, b.spec.width * 0.55, true);
          b.x = rb.x; b.z = rb.z;
          // Parked car gets shoved + slight yaw twist, like GTA
          if (!bMoves) b.yaw += (hit.nx * Math.cos(b.yaw) - hit.nz * Math.sin(b.yaw)) * hit.depth * 0.04;
          if (!aMoves) a.yaw -= (hit.nx * Math.cos(a.yaw) - hit.nz * Math.sin(a.yaw)) * hit.depth * 0.04;
          this.syncVehicleVisual(a);
          this.syncVehicleVisual(b);

          if (iter === 0) {
            for (const [v, other, nx, nz] of [
              [a, b, hit.nx, hit.nz],
              [b, a, -hit.nx, -hit.nz],
            ] as Array<[LiveVehicle, LiveVehicle, number, number]>) {
              if (v === this.activeVehicle) {
                const rel = Math.abs(v.speed) + (isPolice(other) ? Math.abs(other.speed) * 0.7 : 0);
                if (rel > activeImpact) {
                  activeImpact = rel;
                  activeHitX = other.x;
                  activeHitZ = other.z;
                  activeHitPolice = isPolice(other);
                }
                // Bounce cleanly without violent rubber-banding, keep sliding
                const vn = v.vx * nx + v.vz * nz;
                if (vn < 0) {
                  v.vx -= vn * nx * 1.12;
                  v.vz -= vn * nz * 1.12;
                }
                v.speed *= 0.58;
              } else if (isPolice(v)) {
                v.speed *= 0.55; // ramming pushes, never merges
              }
            }
          }
        }
      }

      // Player + police vs moving traffic cars (solid OBB in active city)
      const movers: LiveVehicle[] = [];
      if (this.activeVehicle && this.activeVehicle.city === this.currentCity) movers.push(this.activeVehicle);
      if (this.currentCity === 'riyadh') {
        for (const p of this.policeVehicles) movers.push(p);
      }
      for (const v of movers) {
        const h = this.vehicleHalf(v);
        for (const tc of cityTraffic) {
          const hit = this.obbHit(v.x, v.z, v.yaw, h.hl, h.hw, tc.x, tc.z, tc.yaw, tc.hl, tc.hw);
          if (!hit) continue;
          const r = this.resolveCollisions(v.x + hit.nx * (hit.depth + 0.01), v.z + hit.nz * (hit.depth + 0.01), v.spec.width * 0.55, true);
          v.x = r.x; v.z = r.z;
          this.syncVehicleVisual(v);
          if (iter === 0) {
            if (v === this.activeVehicle) {
              if (Math.abs(v.speed) > activeImpact) {
                activeImpact = Math.abs(v.speed);
                activeHitX = tc.x;
                activeHitZ = tc.z;
                activeHitPolice = false;
              }
              const vn = v.vx * hit.nx + v.vz * hit.nz;
              if (vn < 0) {
                v.vx -= vn * hit.nx * 1.12;
                v.vz -= vn * hit.nz * 1.12;
              }
              v.speed *= 0.58;
            } else {
              v.speed *= 0.55;
            }
          }
        }
      }
    }

    if (this.activeVehicle) {
      this.playerX = this.activeVehicle.x;
      this.playerZ = this.activeVehicle.z;
      if (activeImpact > 1.2) {
        this.applyCrashDamage(this.activeVehicle, activeImpact, activeHitX, activeHitZ);
        if (activeImpact > 7 && this.ramCrimeCooldown <= 0) {
          this.ramCrimeCooldown = 6;
          this.addCrime(activeHitPolice ? 3 : 2);
        }
      }
    } else {
      // On foot: never stand inside a parked or moving traffic car body
      for (const o of this.vehicles) {
        if (o.city !== this.currentCity) continue;
        const oh = this.vehicleHalf(o);
        const hit = this.obbHit(this.playerX, this.playerZ, this.playerYaw, 0.42, 0.42, o.x, o.z, o.yaw, oh.hl, oh.hw);
        if (hit) {
          const r = this.resolveCollisions(this.playerX + hit.nx * (hit.depth + 0.01), this.playerZ + hit.nz * (hit.depth + 0.01), 0.45);
          this.playerX = r.x;
          this.playerZ = r.z;
          this.player.root.position.set(this.playerX, this.playerY, this.playerZ);
        }
      }
      for (const tc of cityTraffic) {
        const hit = this.obbHit(this.playerX, this.playerZ, this.playerYaw, 0.42, 0.42, tc.x, tc.z, tc.yaw, tc.hl, tc.hw);
        if (hit) {
          const r = this.resolveCollisions(this.playerX + hit.nx * (hit.depth + 0.01), this.playerZ + hit.nz * (hit.depth + 0.01), 0.45);
          this.playerX = r.x;
          this.playerZ = r.z;
          this.player.root.position.set(this.playerX, this.playerY, this.playerZ);
        }
      }
    }
  }

  private getActiveMission() {
    return MISSIONS.find((m) => !this.save.completedMissions.includes(m.id)) ?? null;
  }

  // --- Main Render & Physics Loop ---
  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.fpsEstimate = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (this.screen !== 'paused') {
      this.elapsed += dt;

      // Time of day cycle
      if (this.save.settings.timeMode === 'auto') {
        this.hourOfDay = (this.hourOfDay + dt * 0.18) % 24; // ~2.2 min full cycle
      }

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.currentToast = null;
      }

      if (this.storeRobbedCooldown > 0) {
        this.storeRobbedCooldown = Math.max(0, this.storeRobbedCooldown - dt);
      }

      this.updateWanted(dt);
      if (this.ramCrimeCooldown > 0) this.ramCrimeCooldown -= dt;
      // Health slowly returns when nobody is hitting you
      if (this.playerHp < 100 && this.elapsed - this.lastHurtAt > 5) {
        this.playerHp = Math.min(100, this.playerHp + dt * 5);
      }

      if (!this.isDraggingLook) {
        this.timeSinceDrag += dt;
      }

      const focusX = this.activeVehicle ? this.activeVehicle.x : this.playerX;
      const focusZ = this.activeVehicle ? this.activeVehicle.z : this.playerZ;
      this.nightFactor = this.sky.update(this.hourOfDay, focusX, focusZ, this.currentCity);
      if (this.cityBankCooldown > 0) this.cityBankCooldown = Math.max(0, this.cityBankCooldown - dt);
      // RoomEnvironment IBL tuned so metallic clearcoat paint, chrome & glass gleam crisply
      // while asphalt/desert ground stays rich and grounded.
      this.scene.environmentIntensity = THREE.MathUtils.lerp(0.56, 0.16, this.nightFactor);
      this.updateHeadlightSpot();
      this.updateInteriorLight();
      this.city.setNightFactor(this.nightFactor, this.elapsed);
      const w = this.weather.update(dt, focusX, focusZ, this.scene, this.sky.sunLight, this.sky.hemiLight);
      this.currentRainIntensity = w.kind === 'rain' ? w.intensity : 0;
      this.currentWeatherLabel = WEATHER_LABELS[w.kind];
      if (w.changed && this.screen === 'playing') {
        this.showToast(WEATHER_LABELS[w.changed], w.changed === 'rain' ? 'الشوارع صارت مبللة وتلمع' : w.changed === 'sandstorm' ? 'انتبه، الرؤية ضعيفة' : '', 'info');
      }
      this.pollGamepad(dt);

      if (this.flightState?.active) {
        this.flightState.elapsed += dt;
        const p = Math.min(1, this.flightState.elapsed / this.flightState.duration);
        if (p >= 0.48 && !this.flightState.swapped) {
          this.flightState.swapped = true;
          this.applyCityVisibility(this.flightState.to);
        }
        const stageMeta = CITIES[p < 0.48 ? this.flightState.from : this.flightState.to];
        if (p < 0.48) {
          // Smooth takeoff: accelerate along runway -> rotate nose UP -> climb
          const t = p / 0.48;
          const climb = Math.max(0, t - 0.36) / 0.64;
          const jx = THREE.MathUtils.lerp(stageMeta.runwayStartX, stageMeta.runwayEndX + 190, t * t * 0.35 + t * 0.65);
          const jy = stageMeta.runwayY + climb * climb * 115;
          this.flightJet.position.set(jx, jy, stageMeta.runwayZ);
          this.flightJet.rotation.set(0, 0, climb * 0.22);
        } else {
          // Smooth landing glideslope: nose slightly UP flare (+0.07 rad) as wheels kiss the runway
          const t = (p - 0.48) / 0.52;
          const desc = Math.max(0, 1 - t / 0.78);
          const jx = THREE.MathUtils.lerp(stageMeta.runwayStartX - 180, stageMeta.runwayEndX - 15, t);
          const jy = stageMeta.runwayY + desc * desc * 105;
          this.flightJet.position.set(jx, jy, stageMeta.runwayZ);
          this.flightJet.rotation.set(0, 0, 0.07 * desc);
        }
        if (p >= 1) {
          const dest = this.flightState.to;
          const dm = CITIES[dest];
          this.flightState = null;
          this.flightJet.visible = false;
          this.player.root.visible = true;
          this.playerX = dm.arrivalX;
          this.playerZ = dm.arrivalZ;
          this.playerY = 0;
          this.playerYaw = dm.arrivalYaw;
          this.walkCamYaw = dm.arrivalYaw;
          this.camYawOffset = 0;
          this.player.root.position.set(this.playerX, 0, this.playerZ);
          this.player.root.rotation.y = this.playerYaw;
          this.audio.playMissionComplete();
          this.persistProgress();
          this.showToast(`أهلاً بك في ${dm.name} ${dm.emoji}`, `${dm.airportName} — سياراتك تنتظرك بالمواقف!`, 'gold');
          this.pushSnapshot();
        }
      } else if (this.screen === 'playing') {
        this.updateGameplay(dt);
      }

      this.otherCities.update(this.elapsed, this.currentCity, this.nightFactor, focusX, focusZ);

      // Animate traffic & pedestrians when in Riyadh
      if (this.currentCity === 'riyadh' && !this.flightState?.active) {
        this.cityLife.update(dt, focusX, focusZ, this.city.signalPhase(this.elapsed), this.nightFactor, this.elapsed,
          this.vehicles.filter((v) => v.city === 'riyadh').map((v) => ({ x: v.x, z: v.z, yaw: v.yaw, hl: v.spec.length / 2, hw: v.spec.width / 2 })));
      }
      if (this.crashCooldown > 0) this.crashCooldown -= dt;
      this.updateSparks(dt);

      this.updateRemotePlayers(dt);

      // Animate doors
      for (const d of this.city.doors) {
        d.openAmount = THREE.MathUtils.lerp(d.openAmount, d.targetOpen, Math.min(1, dt * 6));
        d.pivot.rotation.y = -d.openAmount * 1.45;
      }

      // Update vehicle lights, police siren flashers, openable doors & realistic suspension
      for (const v of this.vehicles) {
        const isBraking = v === this.activeVehicle && (this.keys['KeyS'] || this.keys['ArrowDown'] || this.keys['Space'] || this.touchInput.brake);
        v.visual.setLights(this.headlightsManual && v === this.activeVehicle, isBraking, this.nightFactor);
        v.visual.updateSpecial(this.elapsed);

        if (v.doorAutoCloseAt > 0 && this.elapsed >= v.doorAutoCloseAt) {
          v.doorOpenTarget = 0;
          v.doorAutoCloseAt = 0;
        }
        if (Math.abs(v.doorOpenCurrent - v.doorOpenTarget) > 0.004) {
          v.doorOpenCurrent = THREE.MathUtils.damp(v.doorOpenCurrent, v.doorOpenTarget, 8, dt);
          v.visual.setDoorsOpen?.(v.doorOpenCurrent, v.doorOpenCurrent * 0.9);
        }

        // Real sprung chassis suspension: nose dive on braking, squat on accel, body roll on turns, road heave
        const accelG = dt > 0.001 ? THREE.MathUtils.clamp((v.speed - v.prevSpeed) / dt / 18, -1.2, 1.2) : 0;
        v.prevSpeed = v.speed;
        const speedAbs = Math.abs(v.speed);
        const isSoft = v.spec.category === 'luxury_suv_box' || v.spec.category === 'luxury_suv_sleek' || v.spec.category === 'expedition_suv' || v.spec.category === 'patrol_suv' || v.spec.category === 'family_mpv' || v.spec.category === 'pickup';
        const rollScale = isSoft ? 0.075 : v.spec.category === 'wedge_verde' || v.spec.category === 'hyper_azraq' ? 0.022 : 0.042;
        const pitchScale = isSoft ? 0.048 : 0.026;
        const targetPitch = -accelG * pitchScale; // +speed accel => rear squat (-X), brake => nose dive (+X)
        const targetRoll = -THREE.MathUtils.clamp(v.steerAngle * (speedAbs / 14), -1, 1) * rollScale;
        v.suspPitch = THREE.MathUtils.damp(v.suspPitch, targetPitch, 9, dt);
        v.suspRoll = THREE.MathUtils.damp(v.suspRoll, targetRoll, 8, dt);
        const heave = speedAbs > 0.6 ? Math.sin(this.elapsed * (8 + speedAbs * 0.35) + v.uid) * Math.min(0.02, speedAbs * 0.0009) : 0;
        v.visual.updateSuspension?.(v.suspPitch, v.suspRoll, heave);
      }

      // Update mission / waypoint 3D beacon
      const activeMission = this.getActiveMission();
      const target = this.customWaypoint ?? (activeMission ? { id: activeMission.id, name: activeMission.targetName, x: activeMission.targetX, z: activeMission.targetZ, kind: 'mission' as const } : null);
      if (target) {
        // Beacon stands at the entrance on the sidewalk, never inside.
        const doorPt = entrancePoint(target, this.currentCity);
        this.beaconGroup.visible = true;
        this.beaconGroup.position.set(doorPt.x, 0, doorPt.z);
        this.beaconRing.scale.setScalar(0.92 + Math.sin(this.elapsed * 3.5) * 0.08);
      } else {
        this.beaconGroup.visible = false;
      }
      // Ground arrow line to the destination; clear custom waypoint on arrival
      const wpDoor = this.customWaypoint ? entrancePoint(this.customWaypoint, this.currentCity) : null;
      if (
        this.customWaypoint && wpDoor &&
        Math.hypot(this.playerX - wpDoor.x, this.playerZ - wpDoor.z) < 14
      ) {
        this.customWaypoint = null;
        this.showToast('وصلت 🏁', 'وصلت وجهتك', 'success');
        this.pushSnapshot();
      }
      const navTarget = this.customWaypoint ?? (activeMission ? { x: activeMission.targetX, z: activeMission.targetZ } : null);
      this.navLine.setTarget(navTarget, this.currentCity);
      this.navLine.update(
        this.playerX,
        this.playerZ,
        dt,
        this.elapsed,
        this.activeVehicle ? this.activeVehicle.yaw : this.playerYaw,
        this.wantedLevel > 0
      );

      this.updateCamera(dt);
    }

    this.renderer.render(this.scene, this.camera);

    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.065) {
      this.snapshotAccum = 0;
      this.pushSnapshot();
    }

    if (this.isSoftwareGl) {
      this.scheduleAfterDraw();
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private scheduleAfterDraw(): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(this.tick, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateGameplay(dt: number): void {
    let isMovingOnFoot = false;
    let isSprinting = false;
    let slipAmount = 0;

    if (this.fineCooldown > 0) this.fineCooldown = Math.max(0, this.fineCooldown - dt);

    if (this.ridingWithId) {
      const rp = this.remotePlayers.get(this.ridingWithId);
      if (!rp || !rp.state.driving) {
        this.exitRideAlong();
      } else {
        this.playerX = rp.char.root.position.x;
        this.playerZ = rp.char.root.position.z;
        this.playerY = rp.char.root.position.y;
        this.playerYaw = rp.char.root.rotation.y;
        this.player.root.position.set(this.playerX, this.playerY, this.playerZ);
        this.player.root.rotation.y = this.playerYaw;
        this.interactPrompt = {
          type: 'ride_friend',
          label: `انزل من سيارة ${rp.state.name}`,
          sublabel: 'راكب حالياً',
          targetId: this.ridingWithId,
        };
      }
      this.audio.update(dt, false, null, 0, 0, false, false, false, false, this.currentRainIntensity);
      return;
    }

    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const spec = v.spec;

      const throttle = this.keys['KeyW'] || this.keys['ArrowUp'] || this.touchInput.throttle || this.padThrottle > 0.12;
      const brakeOrRev = this.keys['KeyS'] || this.keys['ArrowDown'] || this.touchInput.brake || this.touchInput.reverse || this.padBrake > 0.12;
      const handbrake = this.keys['Space'] || this.touchInput.handbrake;
      const nitro = (this.touchInput.nitro || this.keys['ShiftLeft'] || this.keys['ShiftRight']) && throttle;
      let steerInput = this.touchInput.steer + this.padSteer;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) steerInput -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) steerInput += 1;
      steerInput = THREE.MathUtils.clamp(steerInput, -1, 1);

      // Real tuning upgrades from Garage/Shop
      const upgrades = this.save.ownedUpgrades;
      const speedBoost = (upgrades.includes('turbo_kit') ? 1.14 : 1) * (upgrades.includes('upgrade_engine') ? 1.12 : 1);
      const brakeBoost = upgrades.includes('upgrade_brakes') ? 1.25 : 1;
      const fuelEcon = upgrades.includes('upgrade_tank') ? 0.58 : 1;

      const damage01 = this.vehicleDamageOf(spec.id) / 100;
      const maxSpeedMs = ((spec.topSpeed * speedBoost * (nitro ? 1.18 : 1)) / 3.6) * (1 - damage01 * 0.6); // 100% damage crawls at 40%

      // Real fuel consumption per vehicle (0..100)
      if (!this.save.vehicleFuel) this.save.vehicleFuel = {};
      let curFuel = this.fuelOf(spec.id);
      if (throttle && curFuel > 0) {
        const burnRate = (spec.engineType === 'v12' ? 0.55 : spec.engineType === 'v8' ? 0.45 : 0.34) * fuelEcon;
        curFuel = Math.max(0, curFuel - burnRate * dt * (0.4 + Math.min(1, Math.abs(v.speed) / 35)));
        this.save.vehicleFuel[spec.id] = curFuel;
        this.fuelSaveAccum += dt;
        if (this.fuelSaveAccum >= 4) {
          this.fuelSaveAccum = 0;
          this.persistProgress();
        }
        if (curFuel < 15 && !this.lowFuelWarned) {
          this.lowFuelWarned = true;
          this.showToast('البنزين قرب يخلص ⛽', 'توجّه لأقرب محطة بنزين لتعبئة التانكي', 'gold');
        }
      }

      const hasFuel = curFuel > 0.2;
      if (throttle && hasFuel) {
        // Gradual natural acceleration tapering smoothly toward top speed.
        const speedRatio = Math.min(1, Math.max(0, v.speed) / Math.max(1, maxSpeedMs));
        const taper = 1 - Math.pow(speedRatio, 1.6) * 0.78; // strong taper: fast launch, slow climb to top speed
        const pedalScale = this.padThrottle > 0.12 && !this.touchInput.throttle && !this.keys['KeyW'] && !this.keys['ArrowUp']
          ? 0.35 + this.padThrottle * 0.65
          : 1;
        // If reversing while pressing gas, brake smoothly to forward first.
        const accelMul = v.speed < -0.4 ? 1.55 : 1;
        v.speed += spec.physicsAccel * accelMul * speedBoost * (nitro ? 1.65 : 1) * (1 - damage01 * 0.4) * taper * dt * pedalScale;
      } else if (brakeOrRev && (hasFuel || v.speed > 0.8)) {
        if (v.speed > 0.8) {
          // Firm progressive braking to bring the car to a crisp halt.
          v.speed = Math.max(0, v.speed - spec.physicsBrake * brakeBoost * dt);
        } else if (hasFuel) {
          v.speed -= spec.physicsAccel * 0.52 * dt; // Smooth reverse gear
        }
      } else {
        // Natural engine braking & rolling resistance that brings the car to a FULL stop!
        v.speed *= Math.exp(-0.45 * dt); if (Math.abs(v.speed)>0) v.speed -= Math.sign(v.speed)*Math.min(Math.abs(v.speed), 0.7*dt); // gentle coast
        if (Math.abs(v.speed) < 0.35) {
          v.speed = 0;
          v.vx = 0;
          v.vz = 0;
        }
      }
      if (!hasFuel && throttle && this.fineCooldown <= 0) {
        this.fineCooldown = 5;
        this.showToast('خلص البنزين! ⛽', 'انزل أو روح محطة البنزين لتعبئة السيارة', 'gold');
      }

      // Speeding traffic fine when blazing > 145 km/h near a patrol car in Riyadh
      const speedNowKmh = Math.abs(v.speed) * 3.6;
      if (this.currentCity === 'riyadh' && speedNowKmh > 145 && this.fineCooldown <= 0) {
        for (const pc of this.policeVehicles) {
          if (pc === v) continue;
          if (Math.hypot(pc.x - v.x, pc.z - v.z) < 42) {
            this.fineCooldown = 14;
            const fine = 350;
            this.save.trafficFines = (this.save.trafficFines ?? 0) + fine;
            this.persistProgress();
            this.addCrime(1);
            this.showToast('مخالفة سرعة 🚔', `سُجلت مخالفة ${fine} عملة — ادفعها بمركز الشرطة`, 'gold');
            break;
          }
        }
      }

      if (handbrake) {
        v.speed *= Math.exp(-1.9 * dt);
        if (Math.abs(v.speed) < 0.3) {
          v.speed = 0;
          v.vx = 0;
          v.vz = 0;
        }
      }

      v.speed = THREE.MathUtils.clamp(v.speed, -8.3, maxSpeedMs); // reverse capped ~30 km/h

      // Frame-rate independent smooth steering with crisp cornering and zero reverse-flip jitter.
      const targetSteer = -steerInput * 0.48;
      v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteer, steerInput === 0 ? 7.5 : 10.5, dt);
      const absSpeed = Math.abs(v.speed);
      const speedFactor = absSpeed < 0.08 && !throttle && !brakeOrRev
        ? 0
        : THREE.MathUtils.clamp(absSpeed / 5.5, 0, 1);
      const highSpeedCalm = 1 / (1 + absSpeed / 38); // responsive in corners, calm on highways
      const turnDir = THREE.MathUtils.clamp(v.speed / 1.4, -1, 1);
      const yawRate = -steerInput * spec.physicsTurn * (1 - damage01 * 0.3) * speedFactor * highSpeedCalm * turnDir * (handbrake ? 1.32 : 1);
      v.yaw += yawRate * dt;

      // Smooth frame-rate independent lateral grip physics (no jitter/drifting on stop)
      const forwardX = Math.sin(v.yaw);
      const forwardZ = Math.cos(v.yaw);
      const targetVx = forwardX * v.speed;
      const targetVz = forwardZ * v.speed;
      const grip = handbrake ? 2.8 : spec.physicsGrip;
      v.vx = THREE.MathUtils.damp(v.vx, targetVx, grip, dt);
      v.vz = THREE.MathUtils.damp(v.vz, targetVz, grip, dt);
      if (v.speed === 0 && Math.hypot(v.vx, v.vz) < 0.15) {
        v.vx = 0;
        v.vz = 0;
      }

      slipAmount = Math.hypot(v.vx - targetVx, v.vz - targetVz) / 9;

      // Sub-stepped movement: at top speed a frame moves ~6m, which used to
      // tunnel through thin walls into buildings. Steps of <=0.45m + the
      // vehicle-only doorway blockers make buildings fully solid for cars.
      const stepDist = Math.hypot(v.vx, v.vz) * dt;
      const steps = Math.max(1, Math.ceil(stepDist / 0.35));
      let res = { x: v.x, z: v.z, hit: false };
      for (let i = 0; i < steps; i++) {
        const sx = res.x + (v.vx * dt) / steps;
        const sz = res.z + (v.vz * dt) / steps;
        const half = this.vehicleHalf(v);
        const r = this.resolveVehicleBody(sx, sz, v.yaw, half.hl, half.hw);
        // Solid cars: never step inside another vehicle, at any speed
        if (this.vehicleBlockedAt(v, r.x, r.z)) {
          res = { x: res.x, z: res.z, hit: true };
          break;
        }
        res = { x: r.x, z: r.z, hit: res.hit || r.hit };
        if (r.hit) break;
      }

      // SIDEWALK CURB check applies in Riyadh street grid; Jeddah & Dubai are open boulevards.
      if (this.currentCity === 'riyadh') {
        const curbMargin = Math.max(1.0, spec.width * 0.5);
        const onRoadNow = isOnDrivableSurface(v.x, v.z, curbMargin);
        const onRoadNext = isOnDrivableSurface(res.x, res.z, curbMargin);
        if (!onRoadNext && onRoadNow && Math.abs(v.speed) > 9) {
          if (isOnDrivableSurface(res.x, v.z, curbMargin)) {
            res = { x: res.x, z: v.z, hit: true };
            v.vz *= -0.1;
            v.speed *= 0.92;
          } else if (isOnDrivableSurface(v.x, res.z, curbMargin)) {
            res = { x: v.x, z: res.z, hit: true };
            v.vx *= -0.1;
            v.speed *= 0.92;
          } else {
            v.speed = Math.sign(v.speed) * Math.min(Math.abs(v.speed), 4.5);
            v.vx *= 0.45;
            v.vz *= 0.45;
          }
        } else if (!onRoadNext) {
          const crawl = 5.5;
          if (Math.abs(v.speed) > crawl) v.speed = Math.sign(v.speed) * crawl;
        }
      }

      // UNSTUCK ASSIST: throttle/reverse held but barely moving (wedged on a
      // curb, pole or wall) -> gentle nudge toward the nearest road point,
      // and steering works at crawl speed so you can always turn out.
      const tryingToMove = throttle || brakeOrRev;
      if (this.currentCity === 'riyadh' && tryingToMove && Math.abs(v.speed) < 1.1) {
        this.stuckTimer += dt;
        if (this.stuckTimer > 0.7) {
          const spot = this.nearestRoadPoint(v.x, v.z);
          const ux = spot.x - v.x;
          const uz = spot.z - v.z;
          const ud = Math.hypot(ux, uz);
          if (ud > 0.4) {
            const push = Math.min(ud, 3.2 * dt);
            const nudged = this.resolveCollisions(v.x + (ux / ud) * push, v.z + (uz / ud) * push, spec.width * 0.55, true);
            res = { x: nudged.x, z: nudged.z, hit: res.hit };
          }
          v.speed += (throttle ? 1 : -1) * 2.6 * dt;
        }
      } else {
        this.stuckTimer = 0;
      }

      if (res.hit) {
        if (Math.abs(v.speed) > 1.5) {
          this.applyCrashDamage(v, Math.abs(v.speed), res.x, res.z);
        }
        v.speed *= 0.68;
        v.vx *= 0.68;
        v.vz *= 0.68;
      }

      const cityMeta = CITIES[this.currentCity];
      const pad = 20;
      v.x = THREE.MathUtils.clamp(res.x, cityMeta.centerX - cityMeta.halfSize + pad, cityMeta.centerX + cityMeta.halfSize - pad);
      v.z = THREE.MathUtils.clamp(res.z, cityMeta.centerZ - cityMeta.halfSize + pad, cityMeta.centerZ + cityMeta.halfSize - pad);
      v.wheelSpin += v.speed * dt * 2.2;
      v.visual.root.position.set(v.x, v.city === 'riyadh' ? 0.11 : 0.04, v.z);
      v.visual.root.rotation.y = v.yaw;
      v.visual.updateWheels(v.steerAngle, v.wheelSpin);

      this.playerX = v.x;
      this.playerZ = v.z;
      this.playerYaw = v.yaw;
      this.player.updateAnimation(dt, 0, false, true, true);
      this.insideBusinessName = null;
    } else {
      // Third-person walking / sprinting / jumping
      let ix = this.touchInput.moveX + this.padMoveX;
      let iy = this.touchInput.moveY + this.padMoveY;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) iy += 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) iy -= 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) ix -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) ix += 1;

      const mag = Math.hypot(ix, iy);
      isSprinting = this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchInput.sprint || this.padSprint;
      // Analog speed: a small stick push walks slowly, full push = full
      // speed (before, ANY push past the deadzone ran at full speed, which
      // felt too strong with the PlayStation stick). Keyboard = mag 1.
      const analog = Math.min(1, mag);
      const moveSpeed = (isSprinting ? 11.2 : 6.0) * (0.3 + 0.7 * analog);

      if (mag > 0.08) {
        isMovingOnFoot = true;
        ix /= Math.max(1, mag);
        iy /= Math.max(1, mag);

        // Move cleanly relative to the STEADY walkCamYaw (never feeds back into camera rotation!)
        const fwdX = Math.sin(this.walkCamYaw);
        const fwdZ = Math.cos(this.walkCamYaw);
        const rightX = -fwdZ;
        const rightZ = fwdX;

        const dirX = fwdX * iy + rightX * ix;
        const dirZ = fwdZ * iy + rightZ * ix;
        const nx = this.playerX + dirX * moveSpeed * dt;
        const nz = this.playerZ + dirZ * moveSpeed * dt;

        const res = this.resolveCollisions(nx, nz, 0.55);
        this.playerX = res.x;
        this.playerZ = res.z;

        // Free turning: character smoothly faces the stick direction
        // (camera-relative), with a comfortable max turn rate instead of
        // the old near-instant snap that felt hard and too strong.
        const targetYaw = Math.atan2(dirX, dirZ);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = (isSprinting ? 8.5 : 7.0) * dt;
        const step = diff * Math.min(1, dt * 8);
        this.playerYaw += THREE.MathUtils.clamp(step, -maxTurn, maxTurn);
      }

      // Knockback when a bot lands a hit
      if (Math.abs(this.knockVx) > 0.05 || Math.abs(this.knockVz) > 0.05) {
        const kres = this.resolveCollisions(
          this.playerX + this.knockVx * dt,
          this.playerZ + this.knockVz * dt,
          0.55
        );
        this.playerX = kres.x;
        this.playerZ = kres.z;
        const decay = Math.exp(-5.5 * dt);
        this.knockVx *= decay;
        this.knockVz *= decay;
      }

      // Jump & gravity
      if ((this.keys['Space'] || this.touchInput.jump) && this.isGrounded) {
        this.playerVy = 8.4;
        this.isGrounded = false;
        this.touchInput.jump = false;
      }
      this.playerVy -= 21 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
        this.isGrounded = true;
      }

      // Solid bodies for ALL characters in the active city: player cannot walk through anyone
      {
        const npcs = this.currentCity === 'riyadh'
          ? [
              ...this.neighbors.map((n) => ({ x: n.x, z: n.z })),
              ...this.officers.map((o) => ({ x: o.x, z: o.z })),
              ...this.bots.getPositions(),
              ...this.cityLife.getPedestrianPositions(),
            ]
          : this.otherCities.getNpcPositions();
        for (const n of npcs) {
          const dx = this.playerX - n.x;
          const dz = this.playerZ - n.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.95) {
            const ux = d > 0.01 ? dx / d : Math.sin(this.playerYaw + Math.PI / 2);
            const uz = d > 0.01 ? dz / d : Math.cos(this.playerYaw + Math.PI / 2);
            const res = this.resolveCollisions(n.x + ux * 0.95, n.z + uz * 0.95, 0.55);
            this.playerX = res.x;
            this.playerZ = res.z;
          }
        }
      }
      this.player.root.position.set(this.playerX, this.playerY, this.playerZ);
      this.player.root.rotation.y = this.playerYaw;
      this.player.updateAnimation(dt, isMovingOnFoot ? moveSpeed : 0, isSprinting, this.isGrounded, false);

      // Check if player walked inside an interior business!
      let inside: string | null = null;
      for (const d of this.city.doors) {
        if (d.interiorCenter && d.interiorRadius) {
          const dist = Math.hypot(this.playerX - d.interiorCenter.x, this.playerZ - d.interiorCenter.z);
          if (dist < d.interiorRadius) {
            inside = d.business.name;
            break;
          }
        }
      }
      this.insideBusinessName = inside;
    }

    this.updatePoliceChase(dt);
    this.separateVehicles();

    // Bots wander; sudden «هيه ورع وش عندك تناظر؟» encounters
    this.bots.update(
      dt,
      this.playerX,
      this.playerZ,
      !!this.activeVehicle,
      this.activeVehicle ? Math.abs(this.activeVehicle.speed) : 0,
      (x, z, r) => this.resolveCollisions(x, z, r),
      (ev) => {
        if (this.activeVehicle) {
          this.showToast('البوت يضرب سيارتك! 😡', 'امش بسرعة أو انزل واضربه', 'info');
          return;
        }
        this.playerHp = Math.max(0, this.playerHp - (ev.weapon === 'cane' ? 9 : 7));
        this.lastHurtAt = this.elapsed;
        this.knockVx = ev.dirX * 6.5;
        this.knockVz = ev.dirZ * 6.5;
        this.audio.playHorn();
        if (this.playerHp <= 0) {
          this.playerHp = 100;
          this.clearWanted('respawn');
          this.playerX = PLAYER_SPAWN.x;
          this.playerZ = PLAYER_SPAWN.z; // right inside your house in حي البحيرة
          this.playerY = 0;
          this.playerYaw = PLAYER_SPAWN.yaw;
          this.walkCamYaw = PLAYER_SPAWN.yaw;
          this.player.root.position.set(this.playerX, 0, this.playerZ);
          this.showToast('طيّحوك البوتات! 😵', 'صحيت داخل بيتك في حي البحيرة 🏡، صحتك كاملة', 'gold');
        } else {
          this.showToast(
            ev.weapon === 'cane' ? 'البوت ضربك بالخيزرانة! 🎋' : 'البوت ضربك بالشبشب! 🩴',
            `صحتك ${Math.round(this.playerHp)} — اضربه بزر «اضرب»`,
            'info'
          );
        }
        this.pushSnapshot();
      },
      this.walkCamYaw
    );

    this.updateNeighbors(dt);
    this.updateOfficers(dt);
    this.city.updateGarageDoor(this.playerX, this.playerZ, dt);

    // Update nearby interact prompt
    this.updateInteractPrompt();

    // Check mission completions
    this.checkMissions();

    // Update procedural audio engine & live radio sequencer
    const speedNorm = this.activeVehicle ? Math.min(1, Math.abs(this.activeVehicle.speed) / (this.activeVehicle.spec.topSpeed / 3.6)) : 0;
    this.audio.update(
      dt,
      !!this.activeVehicle,
      this.activeVehicle ? this.activeVehicle.spec : null,
      speedNorm,
      slipAmount,
      isMovingOnFoot,
      isSprinting,
      !!this.insideBusinessName,
      false,
      this.currentRainIntensity
    );
  }

  private updateInteractPrompt(): void {
    // Workshop repair prompt (driving or on foot) when the car is damaged.
    const workshop = this.nearestWorkshop();
    const damageCar = this.activeVehicle
      ?? this.vehicles.find((x) => x.spec.id === this.save.selectedVehicleId)
      ?? null;
    if (workshop && workshop.dist < 24 && damageCar) {
      const damage = this.vehicleDamageOf(damageCar.spec.id);
      if (damage > 0) {
        this.interactPrompt = {
          type: 'repair',
          label: `صلّح السيارة 🔧 (${damage}%)`,
          sublabel: `${workshop.name} · ${this.repairCost(damage).toLocaleString()} عملة`,
          targetId: damageCar.spec.id,
        };
        return;
      }
    }
    // Airport main entrance gatehouse & terminal boarding doors (accessible on foot & by car!)
    const curAirport = CITIES[this.currentCity];
    const distGate = Math.hypot(this.playerX - curAirport.gateX, this.playerZ - curAirport.gateZ);
    if (distGate < (this.activeVehicle ? 22 : 16)) {
      this.interactPrompt = {
        type: 'airport_gate',
        label: 'ادخل المطار وسافر ✈️',
        sublabel: this.currentCity === 'riyadh' ? 'رحلات إلى جدة · دبي · الكويت' : 'ارجع للرياض أو سافر لمدينة ثانية',
        targetId: curAirport.id,
      };
      return;
    }
    // Enterable walk-in shops in Jeddah, Dubai & Kuwait (accessible right inside or at the open front doorway!)
    if (this.currentCity !== 'riyadh') {
      const cityShops = this.otherCities.shopTriggers[this.currentCity];
      for (const s of cityShops) {
        if (s.category !== 'gas' && this.activeVehicle) continue;
        if (Math.hypot(this.playerX - s.x, this.playerZ - s.z) < s.radius) {
          this.interactPrompt = {
            type: 'city_shop',
            label: s.promptLabel,
            sublabel: s.sublabel,
            targetId: s.id,
          };
          return;
        }
      }
    }
    // Gas station, Hospital & Police Station (accessible both driving & on foot!)
    if (this.currentCity === 'riyadh') {
      for (const b of BUSINESSES) {
        const d = Math.hypot(this.playerX - b.x, this.playerZ - b.z);
        if (b.category === 'gas_station' && d < 24) {
          this.interactPrompt = {
            type: 'fuel',
            label: 'عبّي بنزين ⛽',
            sublabel: `مستوى الوقود الحالي: ${Math.round(this.fuelOf(this.activeVehicle ? this.activeVehicle.spec.id : this.save.selectedVehicleId))}%`,
            targetId: b.id,
          };
          return;
        }
        if (b.category === 'hospital' && d < 24) {
          this.interactPrompt = {
            type: 'hospital_heal',
            label: 'مستشفى الرياض 🏥',
            sublabel: this.playerHp < 100 ? 'علاج فوري وإعادة الصحة ١٠٠٪' : 'صحتك ممتازة',
            targetId: b.id,
          };
          return;
        }
        if (b.category === 'police_station' && d < 24) {
          const fines = Math.round(this.save.trafficFines ?? 0);
          this.interactPrompt = {
            type: 'police_fines',
            label: 'مركز شرطة الرياض 🚔',
            sublabel: fines > 0 ? `سداد المخالفات: ${fines.toLocaleString()} عملة` : 'سجلك المروري نظيف',
            targetId: b.id,
          };
          return;
        }
      }
    }
    if (this.activeVehicle) {
      this.interactPrompt = null;
      return;
    }

    // Ride along as passenger with a driving friend nearby!
    for (const [peerId, rp] of this.remotePlayers) {
      if (!rp.state.driving) continue;
      if (Math.hypot(this.playerX - rp.char.root.position.x, this.playerZ - rp.char.root.position.z) < 6.8) {
        this.interactPrompt = {
          type: 'ride_friend',
          label: `اركب مع ${rp.state.name} 🚗`,
          sublabel: 'الركوب المشترك مع صديقك',
          targetId: peerId,
        };
        return;
      }
    }

    // Interior mission task: must be INSIDE the building on foot.
    const taskMission = this.getActiveMission();
    if (taskMission?.interiorTask && this.insideBusinessName === taskMission.interiorTask.businessName) {
      this.interactPrompt = {
        type: 'interior_task',
        label: taskMission.interiorTask.promptLabel,
        sublabel: taskMission.title,
        targetId: taskMission.id,
      };
      return;
    }

    // Inside Al-Riyadh Bank: offer cash withdrawal action on foot!
    if (this.insideBusinessName === 'بنك الرياض') {
      this.interactPrompt = {
        type: 'bank_action',
        label: this.bankWithdrawn ? 'اسحب مرة ثانية' : 'اسحب فلوس',
        sublabel: '+$1,500 · بنك الرياض',
        targetId: 'al_riyadh_bank',
      };
      return;
    }

    // At the milk fridge inside the supermarket: physically take the milk
    if (this.insideBusinessName === 'سوبرماركت الرياض' &&
        Math.hypot(this.playerX - MILK_POINT.x, this.playerZ - MILK_POINT.z) < 3.6) {
      this.interactPrompt = {
        type: 'take_milk',
        label: 'اخذ الحليب 🥛',
        sublabel: 'من ثلاجة الحليب',
        targetId: 'milk',
      };
      return;
    }

    // Inside Riyadh Fresh Market (Grocery Store): offer Rob Register interaction!
    if (this.insideBusinessName === 'سوبرماركت الرياض') {
      this.interactPrompt = {
        type: 'rob_store',
        label: this.storeRobbedCooldown > 0 ? 'الكاشير فاضي' : 'اسرق الكاشير',
        sublabel: this.storeRobbedCooldown > 0 ? `يرجع بعد ${Math.ceil(this.storeRobbedCooldown)} ثانية` : '+$4,500 · خطر عالي',
        targetId: 'fresh_market',
      };
      return;
    }

    // حي البحيرة: buy the house / sleep in your bed / greet a neighbor
    if (!this.save.ownedHouse && Math.hypot(this.playerX - HOME.doorX, this.playerZ - HOME.doorZ) < 6) {
      this.interactPrompt = {
        type: 'buy_house',
        label: `اشتري البيت 🏠 ${HOME.price.toLocaleString()}`,
        sublabel: 'بيت + كراج سيارات ملتصق + جيران وبحيرة',
        targetId: 'home',
      };
      return;
    }
    if (this.save.ownedHouse && Math.hypot(this.playerX - HOME.bedX, this.playerZ - HOME.bedZ) < 4.2) {
      this.interactPrompt = {
        type: 'sleep_bed',
        label: 'نام 🛏️',
        sublabel: 'اصحى الصباح بصحّة كاملة',
        targetId: 'bed',
      };
      return;
    }
    if (
      Math.hypot(this.playerX - HOME.garageX, this.playerZ - HOME.garageZ) < 11 ||
      Math.hypot(this.playerX - HOME.garageX, this.playerZ - (HOME.garageZ - 14)) < 7
    ) {
      this.interactPrompt = {
        type: 'garage',
        label: 'افتح كراج سياراتك 🚗',
        sublabel: 'كل سياراتك وصبغها هنا عند البيت',
        targetId: 'home_garage',
      };
      return;
    }
    for (const n of this.neighbors) {
      if (Math.hypot(this.playerX - n.x, this.playerZ - n.z) < 3.6) {
        this.interactPrompt = {
          type: 'neighbor',
          label: `سلّم على ${n.name} 👋`,
          sublabel: 'جارك في حي البحيرة',
          targetId: n.name,
        };
        return;
      }
    }

    // Check nearest vehicle in the current city
    let bestCar: LiveVehicle | null = null;
    let bestCarDist = 5.4;
    for (const v of this.vehicles) {
      if (v.city !== this.currentCity) continue;
      const d = Math.hypot(this.playerX - v.x, this.playerZ - v.z);
      if (d < bestCarDist) {
        bestCarDist = d;
        bestCar = v;
      }
    }
    if (bestCar) {
      const owned = this.save.unlockedVehicles.includes(bestCar.spec.id);
      const isPatrol = this.policeVehicles.includes(bestCar) || bestCar.spec.category === 'police';
      this.interactPrompt = {
        type: 'vehicle',
        label: isPatrol ? 'اسرق الدورية 🚔' : owned ? `سق ${bestCar.spec.name}` : `افتح ${bestCar.spec.name}`,
        sublabel: isPatrol ? 'سرقتها تجيب النجوم والشرطة!' : owned ? bestCar.spec.subtitle : `${bestCar.spec.price.toLocaleString()} عملة`,
        targetId: String(bestCar.uid),
      };
      return;
    }

    // Check nearest business door / garage / gas station
    for (const d of this.city.doors) {
      const dist = Math.hypot(this.playerX - d.worldPos.x, this.playerZ - d.worldPos.z);
      if (dist < 6.4) {
        if (d.business.category === 'garage') {
          this.interactPrompt = {
            type: 'garage',
            label: 'افتح القراج',
            sublabel: 'سيارات · صبغ · أسطول',
            targetId: d.business.id,
          };
        } else if (d.business.category === 'gas_station') {
          this.interactPrompt = {
            type: 'fuel',
            label: 'محطة البنزين',
            sublabel: 'عبّي بنزين',
            targetId: d.business.id,
          };
        } else {
          this.interactPrompt = {
            type: 'door',
            label: d.targetOpen > 0.5 ? `سكّر ${d.business.name}` : `ادخل ${d.business.name}`,
            sublabel: d.business.tagline,
            targetId: d.business.id,
          };
        }
        return;
      }
    }

    this.interactPrompt = null;
  }

  private checkMissions(): void {
    const mission = this.getActiveMission();
    if (!mission) return;
    // Interior-task missions complete only by solving the task INSIDE.
    if (mission.interiorTask) return;
    if (mission.requireAction && mission.requireAction !== 'escape_heat') return; // action missions complete only by doing the action

    const dist = Math.hypot(this.playerX - mission.targetX, this.playerZ - mission.targetZ);
    if (dist <= mission.targetRadius) {
      if (mission.requireNight && this.nightFactor < 0.45) return;
      if (mission.requireOnFoot && this.activeVehicle) return;
      if (mission.requireVehicleLuxury && (!this.activeVehicle || !this.activeVehicle.spec.isLuxuryOrSports)) return;
      if (mission.requireVehicle && !this.activeVehicle) return;

      if (mission.requireAction === 'escape_heat') {
        this.clearWanted('respawn');
      }

      this.save.completedMissions.push(mission.id);
      this.save.coins += mission.reward;
      this.awardXp(450);
      this.persistProgress();
      this.audio.playMissionComplete();
      this.missionCompleteCard = { title: mission.title, reward: mission.reward, xp: 450 };
      if (this.customWaypoint && this.customWaypoint.kind === 'mission') {
        this.customWaypoint = null;
      }
      this.pushSnapshot();
    }
  }

  private updateCamera(dt: number): void {
    if (this.flightState?.active) {
      // Sweeping cinematic wing-follow camera behind our departing/arriving passenger jet!
      const jp = this.flightJet.position;
      const p = this.flightState.elapsed / this.flightState.duration;
      _camDesired.set(jp.x - 36, jp.y + 12, jp.z + 24 + Math.sin(p * Math.PI) * 14);
      this.camera.position.lerp(_camDesired, Math.min(1, dt * 4.5));
      _camTarget.set(jp.x + 14, jp.y + 2, jp.z);
      this.camera.lookAt(_camTarget);
      return;
    }
    if (this.screen === 'menu') {
      // Hero twilight boulevard shot matching the iconic Riyadh showcase!
      const t = this.elapsed * 0.25;
      this.camera.position.set(18.6 + Math.sin(t) * 1.4, 3.1 + Math.sin(t * 0.7) * 0.2, 60.5);
      this.camera.lookAt(14, 7.2, -32);
      return;
    }

    if (this.screen === 'garage') {
      const targetCar =
        this.vehicles.find((v) => v.spec.id === this.save.selectedVehicleId && v.city === this.currentCity) ??
        this.vehicles.find((v) => v.city === this.currentCity) ??
        this.vehicles[0];
      if (!this.isDraggingLook) this.garageOrbitAngle += dt * 0.35;
      const dist = Math.max(7.2, targetCar.spec.length * 1.55);
      _camDesired.set(
        targetCar.x + Math.sin(this.garageOrbitAngle) * dist,
        2.9,
        targetCar.z + Math.cos(this.garageOrbitAngle) * dist
      );
      this.camera.position.lerp(_camDesired, Math.min(1, dt * 6));
      _camTarget.set(targetCar.x, 1.15, targetCar.z);
      this.camera.lookAt(_camTarget);
      return;
    }

    if (this.screen === 'style') {
      // Close-up live portrait camera around the player character for picking outfits, hats & hair!
      if (!this.isDraggingLook) this.styleOrbitAngle += dt * 0.25;
      const dist = 3.9;
      _camDesired.set(
        this.playerX + Math.sin(this.styleOrbitAngle) * dist,
        this.playerY + 1.68,
        this.playerZ + Math.cos(this.styleOrbitAngle) * dist
      );
      this.camera.position.lerp(_camDesired, Math.min(1, dt * 8));
      _camTarget.set(this.playerX, this.playerY + 1.25, this.playerZ);
      this.camera.lookAt(_camTarget);
      return;
    }

    const fx = this.activeVehicle ? this.activeVehicle.x : this.playerX;
    const fy = this.activeVehicle ? 1.5 : this.playerY + 1.55;
    const fz = this.activeVehicle ? this.activeVehicle.z : this.playerZ;
    const baseYaw = this.activeVehicle ? this.activeVehicle.yaw : this.walkCamYaw;

    // Auto-recenter ONLY while driving a moving car! On foot, camera stays 100% steady and NEVER spins!
    if (this.activeVehicle && !this.isDraggingLook && Math.abs(this.activeVehicle.speed) > 1.8) {
      this.camYawOffset = THREE.MathUtils.lerp(this.camYawOffset, 0, Math.min(1, dt * 2.5));
    }

    // Hide player mesh only in cabin/hood view so camera never clips inside the driver's head!
    if (this.activeVehicle) {
      this.player.root.visible = this.cameraMode !== 'hood';
    }

    // Compute shake offset cleanly so it never fights the camera damping lerp!
    let shakeX = 0;
    let shakeY = 0;
    if (this.camShake > 0.01) {
      shakeX = (Math.random() - 0.5) * this.camShake * 0.7;
      shakeY = (Math.random() - 0.5) * this.camShake * 0.45;
      this.camShake *= Math.exp(-7.5 * dt);
    }

    let targetFov = this.baseFov;
    if (this.activeVehicle && this.cameraMode === 'hood') {
      const hx = fx + Math.sin(baseYaw) * (this.activeVehicle.spec.length * 0.28);
      const hz = fz + Math.cos(baseYaw) * (this.activeVehicle.spec.length * 0.28);
      const hy = this.activeVehicle.spec.height * 0.88 + 0.14;
      this.camera.position.set(hx + shakeX * 0.25, hy + shakeY * 0.25, hz);
      _camTarget.set(hx + Math.sin(baseYaw) * 28, hy - 0.18, hz + Math.cos(baseYaw) * 28);
      this.camera.lookAt(_camTarget);
      targetFov = this.baseFov + 6 + Math.min(12, Math.abs(this.activeVehicle.speed) * 0.18);
    } else if (this.cameraMode === 'topdown') {
      const alt = this.activeVehicle ? 34 : 24;
      let desiredY = fy + alt;
      const ceil = this.interiorCeilingY();
      if (ceil !== null) desiredY = Math.min(desiredY, ceil);
      _camDesired.set(fx, desiredY, fz + (this.activeVehicle ? 10 : 6));
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-6.5 * dt));
      _camTarget.set(fx + shakeX * 0.3, fy + shakeY * 0.3, fz);
      this.camera.lookAt(_camTarget);
    } else if (this.cameraMode === 'cinematic') {
      const ang = this.elapsed * 0.38;
      const dist = this.activeVehicle ? 14 : 9.5;
      let desiredY = fy + 4.2;
      const ceil = this.interiorCeilingY();
      if (ceil !== null) desiredY = Math.min(desiredY, ceil);
      const safe = this.pullCameraFromBuildings(
        fx, fy, fz,
        fx + Math.sin(ang) * dist, desiredY, fz + Math.cos(ang) * dist
      );
      _camDesired.set(safe.x, safe.y, safe.z);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-4.0 * dt));
      _camTarget.set(fx, fy, fz);
      this.camera.lookAt(_camTarget);
    } else {
      // Smooth rear exterior chase camera with active-city building avoidance.
      const dist = this.activeVehicle
        ? this.cameraMode === 'far'
          ? 14.5
          : this.camDistance
        : Math.min(9.5, this.camDistance * 0.72);
      const yaw = this.activeVehicle ? baseYaw + this.camYawOffset : this.walkCamYaw;
      const camX = fx - Math.sin(yaw) * Math.cos(this.camPitch) * dist;
      const camZ = fz - Math.cos(yaw) * Math.cos(this.camPitch) * dist;
      let camY = Math.max(2.0, fy + Math.sin(this.camPitch) * dist + (this.activeVehicle ? 1.15 : 0.4));
      const ceil = this.interiorCeilingY();
      if (ceil !== null) camY = Math.min(camY, ceil);

      const safe = this.pullCameraFromBuildings(fx, fy, fz, camX, camY, camZ);
      _camDesired.set(safe.x, safe.y, safe.z);
      // Frame-rate independent smooth follow that stays steady during sharp turns
      const followRate = this.activeVehicle ? 8.2 : 9.5;
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-followRate * dt));
      _camTarget.set(
        fx + (this.activeVehicle ? Math.sin(baseYaw) * 1.4 : 0) + shakeX * 0.45,
        fy + shakeY * 0.35,
        fz + (this.activeVehicle ? Math.cos(baseYaw) * 1.4 : 0)
      );
      this.camera.lookAt(_camTarget);

      if (this.activeVehicle) {
        targetFov = this.baseFov + Math.min(14, Math.abs(this.activeVehicle.speed) * 0.22);
      }
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  /** Ceiling height limit while inside a shop/bank interior, else null. */
  private interiorCeilingY(): number | null {
    if (!this.insideBusinessName || this.activeVehicle) return null;
    const door = this.city.doors.find((d) => d.business.name === this.insideBusinessName);
    return door ? Math.max(2.6, door.business.height - 0.7) : null;
  }

  /**
   * Keep the camera boom from passing through building walls: shorten it
   * only as much as needed, along the same line/angle, so entering a shop
   * feels like the same camera as outside (no sudden jump or height change).
   * vehicleOnly footprints are NOT walls (the player walks through the door),
   * so they must never pull the camera — that was the interior camera jump.
   */
  private pullCameraFromBuildings(
    ox: number,
    oy: number,
    oz: number,
    cx: number,
    cy: number,
    cz: number
  ): { x: number; y: number; z: number } {
    const dx = cx - ox;
    const dy = cy - oy;
    const dz = cz - oz;
    let bestT = 1;
    let hitMaxY = 0;
    // Check the active city's buildings so the camera never clips inside towers
    // in Riyadh, Jeddah, Dubai, or Kuwait.
    const activeBoxes = this.currentCity === 'riyadh'
      ? this.city.collidersBox
      : this.otherCities.colliders[this.currentCity];
    for (const b of activeBoxes) {
      if (!b.isBuilding || b.vehicleOnly) continue;
      // Segment vs AABB (slab test), box padded slightly, top at maxY.
      const pad = 0.35;
      let tMin = 0;
      let tMax = 1;
      let hit = true;
      const axes: Array<[number, number, number, number]> = [
        [ox, dx, b.minX - pad, b.maxX + pad],
        [oy, dy, 0, b.maxY],
        [oz, dz, b.minZ - pad, b.maxZ + pad],
      ];
      for (const [o, d, lo, hi] of axes) {
        if (Math.abs(d) < 1e-6) {
          if (o < lo || o > hi) { hit = false; break; }
        } else {
          let t1 = (lo - o) / d;
          let t2 = (hi - o) / d;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tMin = Math.max(tMin, t1);
          tMax = Math.min(tMax, t2);
          if (tMin > tMax) { hit = false; break; }
        }
      }
      // Only react when the wall is between the player and the desired
      // camera (tMin > 0). If the player is already inside the box, the
      // segment start is inside it and this wall must not yank the camera.
      if (hit && tMin > 0.02 && tMin < bestT) { bestT = tMin; hitMaxY = b.maxY; }
    }
    if (bestT >= 1) return { x: cx, y: cy, z: cz };
    // Stop a little before the wall, but never zoom into the player's
    // back: keep at least ~3.4m of boom. Near a low shop front that
    // puts the camera over the awning instead of behind it.
    const len = Math.hypot(dx, dy, dz) || 1;
    const minT = Math.min(1, 3.4 / len);
    const t = Math.max(minT, bestT - 0.45 / len);
    let y = oy + dy * t;
    if (t > bestT && hitMaxY > 0 && hitMaxY < 9) y = Math.max(y, hitMaxY + 0.55);
    return { x: ox + dx * t, y, z: oz + dz * t };
  }

  private pushSnapshot(): void {
    const activeMission = this.getActiveMission();
    // Route-remaining distance (follows the arrows), not straight-line —
    // straight-line grew while he followed the road (528m -> 850m).
    const routeDist = activeMission ? this.navLine.remainingDistance(this.playerX, this.playerZ) : null;
    const rawDist = activeMission
      ? routeDist ?? Math.round(Math.hypot(this.playerX - activeMission.targetX, this.playerZ - activeMission.targetZ))
      : 0;
    // Smooth the shown distance: reroutes / straight-line fallback must
    // never make it jump (453m -> 152m). It moves at most a little
    // faster than the player actually travels.
    let activeDist = rawDist;
    if (activeMission) {
      const dtD = Math.max(0.016, Math.min(0.5, this.elapsed - this.lastDistElapsed));
      if (this.displayMissionId !== activeMission.id || this.displayMissionDist < 0) {
        this.displayMissionDist = rawDist;
        this.displayMissionId = activeMission.id;
      } else {
        const speed = this.activeVehicle ? Math.abs(this.activeVehicle.speed) : 7;
        const maxStep = Math.max(1.2, (speed + 14) * dtD);
        const diff = rawDist - this.displayMissionDist;
        this.displayMissionDist += THREE.MathUtils.clamp(diff, -maxStep, maxStep);
      }
      activeDist = Math.round(this.displayMissionDist);
    } else {
      this.displayMissionId = null;
      this.displayMissionDist = -1;
    }
    this.lastDistElapsed = this.elapsed;
    const rawSpeed = this.activeVehicle ? Math.abs(this.activeVehicle.speed) * 3.6 : 0;
    this.displaySpeedKmh += (rawSpeed - this.displaySpeedKmh) * 0.35;
    if (Math.abs(rawSpeed - this.displaySpeedKmh) < 0.6) this.displaySpeedKmh = rawSpeed;
    const speedKmh = Math.round(this.displaySpeedKmh);
    let gear = 'N';
    let rpmRatio = 0.12;
    if (this.activeVehicle) {
      if (this.activeVehicle.speed < -0.5) {
        gear = 'R';
        rpmRatio = Math.min(1, Math.abs(this.activeVehicle.speed) / 14);
      } else if (speedKmh < 2) {
        gear = '1';
        rpmRatio = 0.15;
      } else {
        // 7-speed gearbox: shift points as fractions of this car's top
        // speed, so every car shifts 1→7 and reaches its spec top speed.
        const top = this.activeVehicle.spec.topSpeed;
        const bands = [0.12, 0.22, 0.34, 0.48, 0.64, 0.82, 1.01];
        const frac = speedKmh / Math.max(1, top);
        let g = bands.findIndex((b) => frac < b);
        if (g < 0) g = 6;
        gear = String(g + 1);
        const lo = g === 0 ? 0 : bands[g - 1];
        rpmRatio = Math.min(1, 0.25 + ((frac - lo) / Math.max(0.01, bands[g] - lo)) * 0.75);
      }
    }

    this.onSnapshot({
      screen: this.screen,
      coins: this.save.coins,
      level: this.save.level,
      xp: this.save.xp,
      xpNextLevel: this.save.level * 100,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      isDriving: !!this.activeVehicle,
      currentVehicleId: this.activeVehicle ? this.activeVehicle.spec.id : null,
      currentVehicleName: this.activeVehicle ? this.activeVehicle.spec.name : '',
      speedKmh,
      gear,
      rpmRatio,
      headlightsOn: this.headlightsManual || this.nightFactor > 0.35,
      hourOfDay: this.hourOfDay,
      timeMode: this.save.settings.timeMode,
      cameraMode: this.cameraMode,
      insideBusinessName: this.insideBusinessName,
      interactPrompt: this.interactPrompt,
      activeMission,
      activeMissionDistance: activeDist,
      completedMissions: [...this.save.completedMissions],
      waypoint: this.customWaypoint,
      wantedLevel: this.wantedLevel,
      jailed: this.jailed,
      bailCost: this.bailCost,
      arrestProgress: Math.min(1, this.arrestTimer / 2.5),
      playerHp: Math.round(this.playerHp),
      vehicleDamage: this.vehicleDamageOf(this.activeVehicle ? this.activeVehicle.spec.id : this.save.selectedVehicleId),
      fuel: Math.round(this.fuelOf(this.activeVehicle ? this.activeVehicle.spec.id : this.save.selectedVehicleId)),
      trafficFines: Math.round(this.save.trafficFines ?? 0),
      weatherLabel: this.currentWeatherLabel,
      ridingWithName: this.ridingWithId ? this.remotePlayers.get(this.ridingWithId)?.state.name ?? null : null,
      chatMessages: this.chatMessages.slice(-20),
      weapon: this.weapon,
      weaponVisible: this.save.settings.showWeapon,
      ownedHouse: !!this.save.ownedHouse,
      hitCount: this.hitCount,
      wantedTimer: Math.ceil(this.wantedTimer),
      storeRobbedCooldown: Math.ceil(this.storeRobbedCooldown),
      radio: { ...this.audio.radioState },
      fpsEstimate: this.fpsEstimate,
      districtName: this.otherCities.getDistrict(this.currentCity, this.playerX, this.playerZ) ?? getDistrictName(this.playerX, this.playerZ),
      toast: this.currentToast ? { ...this.currentToast } : null,
      missionCompleteCard: this.missionCompleteCard ? { ...this.missionCompleteCard } : null,
      onlineStatus: this.onlineStatus,
      onlineCount: this.remotePlayers.size + (this.onlineStatus === 'online' ? 1 : 0),
      onlineNames: [...this.remotePlayers.values()].map((rp) => rp.state.name),
      playerName: this.mp ? this.mp.name : '',
      roomCode: this.mp ? this.mp.roomCode : null,
      puzzle: this.puzzleOpen && activeMission?.interiorTask
        ? {
            title: activeMission.title + (this.puzzleStage === 1 ? ' — الخطوة ٢' : activeMission.interiorTask.stage2 ? ' — الخطوة ١' : ''),
            question: this.puzzleStage === 1 && activeMission.interiorTask.stage2
              ? activeMission.interiorTask.stage2.question
              : activeMission.interiorTask.question,
            choices: this.puzzleStage === 1 && activeMission.interiorTask.stage2
              ? activeMission.interiorTask.stage2.choices
              : activeMission.interiorTask.choices,
          }
        : null,
      gamepad: { connected: this.padConnected, name: this.padName },
      voice: this.voice
        ? this.voice.snapshot(this.mp ? this.mp.name : '')
        : { status: 'off', muted: false, talkingNames: [], peerCount: 0, error: '' },
      currentCity: this.currentCity,
      flightMenuOpen: this.flightMenuOpen,
      flightState: this.flightState
        ? {
            active: true,
            from: this.flightState.from,
            to: this.flightState.to,
            progress: Math.min(1, this.flightState.elapsed / this.flightState.duration),
            phase: this.flightState.elapsed / this.flightState.duration < 0.44
              ? 'takeoff'
              : this.flightState.elapsed / this.flightState.duration < 0.56
                ? 'cruise'
                : 'landing',
          }
        : null,
    });
  }

  public getVehicleSpecsList(): VehicleSpec[] {
    return VEHICLE_SPECS;
  }

  public dispose(): void {
    this.disposed = true;
    this.persistProgress();
    if (this.autosaveTimer !== null) window.clearInterval(this.autosaveTimer);
    if (this.handleSaveOnHideBound) {
      document.removeEventListener('visibilitychange', this.handleSaveOnHideBound);
      window.removeEventListener('pagehide', this.handleSaveOnHideBound);
      window.removeEventListener('beforeunload', this.handleSaveOnHideBound);
    }
    this.voice?.dispose();
    this.mp?.dispose();
    for (const id of [...this.remotePlayers.keys()]) this.removeRemotePlayer(id);
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('orientationchange', this.handleResizeBound);
    window.visualViewport?.removeEventListener('resize', this.handleResizeBound);
    window.clearTimeout(this.resizeTimer);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheelBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);
    this.city.dispose();
    this.cityLife.dispose();
    this.bots.dispose();
    this.sky.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
