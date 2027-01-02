import * as THREE from 'three';
import { SignalPhase } from './cityBuilder';
import { isOnRoadSurface, nearestPedestrianSafePoint, ROUNDABOUTS } from './worldData';
import { buildVehicleModel, VehicleVisual } from './vehicles';
import { getVehicleSpec } from './vehicleSpecs';

export interface TrafficObstacle { x: number; z: number; yaw: number; hl: number; hw: number }

interface TrafficCar {
  mesh: THREE.Group;
  axis: 'x' | 'z';
  laneOffset: number;
  pos: number;
  dir: 1 | -1;
  speed: number;
  baseSpeed: number;
  length: number;
  width: number;
  isBus?: boolean;
  wheelMeshes: THREE.Object3D[];
  visual?: VehicleVisual;
  spin: number;
  baseY: number;
  range?: number;
  roundabout?: { cx: number; cz: number; radius: number; angle: number; speed: number };
}

interface Pedestrian {
  mesh: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm?: THREE.Mesh;
  rightArm?: THREE.Mesh;
  mode: 'line' | 'circle' | 'idle' | 'cross';
  axis: 'x' | 'z';
  fixedCoord: number;
  pos: number;
  minPos: number;
  maxPos: number;
  centerX?: number;
  centerZ?: number;
  orbitR?: number;
  orbitAngle?: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  fleeTimer: number;
  fleeVx: number;
  fleeVz: number;
  homeX: number;
  homeZ: number;
  homeFixed: number;
  homeMin: number;
  homeMax: number;
  returning: boolean;
  // Natural wander state (no more ping-pong line walking)
  tx: number;
  tz: number;
  pause: number;
  baseSpeed: number;
  heading: number;
  seed: number;
}

export interface CityLifeSystem {
  update: (
    dt: number,
    playerX: number,
    playerZ: number,
    phase: { ns: SignalPhase; ew: SignalPhase },
    nightFactor: number,
    elapsed?: number,
    obstacles?: TrafficObstacle[]
  ) => void;
  getTrafficColliders: () => Array<{ x: number; z: number; r: number; yaw: number; hl: number; hw: number }>;
  hitPedestrian: (playerX: number, playerZ: number, dirX: number, dirZ: number, range: number) => boolean;
  getPedestrianPositions: () => Array<{ x: number; z: number }>;
  dispose: () => void;
}

