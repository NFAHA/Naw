import * as THREE from 'three';
import { SignalPhase } from './cityBuilder';
import { isOnRoadSurface, nearestPedestrianSafePoint } from './worldData';

interface TrafficCar {
  mesh: THREE.Group;
  axis: 'x' | 'z';
  laneOffset: number;
  pos: number;
  dir: 1 | -1;
  speed: number;
  baseSpeed: number;
  length: number;
  isBus?: boolean;
  wheelMeshes: THREE.Object3D[];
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
}

export interface CityLifeSystem {
  update: (
    dt: number,
    playerX: number,
    playerZ: number,
    phase: { ns: SignalPhase; ew: SignalPhase },
    nightFactor: number,
    elapsed?: number
  ) => void;
  getTrafficColliders: () => Array<{ x: number; z: number; r: number; yaw: number; hl: number; hw: number }>;
  hitPedestrian: (playerX: number, playerZ: number, dirX: number, dirZ: number, range: number) => boolean;
  dispose: () => void;
}

export function createCityLife(scene: THREE.Scene, isSoftwareGl: boolean): CityLifeSystem {
  const traffic: TrafficCar[] = [];
  const pedestrians: Pedestrian[] = [];
  const headlightMats: THREE.MeshStandardMaterial[] = [];

  const colors = ['#f1efe8', '#1f2937', '#b91c1c', '#1e3a8a', '#0f766e', '#9ca3af', '#c89b3c', '#334155'];

  // Moving traffic staying strictly inside road lanes (never climbing sidewalks!)
  const routes: Array<{ axis: 'x' | 'z'; roadCoord: number; laneDelta: number; dir: 1 | -1; isBus?: boolean; isTaxi?: boolean }> = [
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
  ];

  routes.forEach((rt, idx) => {
    const group = new THREE.Group();
    const isBus = !!rt.isBus;
    const isTaxi = !!rt.isTaxi;
    const L = isBus ? 9.6 : 4.6;
    const W = isBus ? 2.55 : 1.98;
    const H = isBus ? 2.85 : 1.48;
    const bodyColor = isBus ? '#0e7450' : isTaxi ? '#0f8258' : colors[idx % colors.length];

    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.55, roughness: 0.32 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#142235', roughness: 0.15, metalness: 0.4 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.88 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(W, H * (isBus ? 0.88 : 0.52), L), bodyMat);
    body.position.y = isBus ? H * 0.52 : 0.72;
    body.castShadow = !isSoftwareGl;
    group.add(body);

    if (!isBus) {
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, H * 0.42, L * 0.54), bodyMat);
      cabin.position.set(0, 1.28, -0.15);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.89, H * 0.3, L * 0.48), glassMat);
      glass.position.set(0, 1.28, -0.15);
      group.add(cabin, glass);
      if (isTaxi) {
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(0.7, 0.2, 0.3),
          new THREE.MeshStandardMaterial({ color: '#ffd86b', emissive: '#f5b041', emissiveIntensity: 0.9 })
        );
        sign.position.set(0, 1.66, 0);
        group.add(sign);
      }
    } else {
      const windows = new THREE.Mesh(new THREE.BoxGeometry(W * 1.02, 0.9, L * 0.88), glassMat);
      windows.position.set(0, 1.95, 0);
      group.add(windows);
    }

    const hlMat = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffefc2', emissiveIntensity: 0.35 });
    headlightMats.push(hlMat);
    for (const sx of [-W * 0.34, W * 0.34]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.12), hlMat);
      hl.position.set(sx, 0.78, L * 0.5 + 0.04);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.12), new THREE.MeshStandardMaterial({ color: '#b91c1c', emissive: '#ef4444', emissiveIntensity: 0.6 }));
      tl.position.set(sx, 0.78, -L * 0.5 - 0.04);
      group.add(hl, tl);
    }

    const wheelMeshes: THREE.Object3D[] = [];
    const wGeo = new THREE.CylinderGeometry(isBus ? 0.46 : 0.36, isBus ? 0.46 : 0.36, 0.26, 10);
    wGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-W * 0.48, L * 0.31], [W * 0.48, L * 0.31], [-W * 0.48, -L * 0.31], [W * 0.48, -L * 0.31]]) {
      const wm = new THREE.Mesh(wGeo, tireMat);
      wm.position.set(wx, isBus ? 0.46 : 0.36, wz);
      group.add(wm);
      wheelMeshes.push(wm);
    }

    const startPos = -440 + ((idx * 113) % 880);
    const laneOffset = rt.roadCoord + rt.laneDelta;
    if (rt.axis === 'z') {
      group.position.set(laneOffset, 0, startPos);
      group.rotation.y = rt.dir === 1 ? 0 : Math.PI;
    } else {
      group.position.set(startPos, 0, laneOffset);
      group.rotation.y = rt.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    }
    scene.add(group);

    traffic.push({
      mesh: group,
      axis: rt.axis,
      laneOffset,
      pos: startPos,
      dir: rt.dir,
      speed: isBus ? 11 : 15 + (idx % 4) * 2.5,
      baseSpeed: isBus ? 11 : 15 + (idx % 4) * 2.5,
      length: L,
      isBus,
      wheelMeshes,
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
  const thobeLegGeo = new THREE.BoxGeometry(0.17, 0.52, 0.18);
  const armGeo = new THREE.BoxGeometry(0.14, 0.54, 0.16);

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

    const leftLeg = new THREE.Mesh(isAbaya || isThobe ? thobeLegGeo : legGeo, legMat);
    leftLeg.position.set(-0.11, isAbaya || isThobe ? 0.24 : 0.36, 0);
    const rightLeg = new THREE.Mesh(isAbaya || isThobe ? thobeLegGeo : legGeo, legMat);
    rightLeg.position.set(0.11, isAbaya || isThobe ? 0.24 : 0.36, 0);
    const leftArm = new THREE.Mesh(armGeo, mat);
    leftArm.position.set(-0.31, 1.08, 0);
    const rightArm = new THREE.Mesh(armGeo, mat);
    rightArm.position.set(0.31, 1.08, 0);
    g.add(leftLeg, rightLeg, leftArm, rightArm);

    const axis = opts.axis ?? 'z';
    const fixed = opts.fixed ?? 0;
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
      dir: i % 2 === 0 ? 1 : -1, speed: 4.3 + (i % 3) * 0.25,
      thobe: i % 3 === 0, abaya: i % 3 === 1, shemagh: i % 4 === 0, idx: idx++,
    });
  }
  // Crossing Tahlia St (walk along z at x=±20.2) while EW traffic is red.
  for (let i = 0; i < 6; i++) {
    spawnPedestrian({
      mode: 'cross', axis: 'z', fixed: i % 2 === 0 ? 20.2 : -20.2,
      start: i % 2 === 0 ? 19.6 : -19.6, minPos: -19.6, maxPos: 19.6,
      dir: i % 2 === 0 ? -1 : 1, speed: 4.3 + (i % 3) * 0.25,
      thobe: i % 3 === 1, abaya: i % 3 === 2, shemagh: i % 5 === 0, idx: idx++,
    });
  }

  return {
    update: (dt, playerX, playerZ, phase, nightFactor, elapsed = 0) => {
      for (const m of headlightMats) {
        m.emissiveIntensity = THREE.MathUtils.lerp(0.2, 2.5, nightFactor);
      }

      for (const c of traffic) {
        let shouldStop = false;
        const cx = c.mesh.position.x;
        const cz = c.mesh.position.z;

        // Yield gently to player if directly ahead
        const distPlayer = Math.hypot(cx - playerX, cz - playerZ);
        if (distPlayer < c.length + 5.5) {
          const dx = playerX - cx;
          const dz = playerZ - cz;
          const ahead = c.axis === 'z' ? dz * c.dir : dx * c.dir;
          if (ahead > 0 && ahead < c.length + 5.5) shouldStop = true;
        }

        // Obey traffic lights: stop AT the stop line on red/yellow,
        // never creep into the intersection.
        const stopsAt = [-160, 0, 160];
        const myPhase = c.axis === 'z' ? phase.ns : phase.ew;
        let stopLineDist = Infinity;
        if (myPhase !== 'green') {
          for (const inter of stopsAt) {
            const stopPos = inter - c.dir * 24; // stop line before crossing
            const diff = (stopPos - c.pos) * c.dir;
            if (diff > 0.5 && diff < stopLineDist) stopLineDist = diff; // already past line: clear the junction
          }
        }
        if (stopLineDist < 34) shouldStop = true;
        // Congestion: queue behind the car ahead in the same lane
        for (const o of traffic) {
          if (o === c || o.axis !== c.axis || Math.abs(o.laneOffset - c.laneOffset) > 0.5) continue;
          let gap = (o.pos - c.pos) * c.dir;
          if (gap < -470) gap += 940; if (gap > 470) gap -= 940;
          if (gap > 0 && gap < c.length + 7) {
            shouldStop = true;
            stopLineDist = Math.min(stopLineDist, Math.max(0, gap - c.length - 2.5));
          }
        }

        const targetSpeed = shouldStop
          ? Math.max(0, Math.min(c.baseSpeed, stopLineDist * 0.55))
          : c.baseSpeed;
        c.speed = THREE.MathUtils.lerp(c.speed, targetSpeed, Math.min(1, dt * 4.5));
        let advance = c.speed * c.dir * dt;
        if (stopLineDist !== Infinity && advance * c.dir > Math.max(0, stopLineDist)) {
          advance = Math.max(0, stopLineDist) * c.dir;
          c.speed = 0;
        }
        c.pos += advance;
        if (c.pos > 470) c.pos = -470;
        if (c.pos < -470) c.pos = 470;

        if (c.axis === 'z') c.mesh.position.z = c.pos;
        else c.mesh.position.x = c.pos;

        const spin = c.speed * dt * 2.1;
        for (const w of c.wheelMeshes) w.rotation.x += spin;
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
          p.mesh.position.y = Math.abs(Math.sin(p.phase)) * 0.32;
          p.mesh.rotation.y = Math.atan2(p.fleeVx, p.fleeVz);
          const runSwing = Math.sin(p.phase) * 0.85;
          p.leftLeg.rotation.x = runSwing;
          p.rightLeg.rotation.x = -runSwing;
          if (p.leftArm && p.rightArm) {
            p.leftArm.rotation.x = -2.7 + Math.sin(p.phase) * 0.3;
            p.rightArm.rotation.x = -2.7 - Math.sin(p.phase) * 0.3;
          }
          if (p.fleeTimer <= 0) {
            p.mesh.position.y = 0;
            if (p.leftArm) p.leftArm.rotation.x = 0;
            if (p.rightArm) p.rightArm.rotation.x = 0;
            if (p.mode === 'line') {
              // Back to the ORIGINAL sidewalk line — never adopt
              // wherever the panic ended (that put people in the street).
              p.fixedCoord = p.homeFixed;
              p.minPos = p.homeMin;
              p.maxPos = p.homeMax;
              const along = p.axis === 'x' ? p.mesh.position.x : p.mesh.position.z;
              p.pos = Math.max(p.minPos, Math.min(p.maxPos, along));
              p.returning = true;
            } else if (p.mode === 'idle') {
              p.returning = true;
            } else if (p.mode === 'circle') {
              p.orbitAngle = Math.atan2(p.mesh.position.z - (p.centerZ ?? 0), p.mesh.position.x - (p.centerX ?? 0));
            } else if (p.mode === 'cross') {
              p.dir = p.pos >= 0 ? -1 : 1;
            }
          }
          continue;
        }
        if (p.returning) {
          // Walk back to the home sidewalk spot/line after panicking.
          const tx = p.mode === 'line' ? (p.axis === 'x' ? p.pos : p.homeFixed) : p.homeX;
          const tz = p.mode === 'line' ? (p.axis === 'x' ? p.homeFixed : p.pos) : p.homeZ;
          const dx = tx - p.mesh.position.x;
          const dz = tz - p.mesh.position.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.25) {
            p.returning = false;
            p.mesh.position.x = tx;
            p.mesh.position.z = tz;
          } else {
            const step = Math.min(d, 3.1 * dt);
            p.mesh.position.x += (dx / d) * step;
            p.mesh.position.z += (dz / d) * step;
            if (isOnRoadSurface(p.mesh.position.x, p.mesh.position.z, 0.4)) {
              const safe = nearestPedestrianSafePoint(p.mesh.position.x, p.mesh.position.z);
              p.mesh.position.x = safe.x;
              p.mesh.position.z = safe.z;
            }
            p.mesh.rotation.y = Math.atan2(dx, dz);
            p.phase += dt * 9;
            const swing = Math.sin(p.phase) * 0.55;
            p.leftLeg.rotation.x = swing;
            p.rightLeg.rotation.x = -swing;
            if (p.leftArm && p.rightArm) {
              p.leftArm.rotation.x = -swing * 0.65;
              p.rightArm.rotation.x = swing * 0.65;
            }
          }
          continue;
        }
        if (p.mode === 'idle') {
          p.phase += dt * 1.6;
          p.mesh.position.y = Math.sin(p.phase) * 0.015;
          continue;
        }

        if (p.mode === 'circle') {
          p.orbitAngle = (p.orbitAngle ?? 0) + p.speed * p.dir * dt;
          const r = p.orbitR ?? 22;
          const nx = (p.centerX ?? 0) + Math.cos(p.orbitAngle) * r;
          const nz = (p.centerZ ?? 0) + Math.sin(p.orbitAngle) * r;
          const vx = -Math.sin(p.orbitAngle) * p.dir;
          const vz = Math.cos(p.orbitAngle) * p.dir;
          p.mesh.position.set(nx, 0, nz);
          p.mesh.rotation.y = Math.atan2(vx, vz);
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
          if (!atCurb || (carsRed && canClear)) {
            p.pos += p.speed * p.dir * dt;
            if (p.pos >= p.maxPos) { p.pos = p.maxPos; p.dir = -1; }
            if (p.pos <= p.minPos) { p.pos = p.minPos; p.dir = 1; }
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
          if (atCurb && !(carsRed && canClear)) continue; // waiting at curb, no leg swing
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
        const swing = Math.sin(p.phase) * 0.45;
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        if (p.leftArm && p.rightArm) {
          p.leftArm.rotation.x = -swing * 0.65;
          p.rightArm.rotation.x = swing * 0.65;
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
        hw: c.isBus ? 1.35 : 1.05,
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
    dispose: () => {},
  };
}