export function createCityLife(scene: THREE.Scene, isSoftwareGl: boolean): CityLifeSystem {
  const traffic: TrafficCar[] = [];
  const pedestrians: Pedestrian[] = [];
  const headlightMats: THREE.MeshStandardMaterial[] = [];

  // Diverse realistic fleet — company-style shapes, original, no logos:
  // Rolls-style luxury, Lambo-style wedge, Bugatti-style hyper, Nissan-style
  // Patrol SUV, Camry-style sedan, BMW/Mercedes-style German sedans, truck,
  // pickups, SUVs, coupes, taxi. Detailed models, merged for iPhone.
  const fleet: Array<{ id: string; colors: string[] }> = [
    { id: 'riyadh_sedan', colors: ['#7f1d1d', '#1e3a5f', '#15181e'] },
    { id: 'sovereign', colors: ['#15181e', '#2b2118', '#0d2b45'] },
    { id: 'german_sport', colors: ['#1d4ed8', '#15181e', '#7f1d1d'] },
    { id: 'patrol_titan', colors: ['#6c737f', '#1f2937', '#334155'] },
    { id: 'german_luxury', colors: ['#15181e', '#0d2b45', '#4a1c30'] },
    { id: 'saqr_verde', colors: ['#57c40e', '#f59e0b', '#b31d25'] },
    { id: 'datsun_pickup', colors: ['#b31d25', '#0e7450', '#1e3a5f'] },
    { id: 'azraq_w16', colors: ['#1447c8', '#7f1d1d'] },
    { id: 'dune_cruiser', colors: ['#334155', '#cbb697', '#0d4f3c'] },
    { id: 'falcon_gt', colors: ['#9aa1a9', '#b31d25', '#15181e'] },
    { id: 'riyadh_hauler', colors: ['#9e4c2a', '#1f2937', '#0e7450'] },
    { id: 'goliath_g', colors: ['#1b2029', '#0d4f3c'] },
    { id: 'regent_rover', colors: ['#0d4f3c', '#15181e', '#334155'] },
    { id: 'family_van', colors: ['#f1efe8', '#15181e', '#334155'] },
  ];
  // Shared contact-shadow + plate textures for traffic models
  const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = 128; shadowCanvas.height = 128;
  const sg = shadowCanvas.getContext('2d')!;
  const grad = sg.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = grad; sg.fillRect(0, 0, 128, 128);
  const contactShadowTex = new THREE.CanvasTexture(shadowCanvas);
  const plateCanvas = document.createElement('canvas'); plateCanvas.width = 256; plateCanvas.height = 64;
  const pg2 = plateCanvas.getContext('2d')!;
  pg2.fillStyle = '#f8fafc'; pg2.fillRect(0, 0, 256, 64);
  pg2.fillStyle = '#0a4f38'; pg2.fillRect(0, 0, 256, 18);
  pg2.fillStyle = '#111827'; pg2.font = 'bold 30px Arial'; pg2.textAlign = 'center';
  pg2.fillText('الرياض', 128, 52);
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;

  // Moving traffic staying strictly inside road lanes (never climbing sidewalks!)
  const routes: Array<{ axis: 'x' | 'z'; roadCoord: number; laneDelta: number; dir: 1 | -1; isBus?: boolean; isTaxi?: boolean; range?: number }> = [
    { axis: 'z', roadCoord: 0, laneDelta: 5.4, dir: -1 },
    { axis: 'z', roadCoord: 0, laneDelta: -5.4, dir: 1 },
    { axis: 'z', roadCoord: 0, laneDelta: 10.6, dir: -1, isBus: true },
    { axis: 'z', roadCoord: 0, laneDelta: -10.6, dir: 1, isTaxi: true },
    { axis: 'x', roadCoord: 0, laneDelta: 5.2, dir: 1 },
    { axis: 'x', roadCoord: 0, laneDelta: -5.2, dir: -1 },
    { axis: 'x', roadCoord: 0, laneDelta: 10.2, dir: 1, isTaxi: true },
    { axis: 'x', roadCoord: 0, laneDelta: -10.2, dir: -1, isBus: true },
    { axis: 'z', roadCoord: -160, laneDelta: 5.2, dir: -1 },
    { axis: 'z', roadCoord: -160, laneDelta: -5.2, dir: 1 },
    { axis: 'z', roadCoord: 160, laneDelta: 5.2, dir: -1 },
    { axis: 'z', roadCoord: 160, laneDelta: -5.2, dir: 1 },
    { axis: 'x', roadCoord: -160, laneDelta: 5.2, dir: 1 },
    { axis: 'x', roadCoord: -160, laneDelta: -5.2, dir: -1 },
    { axis: 'x', roadCoord: 160, laneDelta: 5.2, dir: 1 },
    { axis: 'x', roadCoord: 160, laneDelta: -5.2, dir: -1 },
    // زحمة: ring + outer boulevards and second cars on the hero avenues
    { axis: 'z', roadCoord: -340, laneDelta: 5.4, dir: -1 },
    { axis: 'z', roadCoord: -340, laneDelta: -5.4, dir: 1 },
    { axis: 'z', roadCoord: 340, laneDelta: 5.4, dir: -1, isTaxi: true },
    { axis: 'z', roadCoord: 340, laneDelta: -5.4, dir: 1 },
    { axis: 'x', roadCoord: -340, laneDelta: 5.4, dir: 1 },
    { axis: 'x', roadCoord: -340, laneDelta: -5.4, dir: -1 },
    { axis: 'x', roadCoord: 340, laneDelta: 5.4, dir: 1, isBus: true },
    { axis: 'x', roadCoord: 340, laneDelta: -5.4, dir: -1 },
    { axis: 'z', roadCoord: -520, laneDelta: 5.4, dir: -1 },
    { axis: 'z', roadCoord: 520, laneDelta: -5.4, dir: 1 },
    { axis: 'x', roadCoord: -520, laneDelta: 5.4, dir: 1 },
    { axis: 'x', roadCoord: 520, laneDelta: -5.4, dir: -1, isTaxi: true },
    { axis: 'z', roadCoord: 0, laneDelta: 5.4, dir: -1 },
    { axis: 'z', roadCoord: 0, laneDelta: -5.4, dir: 1 },
    { axis: 'x', roadCoord: 0, laneDelta: 5.2, dir: 1 },
    { axis: 'x', roadCoord: 0, laneDelta: -5.2, dir: -1 },
    // v30 grand ring traffic
    { axis: 'z', roadCoord: -760, laneDelta: 5.6, dir: -1, range: 850 },
    { axis: 'z', roadCoord: 760, laneDelta: -5.6, dir: 1, isTaxi: true, range: 850 },
    { axis: 'x', roadCoord: -760, laneDelta: 5.6, dir: 1, isBus: true, range: 850 },
    { axis: 'x', roadCoord: 760, laneDelta: -5.6, dir: -1, range: 850 },
  ];

  routes.forEach((rt, idx) => {
    const isBus = !!rt.isBus;
    const isTaxi = !!rt.isTaxi;
    let group: THREE.Group;
    let visual: VehicleVisual | undefined;
    let wheelMeshes: THREE.Object3D[] = [];
    let L = 9.6;
    let W = 2.55;
    if (isBus) {
      // Detailed city bus: window band, stripe, destination sign, hubs.
      group = new THREE.Group();
      const H = 2.85;
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#0e7450', metalness: 0.5, roughness: 0.35 });
      const glassMat = new THREE.MeshStandardMaterial({ color: '#142235', roughness: 0.15, metalness: 0.4 });
      const trimMat = new THREE.MeshStandardMaterial({ color: '#1b1f27', roughness: 0.65 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: '#e5e9f0', metalness: 0.9, roughness: 0.2 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(W, H * 0.88, L), bodyMat);
      body.position.y = H * 0.52;
      body.castShadow = !isSoftwareGl;
      const windows = new THREE.Mesh(new THREE.BoxGeometry(W * 1.02, 0.95, L * 0.86), glassMat);
      windows.position.set(0, 2.0, -0.2);
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 1.05, 0.1), glassMat);
      windshield.position.set(0, 1.95, L * 0.5);
      windshield.rotation.x = -0.12;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(W * 1.02, 0.28, L * 0.98),
        new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.4 }));
      stripe.position.y = 1.05;
      const signCanvas = document.createElement('canvas'); signCanvas.width = 512; signCanvas.height = 80;
      const sctx2 = signCanvas.getContext('2d')!;
      sctx2.fillStyle = '#111827'; sctx2.fillRect(0, 0, 512, 80);
      sctx2.fillStyle = '#fbbf24'; sctx2.font = 'bold 44px Arial'; sctx2.textAlign = 'center';
      sctx2.fillText('حافلة الرياض', 256, 56);
      const signTex = new THREE.CanvasTexture(signCanvas); signTex.colorSpace = THREE.SRGBColorSpace;
      const destSign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.3),
        new THREE.MeshStandardMaterial({ map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.7 }));
      destSign.position.set(0, 2.68, L * 0.505);
      group.add(body, windows, windshield, stripe, destSign);
      const hlMat = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffefc2', emissiveIntensity: 0.35 });
      headlightMats.push(hlMat);
      for (const sx of [-W * 0.34, W * 0.34]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.12), hlMat);
        hl.position.set(sx, 0.85, L * 0.5 + 0.04);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.12),
          new THREE.MeshStandardMaterial({ color: '#b91c1c', emissive: '#ef4444', emissiveIntensity: 0.6 }));
        tl.position.set(sx * 1.15, 1.15, -L * 0.5 - 0.04);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.22), trimMat);
        mirror.position.set(Math.sign(sx) * W * 0.56, 2.1, L * 0.44);
        group.add(hl, tl, mirror);
      }
      const tireMat = new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.88 });
      const wGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.3, 14);
      wGeo.rotateZ(Math.PI / 2);
      const hubGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.33, 10);
      hubGeo.rotateZ(Math.PI / 2);
      for (const [wx, wz] of [[-W * 0.48, L * 0.32], [W * 0.48, L * 0.32], [-W * 0.48, -L * 0.32], [W * 0.48, -L * 0.32]]) {
        const wg = new THREE.Group();
        wg.position.set(wx, 0.48, wz);
        wg.add(new THREE.Mesh(wGeo, tireMat), new THREE.Mesh(hubGeo, chromeMat));
        group.add(wg);
        wheelMeshes.push(wg);
      }
    } else {
      // Real company-style detailed model (merged geometry for iPhone).
      const style = isTaxi ? { id: 'riyadh_sedan', colors: ['#0e7450', '#15181e'] } : fleet[(idx * 5 + 3) % fleet.length];
      const spec = getVehicleSpec(style.id);
      const color = style.colors[idx % style.colors.length];
      visual = buildVehicleModel(spec, color, contactShadowTex, true, plateTex);
      group = visual.root;
      wheelMeshes = visual.wheelMeshes;
      L = spec.length;
      W = spec.width;
      headlightMats.push(visual.headlightMat);
    }

    const range0 = rt.range ?? 470;
    const startPos = -range0 + 30 + ((idx * 173) % Math.max(60, range0 * 2 - 60));
    const laneOffset = rt.roadCoord + rt.laneDelta;
    const roadTopY = 0.11;
    if (rt.axis === 'z') {
      group.position.set(laneOffset, roadTopY, startPos);
      group.rotation.y = rt.dir === 1 ? 0 : Math.PI;
    } else {
      group.position.set(startPos, roadTopY, laneOffset);
      group.rotation.y = rt.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    }
    scene.add(group);

    const baseSpeed = isBus ? 10.5 : L > 6 ? 11 : 13.5 + (idx % 4) * 2.2;
    traffic.push({
      mesh: group,
      axis: rt.axis,
      laneOffset,
      pos: startPos,
      dir: rt.dir,
      speed: baseSpeed,
      baseSpeed,
      length: L,
      width: W,
      isBus,
      wheelMeshes,
      visual,
      spin: 0,
      baseY: roadTopY,
      range: rt.range ?? 470,
    });
  });

  // Dedicated roundabout traffic: one vehicle smoothly circling each Riyadh roundabout
  ROUNDABOUTS.forEach((rb, rIdx) => {
    const style = fleet[(rIdx * 3 + 1) % fleet.length];
    const spec = getVehicleSpec(style.id);
    const color = style.colors[rIdx % style.colors.length];
    const visual = buildVehicleModel(spec, color, contactShadowTex, true, plateTex);
    const ringR = rb.innerRadius + (rb.outerRadius - rb.innerRadius) * 0.54;
    const startAngle = rIdx * 1.4;
    visual.root.position.set(rb.x + Math.cos(startAngle) * ringR, 0.11, rb.z + Math.sin(startAngle) * ringR);
    visual.root.rotation.y = Math.atan2(-Math.sin(startAngle), Math.cos(startAngle));
    scene.add(visual.root);
    headlightMats.push(visual.headlightMat);
    traffic.push({
      mesh: visual.root,
      axis: 'x',
      laneOffset: 0,
      pos: 0,
      dir: 1,
      speed: 9.2,
      baseSpeed: 9.2,
      length: spec.length,
      width: spec.width,
      wheelMeshes: visual.wheelMeshes,
      visual,
      spin: 0,
      baseY: 0.11,
      roundabout: { cx: rb.x, cz: rb.z, radius: ringR, angle: startAngle, speed: 9.2 / ringR },
    });
  });

  // Shared lightweight geometries & materials so 70+ pedestrians render effortlessly on mobile & WebGL!
  const torsoGeo = new THREE.BoxGeometry(0.46, 0.64, 0.26);
  const thobeGeo = new THREE.BoxGeometry(0.48, 0.96, 0.28);
  const headGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  const ghutraGeo = new THREE.BoxGeometry(0.34, 0.34, 0.3);
  const igalGeo = new THREE.TorusGeometry(0.15, 0.028, 6, 10);
  igalGeo.rotateX(Math.PI / 2);
  const legGeo = new THREE.BoxGeometry(0.16, 0.72, 0.18);
  legGeo.translate(0, -0.36, 0); // pivot at the hip
  const thobeLegGeo = new THREE.BoxGeometry(0.17, 0.52, 0.18);
  thobeLegGeo.translate(0, -0.26, 0);
  const armGeo = new THREE.BoxGeometry(0.14, 0.54, 0.16);
  armGeo.translate(0, -0.27, 0); // pivot at the shoulder

  const skinMats = [
    new THREE.MeshStandardMaterial({ color: '#d7a982', roughness: 0.7 }),
    new THREE.MeshStandardMaterial({ color: '#c6936a', roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: '#e2bc9a', roughness: 0.68 }),
  ];
  const thobeMat = new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.74 });
  const abayaMat = new THREE.MeshStandardMaterial({ color: '#0d1016', roughness: 0.68, metalness: 0.08 });
  const abayaGeo = new THREE.BoxGeometry(0.52, 1.38, 0.32);
  const hijabGeo = new THREE.BoxGeometry(0.35, 0.36, 0.34);
  const redShemaghMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.72 });
  const igalMat = new THREE.MeshStandardMaterial({ color: '#111317', roughness: 0.5 });
  const darkPantsMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.82 });
  const outfitMats = [
    '#181d26', '#1e3a5f', '#7c2d12', '#064e3b', '#334155', '#4c1d95', '#92400e', '#1f2937', '#be123c', '#0f766e',
  ].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.72 }));

  const hairMats = ['#111111', '#2b1a10', '#4a2c14', '#6b7280'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
  const capMats = ['#b91c1c', '#1d4ed8', '#111827', '#0f766e', '#f59e0b'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
  const hairGeo = new THREE.BoxGeometry(0.31, 0.13, 0.31);
  const spikeGeo = new THREE.ConeGeometry(0.09, 0.22, 5);
  const capTopGeo = new THREE.BoxGeometry(0.34, 0.12, 0.34);
  const capBrimGeo = new THREE.BoxGeometry(0.3, 0.04, 0.22);
  const hoodGeo = new THREE.BoxGeometry(0.4, 0.34, 0.16);
  const backpackGeo = new THREE.BoxGeometry(0.38, 0.5, 0.2);
  const tieGeo = new THREE.BoxGeometry(0.09, 0.42, 0.04);
  const briefGeo = new THREE.BoxGeometry(0.42, 0.32, 0.14);
  const vestGeo = new THREE.BoxGeometry(0.52, 0.5, 0.32);
  const helmetGeo = new THREE.SphereGeometry(0.21, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });
  const vestMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.7, emissive: '#7c2d12', emissiveIntensity: 0.35 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });

  const spawnPedestrian = (opts: {
    mode: 'line' | 'circle' | 'idle' | 'cross';
    axis?: 'x' | 'z';
    fixed?: number;
    start?: number;
    minPos?: number;
    maxPos?: number;
    centerX?: number;
    centerZ?: number;
    orbitR?: number;
    orbitAngle?: number;
    dir?: 1 | -1;
    speed?: number;
    thobe?: boolean;
    abaya?: boolean;
    shemagh?: boolean;
    idx: number;
  }) => {
    const g = new THREE.Group();
    const isAbaya = !!opts.abaya;
    const isThobe = !isAbaya && !!opts.thobe;
    const mat = isAbaya ? abayaMat : isThobe ? thobeMat : outfitMats[opts.idx % outfitMats.length];
    const legMat = isAbaya ? abayaMat : isThobe ? thobeMat : darkPantsMat;
    const skin = skinMats[opts.idx % skinMats.length];

    const torso = new THREE.Mesh(isAbaya ? abayaGeo : isThobe ? thobeGeo : torsoGeo, mat);
    torso.position.y = isAbaya ? 0.79 : isThobe ? 0.98 : 1.12;
    const head = new THREE.Mesh(headGeo, skin);
    head.position.y = 1.62;
    g.add(torso, head);

    if (isAbaya) {
      const hijab = new THREE.Mesh(hijabGeo, abayaMat);
      hijab.position.set(0, 1.64, -0.04);
      g.add(hijab);
    } else if (isThobe) {
      const ghutra = new THREE.Mesh(ghutraGeo, opts.shemagh ? redShemaghMat : thobeMat);
      ghutra.position.set(0, 1.66, -0.05);
      const igal = new THREE.Mesh(igalGeo, igalMat);
      igal.position.set(0, 1.82, -0.02);
      g.add(ghutra, igal);
    }

    if (!isAbaya && !isThobe) {
      // Clothing variety: hoodie+cap, business, casual, sport, worker.
      const style = opts.idx % 5;
      const hair = hairMats[opts.idx % hairMats.length];
      if (style === 0) { // hoodie + cap + backpack
        const hood = new THREE.Mesh(hoodGeo, mat); hood.position.set(0, 1.48, -0.18);
        const cap = new THREE.Mesh(capTopGeo, capMats[opts.idx % capMats.length]); cap.position.y = 1.8;
        const brim = new THREE.Mesh(capBrimGeo, capMats[opts.idx % capMats.length]); brim.position.set(0, 1.76, 0.26);
        const pack = new THREE.Mesh(backpackGeo, capMats[(opts.idx + 2) % capMats.length]); pack.position.set(0, 1.12, -0.26);
        g.add(hood, cap, brim, pack);
      } else if (style === 1) { // business suit + tie + briefcase
        const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.04), whiteMat); shirt.position.set(0, 1.14, 0.15);
        const tie = new THREE.Mesh(tieGeo, capMats[0]); tie.position.set(0, 1.12, 0.18);
        const hairTop = new THREE.Mesh(hairGeo, hair); hairTop.position.y = 1.79;
        const brief = new THREE.Mesh(briefGeo, new THREE.MeshStandardMaterial({ color: '#3b2410', roughness: 0.6 }));
        brief.position.set(0.42, 0.62, 0.05);
        g.add(shirt, tie, hairTop, brief);
      } else if (style === 2) { // casual + hairstyle (flat / spiky / bald)
        const hs = opts.idx % 3;
        if (hs === 0) { const h = new THREE.Mesh(hairGeo, hair); h.position.y = 1.79; g.add(h); }
        else if (hs === 1) { for (let i = -1; i <= 1; i++) { const sp = new THREE.Mesh(spikeGeo, hair); sp.position.set(i * 0.11, 1.88, 0); g.add(sp); } }
      } else if (style === 3) { // sport cap + stripe
        const cap = new THREE.Mesh(capTopGeo, capMats[(opts.idx + 1) % capMats.length]); cap.position.y = 1.8;
        const brim = new THREE.Mesh(capBrimGeo, capMats[(opts.idx + 1) % capMats.length]); brim.position.set(0, 1.76, 0.26);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.28), whiteMat); stripe.position.y = 1.22;
        g.add(cap, brim, stripe);
      } else { // worker vest + helmet
        const vest = new THREE.Mesh(vestGeo, vestMat); vest.position.y = 1.14;
        const helmet = new THREE.Mesh(helmetGeo, helmetMat); helmet.position.y = 1.76;
        g.add(vest, helmet);
      }
    }

    const leftLeg = new THREE.Mesh(isAbaya || isThobe ? thobeLegGeo : legGeo, legMat);
    leftLeg.position.set(-0.11, isAbaya || isThobe ? 0.5 : 0.74, 0);
    const rightLeg = new THREE.Mesh(isAbaya || isThobe ? thobeLegGeo : legGeo, legMat);
    rightLeg.position.set(0.11, isAbaya || isThobe ? 0.5 : 0.74, 0);
    const leftArm = new THREE.Mesh(armGeo, mat);
    leftArm.position.set(-0.31, 1.36, 0);
    const rightArm = new THREE.Mesh(armGeo, mat);
    rightArm.position.set(0.31, 1.36, 0);
    g.add(leftLeg, rightLeg, leftArm, rightArm);

    const axis = opts.axis ?? 'z';
    // Crosswalk walkers use slightly different lanes, not one single file.
    const fixed = (opts.fixed ?? 0) + (opts.mode === 'cross' ? ((opts.idx * 37) % 5 - 2) * 0.55 : 0);
    const pos = opts.start ?? 0;
    const dir = opts.dir ?? 1;

    if (opts.mode === 'circle') {
      const ang = opts.orbitAngle ?? 0;
      const r = opts.orbitR ?? 22;
      g.position.set((opts.centerX ?? 0) + Math.cos(ang) * r, 0, (opts.centerZ ?? 0) + Math.sin(ang) * r);
    } else if (axis === 'x') {
      g.position.set(pos, 0, fixed);
      g.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      g.position.set(fixed, 0, pos);
      g.rotation.y = dir === 1 ? 0 : Math.PI;
    }
    scene.add(g);

    pedestrians.push({
      mesh: g,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      mode: opts.mode,
      axis,
      fixedCoord: fixed,
      pos,
      minPos: opts.minPos ?? -105,
      maxPos: opts.maxPos ?? 105,
      centerX: opts.centerX,
      centerZ: opts.centerZ,
      orbitR: opts.orbitR,
      orbitAngle: opts.orbitAngle,
      dir,
      speed: opts.mode === 'idle' ? 0 : opts.speed ?? 1.6 + (opts.idx % 4) * 0.35,
      phase: opts.idx * 0.9,
      fleeTimer: 0,
      fleeVx: 0,
      fleeVz: 0,
      homeX: g.position.x,
      homeZ: g.position.z,
      homeFixed: fixed,
      homeMin: opts.minPos ?? -105,
      homeMax: opts.maxPos ?? 105,
      returning: false,
      tx: g.position.x,
      tz: g.position.z,
      pause: Math.random() * 3,
      baseSpeed: opts.mode === 'circle' ? 1.15 + (opts.idx % 4) * 0.3 : Math.max(0.9, opts.speed ?? 1.6),
      heading: g.rotation.y,
      seed: opts.idx * 1.618,
    });
  };

  let idx = 0;

  // 1) PACKED HERO PROMENADE (East sidewalk: Page Shawarma House, CarePlus Pharmacy, Boulevard Pavilion, Fresh Market)
  for (let z = -88; z <= 58; z += 7.5) {
    if (z > -20 && z < 20) continue; // never stroll through Tahlia traffic
    spawnPedestrian({
      mode: z % 15 === 0 ? 'idle' : 'line',
      axis: 'z',
      fixed: 22.8 + ((idx % 3) * 1.4),
      start: z,
      minPos: z < 0 ? -96 : 21,
      maxPos: z < 0 ? -21 : 68,
      dir: idx % 2 === 0 ? -1 : 1,
      speed: 1.3 + (idx % 3) * 0.45,
      thobe: idx % 3 === 0,
      abaya: idx % 3 === 1,
      shemagh: idx % 6 === 0,
      idx: idx++,
    });
  }
  // Extra chatting pairs right outside Page Shawarma House & CarePlus Pharmacy
  [
    { x: 24.4, z: 36, thobe: true, shemagh: true },
    { x: 25.5, z: 34.5, abaya: true },
    { x: 23.6, z: 24, thobe: true, shemagh: true },
    { x: 24.9, z: 19.5, abaya: true },
    { x: 23.5, z: -19.5, thobe: true },
    { x: 25.2, z: -23, abaya: true },
    { x: 24.2, z: -69, thobe: true, shemagh: true },
    { x: 25.6, z: -72, abaya: true },
  ].forEach((spot) => {
    spawnPedestrian({
      mode: 'idle',
      axis: 'z',
      fixed: spot.x,
      start: spot.z,
      dir: idx % 2 === 0 ? 1 : -1,
      thobe: spot.thobe,
      abaya: spot.abaya,
      shemagh: spot.shemagh,
      idx: idx++,
    });
  });

  // 2) WEST SIDEWALK CROWD (Outside Al-Riyadh Bank, Apex Garage & Diriyah Coffee)
  for (let z = -76; z <= 56; z += 11) {
    if (z > -20 && z < 20) continue;
    spawnPedestrian({
      mode: 'line',
      axis: 'z',
      fixed: -22.2 - ((idx % 2) * 1.8),
      start: z,
      minPos: z < 0 ? -88 : 21,
      maxPos: z < 0 ? -21 : 74,
      dir: idx % 2 === 0 ? 1 : -1,
      speed: 1.45 + (idx % 3) * 0.35,
      thobe: idx % 3 === 0,
      abaya: idx % 3 === 1,
      shemagh: idx % 6 === 0,
      idx: idx++,
    });
  }

  // 3) CROWDED BOULEVARD CITY PLAZA (-250, 82) — lively rings of men in thobes/shemaghs & women in black abayas!
  for (let i = 0; i < 24; i++) {
    const ringR = i < 12 ? 22.5 : 31.5;
    spawnPedestrian({
      mode: 'circle',
      centerX: -250,
      centerZ: 82,
      orbitR: ringR + (i % 2) * 1.6,
      orbitAngle: (i / 12) * Math.PI * 2,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 0.08 + (i % 3) * 0.025,
      thobe: i % 2 === 0,
      abaya: i % 2 === 1,
      shemagh: i % 4 === 0,
      idx: idx++,
    });
  }
  // Cafe terrace strollers inside Boulevard City
  for (let i = 0; i < 10; i++) {
    spawnPedestrian({
      mode: 'line',
      axis: 'x',
      fixed: 60 + (i % 2) * 44,
      start: -282 + i * 7.5,
      minPos: -288,
      maxPos: -212,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 1.4 + (i % 3) * 0.3,
      thobe: i % 2 === 0,
      abaya: i % 2 === 1,
      shemagh: i % 4 === 0,
      idx: idx++,
    });
  }

  // 4) TAHLIA STREET, KINGDOM CENTRE & AL FAISALIAH SIDEWALK CROWDS
  for (let x = -110; x <= 110; x += 22) {
    if (Math.abs(x) < 22) continue;
    spawnPedestrian({
      mode: 'line',
      axis: 'x',
      fixed: 18.5,
      start: x,
      minPos: x < 0 ? -135 : 22,
      maxPos: x < 0 ? -22 : 135,
      dir: idx % 2 === 0 ? 1 : -1,
      thobe: idx % 3 === 0,
      abaya: idx % 3 === 1,
      shemagh: idx % 6 === 0,
      idx: idx++,
    });
    spawnPedestrian({
      mode: 'line',
      axis: 'x',
      fixed: -18.5,
      start: x + 8,
      minPos: x < 0 ? -135 : 22,
      maxPos: x < 0 ? -22 : 135,
      dir: idx % 2 === 0 ? -1 : 1,
      thobe: idx % 3 === 0,
      abaya: idx % 3 === 1,
      shemagh: idx % 5 === 0,
      idx: idx++,
    });
  }

  // 5) CROSSWALK PEDESTRIANS: wait at the curb, cross on their green only.
  // Crossing King Fahd Rd (walk along x at z=±20.2) while NS traffic is red.
  for (let i = 0; i < 6; i++) {
    spawnPedestrian({
      mode: 'cross', axis: 'x', fixed: i % 2 === 0 ? 20.2 : -20.2,
      start: i % 2 === 0 ? -19.6 : 19.6, minPos: -19.6, maxPos: 19.6,
      dir: i % 2 === 0 ? 1 : -1, speed: 1.9 + (i % 3) * 0.15,
      thobe: i % 3 === 0, abaya: i % 3 === 1, shemagh: i % 4 === 0, idx: idx++,
    });
  }
  // Crossing Tahlia St (walk along z at x=±20.2) while EW traffic is red.
  for (let i = 0; i < 6; i++) {
    spawnPedestrian({
      mode: 'cross', axis: 'z', fixed: i % 2 === 0 ? 20.2 : -20.2,
      start: i % 2 === 0 ? 19.6 : -19.6, minPos: -19.6, maxPos: 19.6,
      dir: i % 2 === 0 ? -1 : 1, speed: 1.9 + (i % 3) * 0.15,
      thobe: i % 3 === 1, abaya: i % 3 === 2, shemagh: i % 5 === 0, idx: idx++,
    });
  }


  // 6) PEOPLE EVERYWHERE: sidewalk crowds in every district (no deserted
  // areas) + crosswalk pedestrians at the other signal intersections.
  for (const gx of [-340, -160, 160, 340]) {
    for (let z = -300; z <= 300; z += 75) {
      if (Math.abs(z) < 30 || Math.abs(Math.abs(z) - 160) < 30) continue;
      spawnPedestrian({ mode: 'line', axis: 'z', fixed: gx + 18.5, start: z, minPos: Math.max(-322, z - 32), maxPos: Math.min(322, z + 32), dir: idx % 2 ? 1 : -1, speed: 1.4 + (idx % 3) * 0.3, thobe: idx % 3 === 0, abaya: idx % 3 === 1, shemagh: idx % 5 === 0, idx: idx++ });
      spawnPedestrian({ mode: 'line', axis: 'z', fixed: gx - 18.5, start: Math.min(315, z + 20), minPos: Math.max(-322, z - 14), maxPos: Math.min(322, z + 48), dir: idx % 2 ? -1 : 1, speed: 1.4 + (idx % 3) * 0.3, thobe: idx % 3 === 1, abaya: idx % 3 === 2, shemagh: idx % 4 === 0, idx: idx++ });
    }
  }
  for (const gz of [-340, -160, 160, 340]) {
    for (let x = -300; x <= 300; x += 75) {
      if (Math.abs(x) < 30 || Math.abs(Math.abs(x) - 160) < 30) continue;
      spawnPedestrian({ mode: 'line', axis: 'x', fixed: gz + 18.5, start: x, minPos: Math.max(-322, x - 32), maxPos: Math.min(322, x + 32), dir: idx % 2 ? 1 : -1, speed: 1.4 + (idx % 3) * 0.3, thobe: idx % 3 === 0, abaya: idx % 3 === 1, shemagh: idx % 5 === 0, idx: idx++ });
    }
  }
  // Airport (south sidewalk off outer_n road!) / train station crowds
  for (let i = 0; i < 10; i++) {
    spawnPedestrian({ mode: 'line', axis: 'x', fixed: -502, start: -600 + i * 9, minPos: -640, maxPos: -545, dir: i % 2 ? 1 : -1, speed: 1.5, thobe: i % 3 === 0, abaya: i % 3 === 1, shemagh: i % 4 === 0, idx: idx++ });
    spawnPedestrian({ mode: 'line', axis: 'x', fixed: 410, start: -470 + i * 11, minPos: -490, maxPos: -350, dir: i % 2 ? -1 : 1, speed: 1.5, thobe: i % 3 === 1, abaya: i % 3 === 2, shemagh: i % 5 === 0, idx: idx++ });
  }
  // Crosswalks at ±160 intersections (signal-timed like the main one)
  for (const inter of [[160, 0], [-160, 0], [0, 160], [0, -160], [160, 160], [-160, -160]] as const) {
    for (let i = 0; i < 3; i++) {
      spawnPedestrian({ mode: 'cross', axis: 'x', fixed: inter[1] + (i % 2 ? 20.2 : -20.2), start: inter[0] + (i % 2 ? -19.6 : 19.6), minPos: inter[0] - 19.6, maxPos: inter[0] + 19.6, dir: i % 2 ? 1 : -1, speed: 1.95, thobe: i % 3 === 0, abaya: i % 3 === 1, shemagh: i % 4 === 0, idx: idx++ });
      spawnPedestrian({ mode: 'cross', axis: 'z', fixed: inter[0] + (i % 2 ? -20.2 : 20.2), start: inter[1] + (i % 2 ? 19.6 : -19.6), minPos: inter[1] - 19.6, maxPos: inter[1] + 19.6, dir: i % 2 ? -1 : 1, speed: 1.95, thobe: i % 3 === 1, abaya: i % 3 === 2, shemagh: i % 5 === 0, idx: idx++ });
    }
  }

  // ---- Natural pedestrian wander -------------------------------------
  // People pick a random destination in their area (sidewalk stretch,
  // plaza, shop front), stroll there at their own speed, pause, look
  // around, then pick somewhere else. No fixed line, no ping-pong to a
  // limit and back, no walking through the player or each other.
  const pickTarget = (p: Pedestrian) => {
    const px = p.mesh.position.x;
    const pz = p.mesh.position.z;
    for (let attempt = 0; attempt < 10; attempt++) {
      let tx = px;
      let tz = pz;
      if (p.mode === 'circle') {
        const ang = Math.random() * Math.PI * 2;
        const r = 12 + Math.random() * 25;
        tx = (p.centerX ?? 0) + Math.cos(ang) * r;
        tz = (p.centerZ ?? 0) + Math.sin(ang) * r;
      } else if (p.mode === 'idle') {
        // Mostly stay chatting near the shop, sometimes stroll a little.
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() < 0.55 ? Math.random() * 1.6 : 2.5 + Math.random() * 6;
        tx = p.homeX + Math.sin(ang) * r;
        tz = p.homeZ + Math.cos(ang) * r;
      } else {
        // Random point along their sidewalk stretch, random side of it.
        const along = p.homeMin + Math.random() * (p.homeMax - p.homeMin);
        const lateral = p.homeFixed + (Math.random() * 2 - 1) * 2.3;
        if (p.axis === 'x') { tx = along; tz = lateral; } else { tx = lateral; tz = along; }
      }
      const d = Math.hypot(tx - px, tz - pz);
      const minD = p.mode === 'idle' ? 0.4 : 11;
      if (d < minD && attempt < 8) continue;
      // Never target the street; pull back toward the sidewalk centre.
      let guard = 0;
      while (isOnRoadSurface(tx, tz, 0.5) && guard++ < 8) {
        tx += (px - tx) * 0.25;
        tz += (pz - tz) * 0.25;
      }
      if (isOnRoadSurface(tx, tz, 0.5)) continue;
      p.tx = tx;
      p.tz = tz;
      return;
    }
    p.tx = px;
    p.tz = pz;
  };
  for (const p of pedestrians) if (p.mode !== 'cross') pickTarget(p);


  return {
    update: (dt, playerX, playerZ, phase, nightFactor, elapsed = 0, obstacles = []) => {
      for (const m of headlightMats) {
        m.emissiveIntensity = THREE.MathUtils.lerp(0.2, 2.5, nightFactor);
      }

      for (const c of traffic) {
        let shouldStop = false;
        const cx = c.mesh.position.x;
        const cz = c.mesh.position.z;

        // Circulating roundabout traffic: stay cleanly in the outer lane & yield to obstacles/player
        if (c.roundabout) {
          const rb = c.roundabout;
          const fx = -Math.sin(rb.angle);
          const fz = Math.cos(rb.angle);
          const checkYield = (ox: number, oz: number, pad: number) => {
            const rx = ox - cx;
            const rz = oz - cz;
            const ahead = rx * fx + rz * fz;
            const lat = Math.abs(rx * fz - rz * fx);
            if (ahead > 0 && ahead < c.length + pad && lat < c.width + 2.2) shouldStop = true;
          };
          checkYield(playerX, playerZ, 5.5);
          for (const o of obstacles) checkYield(o.x, o.z, o.hl + 4.5);
          const targetSpd = shouldStop ? 0 : c.baseSpeed;
          c.speed = THREE.MathUtils.lerp(c.speed, targetSpd, Math.min(1, dt * 4.5));
          rb.angle += (c.speed / rb.radius) * dt;
          const nx = rb.cx + Math.cos(rb.angle) * rb.radius;
          const nz = rb.cz + Math.sin(rb.angle) * rb.radius;
          c.mesh.position.set(nx, c.baseY, nz);
          c.mesh.rotation.y = Math.atan2(-Math.sin(rb.angle), Math.cos(rb.angle));
          c.spin += c.speed * dt * 2.4;
          if (c.visual) {
            c.visual.updateWheels(0.18, c.spin);
            c.visual.setLights(false, shouldStop && c.speed > 0.4, nightFactor);
          }
          continue;
        }

        // Yield gently to player if directly ahead
        const distPlayer = Math.hypot(cx - playerX, cz - playerZ);
        if (distPlayer < c.length + 6.0) {
          const dx = playerX - cx;
          const dz = playerZ - cz;
          const ahead = c.axis === 'z' ? dz * c.dir : dx * c.dir;
          const lateral = Math.abs(c.axis === 'z' ? dx : dz);
          if (ahead > 0 && ahead < c.length + 6.0 && lateral < c.width * 0.8 + 1.8) shouldStop = true;
        }

        // Obey traffic lights at signalized crossings (skipping roundabouts!).
        const signalCoords = [-340, -160, 0, 160, 340];
        const myPhase = c.axis === 'z' ? phase.ns : phase.ew;
        let stopLineDist = Infinity;
        if (myPhase !== 'green') {
          for (const inter of signalCoords) {
            const ix = c.axis === 'z' ? c.laneOffset : inter;
            const iz = c.axis === 'z' ? inter : c.laneOffset;
            // Don't stop at a virtual red light inside a roundabout!
            if (ROUNDABOUTS.some((rb) => Math.hypot(ix - rb.x, iz - rb.z) < rb.outerRadius + 6)) continue;
            const stopPos = inter - c.dir * 24;
            const diff = (stopPos - c.pos) * c.dir;
            if (diff > 0.5 && diff < stopLineDist) stopLineDist = diff;
          }
        }
        if (stopLineDist < 34) shouldStop = true;

        // Congestion: queue safely behind the car ahead in the same lane
        for (const o of traffic) {
          if (o === c || o.roundabout || o.axis !== c.axis || Math.abs(o.laneOffset - c.laneOffset) > 0.8) continue;
          let gap = (o.pos - c.pos) * c.dir;
          if (gap < -470) gap += 940;
          if (gap > 470) gap -= 940;
          if (gap > 0 && gap < c.length + 8.5) {
            shouldStop = true;
            stopLineDist = Math.min(stopLineDist, Math.max(0, gap - c.length - 3.2));
          }
        }

        // Solid cars: brake for police / player / parked cars, roundabout cars,
        // and crossing traffic already inside the junction.
        const fx = c.axis === 'x' ? c.dir : 0;
        const fz = c.axis === 'z' ? c.dir : 0;
        const checkObstacle = (ox: number, oz: number, ohl: number, ohw: number) => {
          const relX = ox - cx;
          const relZ = oz - cz;
          const ahead = relX * fx + relZ * fz;
          const lateral = Math.abs(relX * fz - relZ * fx);
          if (ahead > 0 && ahead < c.length / 2 + ohl + 8.5 && lateral < c.width / 2 + ohw + 0.35) {
            shouldStop = true;
            stopLineDist = Math.min(stopLineDist, Math.max(0, ahead - c.length / 2 - ohl - 0.9));
          }
        };
        for (const o of obstacles) checkObstacle(o.x, o.z, o.hl, o.hw);
        for (const o of traffic) {
          if (o === c) continue;
          const ox = o.mesh.position.x;
          const oz = o.mesh.position.z;
          if (o.roundabout) {
            checkObstacle(ox, oz, o.length / 2, o.width / 2);
            continue;
          }
          if (o.axis === c.axis) continue;
          const inJunction = signalCoords.some((i) => Math.abs(ox - i) < 26) &&
            signalCoords.some((i) => Math.abs(oz - i) < 26);
          if (inJunction) checkObstacle(ox, oz, o.length / 2, o.width / 2);
        }

        // Smooth speed regulation (gentle braking into stops & roundabouts)
        const nearRoundabout = ROUNDABOUTS.find((rb) => {
          const along = c.axis === 'z' ? rb.z : rb.x;
          const across = c.axis === 'z' ? rb.x : rb.z;
          return Math.abs(c.laneOffset - across) < rb.innerRadius + 8 && Math.abs(c.pos - along) < rb.outerRadius + 4;
        });
        const cruiseSpeed = nearRoundabout ? Math.min(c.baseSpeed, 9.5) : c.baseSpeed;
        const targetSpeed = shouldStop
          ? Math.max(0, Math.min(cruiseSpeed, stopLineDist * 0.55))
          : cruiseSpeed;
        c.speed = THREE.MathUtils.lerp(c.speed, targetSpeed, Math.min(1, dt * 4.8));
        let advance = c.speed * c.dir * dt;
        if (stopLineDist !== Infinity && advance * c.dir > Math.max(0, stopLineDist)) {
          advance = Math.max(0, stopLineDist) * c.dir;
          c.speed = 0;
        }
        c.pos += advance;
        const wrap = c.range ?? 470;
        if (c.pos > wrap) c.pos = -wrap;
        if (c.pos < -wrap) c.pos = wrap;

        // Compute world position & yaw, cleanly deflecting AROUND roundabout islands!
        let wx = c.axis === 'z' ? c.laneOffset : c.pos;
        let wz = c.axis === 'z' ? c.pos : c.laneOffset;
        let wyaw = c.axis === 'z' ? (c.dir === 1 ? 0 : Math.PI) : (c.dir === 1 ? Math.PI / 2 : -Math.PI / 2);
        if (nearRoundabout) {
          const rb = nearRoundabout;
          const ringR = rb.innerRadius + (rb.outerRadius - rb.innerRadius) * 0.52;
          const alongDelta = c.axis === 'z' ? wz - rb.z : wx - rb.x;
          const enterR = Math.max(ringR + 0.5, rb.outerRadius - 2);
          if (Math.abs(alongDelta) < enterR) {
            const targetLat = Math.sqrt(Math.max(0, enterR * enterR - alongDelta * alongDelta));
            const baseLat = c.axis === 'z' ? c.laneOffset - rb.x : c.laneOffset - rb.z;
            const side = Math.sign(baseLat) || c.dir;
            const blend = Math.sin(((enterR - Math.abs(alongDelta)) / enterR) * (Math.PI * 0.5));
            const safeLat = THREE.MathUtils.lerp(baseLat, side * targetLat, Math.max(0, Math.min(1, blend)));
            const slope = -side * (alongDelta / Math.max(4, targetLat)) * blend;
            if (c.axis === 'z') {
              wx = rb.x + safeLat;
              wyaw = Math.atan2(slope * c.dir, c.dir);
            } else {
              wz = rb.z + safeLat;
              wyaw = Math.atan2(c.dir, slope * c.dir);
            }
          }
        }
        c.mesh.position.set(wx, c.baseY, wz);
        c.mesh.rotation.y = wyaw;

        c.spin += c.speed * dt * 2.4;
        if (c.visual) {
          c.visual.updateWheels(0, c.spin);
          c.visual.setLights(false, shouldStop && c.speed > 0.5, nightFactor);
        } else {
          for (const w of c.wheelMeshes) w.rotation.x = c.spin;
        }
      }

      for (const p of pedestrians) {
        if (p.fleeTimer > 0) {
          p.fleeTimer -= dt;
          p.phase += dt * 14;
          if (p.mode === 'cross') {
            // Hit while crossing: run straight to the nearest curb,
            // never deeper into traffic.
            const end = p.pos >= 0 ? p.maxPos : p.minPos;
            const step = Math.sign(end - p.pos) * Math.min(Math.abs(end - p.pos), 6.2 * dt);
            p.pos += step;
            if (p.axis === 'x') { p.mesh.position.x = p.pos; p.mesh.position.z = p.fixedCoord; }
            else { p.mesh.position.z = p.pos; p.mesh.position.x = p.fixedCoord; }
            p.fleeVx = p.axis === 'x' ? Math.sign(end - p.pos) : 0;
            p.fleeVz = p.axis === 'z' ? Math.sign(end - p.pos) : 0;
            if (Math.abs(end - p.pos) < 0.05) p.fleeTimer = Math.min(p.fleeTimer, 0.01);
          } else {
            p.mesh.position.x += p.fleeVx * dt;
            p.mesh.position.z += p.fleeVz * dt;
            // Panic stays on the sidewalk: slide along the curb,
            // never flee into the street.
            if (isOnRoadSurface(p.mesh.position.x, p.mesh.position.z, 0.4)) {
              const safe = nearestPedestrianSafePoint(p.mesh.position.x, p.mesh.position.z);
              p.mesh.position.x = safe.x;
              p.mesh.position.z = safe.z;
            }
          }
          p.mesh.position.y = Math.abs(Math.cos(p.phase)) * 0.16;
          p.mesh.rotation.z = Math.sin(p.phase) * 0.07;
          p.mesh.rotation.y = Math.atan2(p.fleeVx, p.fleeVz);
          const runSwing = Math.sin(p.phase) * 0.85;
          p.leftLeg.rotation.x = runSwing;
          p.rightLeg.rotation.x = -runSwing;
          if (p.leftArm && p.rightArm) {
            p.leftArm.rotation.x = -runSwing * 1.1 - 0.5;
            p.rightArm.rotation.x = runSwing * 1.1 - 0.5;
          }
          if (p.fleeTimer <= 0) {
            p.mesh.position.y = 0;
            p.mesh.rotation.z = 0;
            if (p.leftArm) p.leftArm.rotation.x = 0;
            if (p.rightArm) p.rightArm.rotation.x = 0;
            if (p.mode === 'cross') {
              p.dir = p.pos >= 0 ? -1 : 1;
              p.pause = 1 + Math.random() * 3;
            } else {
              // Calm down, then wander somewhere new from here.
              p.pause = 0.6 + Math.random() * 1.6;
              pickTarget(p);
            }
            p.heading = p.mesh.rotation.y;
          }
          continue;
        }
        if (p.mode !== 'cross') {
          // ---- Natural wander with steering ----
          const px = p.mesh.position.x;
          const pz = p.mesh.position.z;
          const nearPlayer = Math.hypot(px - playerX, pz - playerZ) < 75;
          if (p.pause > 0) {
            p.pause -= dt;
            p.phase += dt * 1.6;
            p.mesh.position.y = Math.sin(p.phase) * 0.015;
            // Look around while standing; ease legs/arms back to rest.
            p.heading += Math.sin(elapsed * 0.45 + p.seed) * dt * 0.35;
            p.mesh.rotation.y = p.heading;
            p.leftLeg.rotation.x *= Math.max(0, 1 - dt * 8);
            p.rightLeg.rotation.x *= Math.max(0, 1 - dt * 8);
            if (p.leftArm) p.leftArm.rotation.x *= Math.max(0, 1 - dt * 8);
            if (p.rightArm) p.rightArm.rotation.x *= Math.max(0, 1 - dt * 8);
            if (p.pause <= 0) pickTarget(p);
          } else {
            let dx = p.tx - px;
            let dz = p.tz - pz;
            const distT = Math.hypot(dx, dz);
            if (distT < 0.7) {
              // Arrived: pause a while (idle people pause longer).
              p.pause = p.mode === 'idle' ? 3 + Math.random() * 7 : 0.8 + Math.random() * 4.5;
              continue;
            }
            dx /= distT;
            dz /= distT;
            // Separation: don't walk through each other.
            if (nearPlayer) {
              for (const o of pedestrians) {
                if (o === p || o.fleeTimer > 0) continue;
                const ox = px - o.mesh.position.x;
                const oz = pz - o.mesh.position.z;
                const od2 = ox * ox + oz * oz;
                if (od2 > 0.0001 && od2 < 2.9) {
                  const od = Math.sqrt(od2);
                  const w = (1.7 - od) * 1.5;
                  dx += (ox / od) * w;
                  dz += (oz / od) * w;
                }
              }
              // Step aside for the player instead of passing through him.
              const ax = px - playerX;
              const az = pz - playerZ;
              const ad = Math.hypot(ax, az);
              if (ad < 2.8 && ad > 0.001) {
                const w = (2.8 - ad) * 1.9;
                const side = (ax * dz - az * dx) >= 0 ? 1 : -1;
                dx += (ax / ad) * w + (-dz * side) * w * 0.7;
                dz += (az / ad) * w + (dx * side) * w * 0.7;
              }
            }
            const dl = Math.hypot(dx, dz) || 1;
            dx /= dl;
            dz /= dl;
            // Own pace, gently varying; slow near the destination.
            const pace = p.baseSpeed * (0.85 + 0.3 * Math.sin(elapsed * 0.3 + p.seed));
            const speed = Math.min(pace, Math.max(0.45, distT * 0.9));
            let nx = px + dx * speed * dt;
            let nz = pz + dz * speed * dt;
            if (isOnRoadSurface(nx, nz, 0.45)) {
              // Slide along the curb; if fully blocked, choose elsewhere.
              if (!isOnRoadSurface(nx, pz, 0.45)) nz = pz;
              else if (!isOnRoadSurface(px, nz, 0.45)) nx = px;
              else { nx = px; nz = pz; p.pause = 0.4 + Math.random(); }
            }
            p.mesh.position.x = nx;
            p.mesh.position.z = nz;
            p.mesh.position.y = 0;
            // Turn smoothly toward the walking direction.
            const want = Math.atan2(dx, dz);
            let diff = want - p.heading;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            p.heading += THREE.MathUtils.clamp(diff, -3.2 * dt, 3.2 * dt);
            p.mesh.rotation.y = p.heading;
            p.phase += dt * (4.2 + speed * 2.1);
            p.mesh.position.y = Math.abs(Math.cos(p.phase)) * 0.045;
            p.mesh.rotation.z = Math.sin(p.phase) * 0.04;
            const swing = Math.sin(p.phase) * 0.5;
            p.leftLeg.rotation.x = swing;
            p.rightLeg.rotation.x = -swing;
            if (p.leftArm && p.rightArm) {
              p.leftArm.rotation.x = -swing * 0.65;
              p.rightArm.rotation.x = swing * 0.65;
            }
          }
        } else if (p.mode === 'cross') {
          // Cross only while the road being crossed has red for cars.
          const carsRed = p.axis === 'x' ? phase.ns === 'red' : phase.ew === 'red';
          const atCurb = p.pos <= p.minPos + 0.2 || p.pos >= p.maxPos - 0.2;
          // 19s signal cycle: NS red is t in [9.5,19), EW red t in [0,9.5).
          // Only step off the curb if the red lasts long enough to clear
          // the whole road — otherwise wait for the next cycle.
          const tCycle = ((elapsed % 19) + 19) % 19;
          const redLeft = p.axis === 'x' ? 19 - tCycle : 9.5 - tCycle;
          const farCurb = p.dir === 1 ? p.maxPos : p.minPos;
          const canClear = redLeft > Math.abs(farCurb - p.pos) / p.speed + 0.8;
          if (atCurb && p.pause > 0) p.pause -= dt;
          if (!atCurb || (carsRed && canClear && p.pause <= 0)) {
            p.pos += p.speed * p.dir * dt;
            if (p.pos >= p.maxPos) { p.pos = p.maxPos; p.dir = -1; p.pause = Math.random() * 5; }
            if (p.pos <= p.minPos) { p.pos = p.minPos; p.dir = 1; p.pause = Math.random() * 5; }
          }
          if (p.axis === 'x') {
            p.mesh.position.x = p.pos;
            p.mesh.position.z = p.fixedCoord;
            p.mesh.rotation.y = p.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
          } else {
            p.mesh.position.z = p.pos;
            p.mesh.position.x = p.fixedCoord;
            p.mesh.rotation.y = p.dir === 1 ? 0 : Math.PI;
          }
          p.heading = p.mesh.rotation.y;
          if (atCurb && !(carsRed && canClear && p.pause <= 0)) continue; // waiting at curb
        } else {
          p.pos += p.speed * p.dir * dt;
          if (p.pos > p.maxPos) p.dir = -1;
          if (p.pos < p.minPos) p.dir = 1;
          if (p.axis === 'x') {
            p.mesh.position.x = p.pos;
            p.mesh.rotation.y = p.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
          } else {
            p.mesh.position.z = p.pos;
            p.mesh.rotation.y = p.dir === 1 ? 0 : Math.PI;
          }
        }

        p.phase += dt * 6.5;
        if (p.mode === 'cross') {
          p.mesh.position.y = Math.abs(Math.cos(p.phase)) * 0.045;
          p.mesh.rotation.z = Math.sin(p.phase) * 0.04;
        }
        const swing = Math.sin(p.phase) * 0.5;
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        if (p.leftArm && p.rightArm) {
          p.leftArm.rotation.x = -swing * 0.65;
          p.rightArm.rotation.x = swing * 0.65;
        }
      }

      // ---- Solid bodies: nobody overlaps the player or each other ----
      for (const p of pedestrians) {
        const px = p.mesh.position.x;
        const pz = p.mesh.position.z;
        const dx = px - playerX;
        const dz = pz - playerZ;
        const d = Math.hypot(dx, dz);
        const minD = 0.95;
        if (d < minD) {
          const ux = d > 0.001 ? dx / d : Math.sin(p.heading + Math.PI / 2);
          const uz = d > 0.001 ? dz / d : Math.cos(p.heading + Math.PI / 2);
          let nx = playerX + ux * minD;
          let nz = playerZ + uz * minD;
          if (p.mode !== 'cross' && isOnRoadSurface(nx, nz, 0.4)) {
            // Slide sideways along the curb instead of into traffic.
            nx = px - uz * (minD - d);
            nz = pz + ux * (minD - d);
            if (isOnRoadSurface(nx, nz, 0.4)) { nx = px; nz = pz; }
          }
          p.mesh.position.x = nx;
          p.mesh.position.z = nz;
          if (p.mode === 'cross') p.pos = p.axis === 'x' ? nx : nz;
        }
      }
      for (let i = 0; i < pedestrians.length; i++) {
        const a = pedestrians[i];
        if (Math.hypot(a.mesh.position.x - playerX, a.mesh.position.z - playerZ) > 60) continue;
        for (let j = i + 1; j < pedestrians.length; j++) {
          const b = pedestrians[j];
          const dx = b.mesh.position.x - a.mesh.position.x;
          const dz = b.mesh.position.z - a.mesh.position.z;
          const d2 = dx * dx + dz * dz;
          if (d2 > 0.0001 && d2 < 0.52) {
            const d = Math.sqrt(d2);
            const push = ((0.72 - d) / d) * 0.5;
            a.mesh.position.x -= dx * push;
            a.mesh.position.z -= dz * push;
            b.mesh.position.x += dx * push;
            b.mesh.position.z += dz * push;
          }
        }
      }
    },
    getTrafficColliders: () =>
      traffic.map((c) => ({
        x: c.mesh.position.x,
        z: c.mesh.position.z,
        r: c.isBus ? 3.2 : 2.1,
        yaw: c.mesh.rotation.y,
        hl: c.length / 2,
        hw: c.width / 2,
      })),
    hitPedestrian: (playerX, playerZ, dirX, dirZ, range) => {
      let best: Pedestrian | null = null;
      let bestScore = Infinity;
      for (const p of pedestrians) {
        const dx = p.mesh.position.x - playerX;
        const dz = p.mesh.position.z - playerZ;
        const dist = Math.hypot(dx, dz);
        if (dist > range) continue;
        const dot = dist > 0.01 ? (dx * dirX + dz * dirZ) / dist : 1;
        if (dot < 0.15 && dist > 1.6) continue;
        const score = dist - dot * 1.2;
        if (score < bestScore) { bestScore = score; best = p; }
      }
      if (!best) return false;
      const startFlee = (p: Pedestrian, power: number) => {
        let fx = p.mesh.position.x - playerX;
        let fz = p.mesh.position.z - playerZ;
        const d = Math.hypot(fx, fz);
        if (d < 0.05) { fx = dirX; fz = dirZ; } else { fx /= d; fz /= d; }
        p.fleeVx = (fx + dirX * 0.35) * power;
        p.fleeVz = (fz + dirZ * 0.35) * power;
        p.fleeTimer = 2.6;
      };
      startFlee(best, 6.4);
      // Nearby crowd panics and runs too
      for (const p of pedestrians) {
        if (p === best) continue;
        const d = Math.hypot(p.mesh.position.x - best.mesh.position.x, p.mesh.position.z - best.mesh.position.z);
        if (d < 7) startFlee(p, 5.2);
      }
      return true;
    },
    getPedestrianPositions: () => pedestrians.map((p) => ({ x: p.mesh.position.x, z: p.mesh.position.z })),
    dispose: () => {},
  };
}
