import * as THREE from 'three';
import { TextureBundle, createSignTexture } from './textures';
import { BusinessDef, ColliderBox, ColliderCircle, LandmarkDef } from './types';
import {
  BUSINESSES,
  DRIVEWAYS,
  HOME,
  LAKE,
  JAIL,
  LANDMARKS,
  PARKS,
  PARKING_LOTS,
  ROADS,
  ROUNDABOUTS,
  TERRAIN_SIZE,
  isOnRoadSurface,
  WORLD_HALF_SIZE,
} from './worldData';
import { buildAirliner, buildAirportEntranceComplex } from './otherCities';

export interface DoorEntry {
  business: BusinessDef;
  pivot: THREE.Group;
  openAmount: number;
  targetOpen: number;
  worldPos: THREE.Vector3;
  interiorCenter?: THREE.Vector3;
  interiorRadius?: number;
}

export interface SignalGroup {
  x: number;
  z: number;
  nsGreen: THREE.MeshStandardMaterial;
  nsYellow: THREE.MeshStandardMaterial;
  nsRed: THREE.MeshStandardMaterial;
  ewGreen: THREE.MeshStandardMaterial;
  ewYellow: THREE.MeshStandardMaterial;
  ewRed: THREE.MeshStandardMaterial;
}

export type SignalPhase = 'green' | 'yellow' | 'red';
// 19s cycle: NS green 8s, NS yellow 1.5s, EW green 8s, EW yellow 1.5s.
export function signalPhaseAt(elapsed: number): { ns: SignalPhase; ew: SignalPhase } {
  const t = elapsed % 19;
  if (t < 8) return { ns: 'green', ew: 'red' };
  if (t < 9.5) return { ns: 'yellow', ew: 'red' };
  if (t < 17.5) return { ns: 'red', ew: 'green' };
  return { ns: 'red', ew: 'yellow' };
}

export interface CityBuildResult {
  collidersBox: ColliderBox[];
  collidersCircle: ColliderCircle[];
  doors: DoorEntry[];
  signals: SignalGroup[];
  setNightFactor: (nightFactor: number, elapsed: number) => void;
  roadMats: THREE.MeshStandardMaterial[];
  signalStateNSGreen: (elapsed: number) => boolean;
  updateGarageDoor: (playerX: number, playerZ: number, dt: number) => void;
  signalPhase: (elapsed: number) => { ns: SignalPhase; ew: SignalPhase };
  dispose: () => void;
}

export function buildRiyadhCity(
  scene: THREE.Scene,
  textures: TextureBundle,
  isSoftwareGl: boolean
): CityBuildResult {
  const collidersBox: ColliderBox[] = [];
  const collidersCircle: ColliderCircle[] = [];
  const doors: DoorEntry[] = [];
  const signals: SignalGroup[] = [];
  const nightEmissiveMats: Array<{ mat: THREE.MeshStandardMaterial; day: number; night: number }> = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const animatedObjects: Array<(elapsed: number) => void> = [];
  // Home garage roller door (opens as you approach, solid when closed)
  let garageDoorGroup: THREE.Group | null = null;
  let garageDoorCollider: ColliderBox | null = null;
  let garageOpenAmount = 0;

  const registerNightMat = (mat: THREE.MeshStandardMaterial, day = 0, night = 1.6) => {
    nightEmissiveMats.push({ mat, day, night });
    return mat;
  };

  // --- Shared PBR Materials ---
  // Anti z-fighting: ground layers are separated by real height gaps AND
  // polygon offsets, so road colours/markings never flicker while moving.
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.roadNS,
    bumpMap: textures.roadBump, bumpScale: 0.35,
    roughness: 0.68, // real asphalt is rough, not polished metal
    metalness: 0.0,
    envMapIntensity: 0.35,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const highwayMat = new THREE.MeshStandardMaterial({
    map: textures.roadHighway,
    bumpMap: textures.roadBump, bumpScale: 0.15,
    roughness: 0.8,
    metalness: 0.0,
    envMapIntensity: 0.35,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const asphaltPlainMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltPlain,
    bumpMap: textures.roadBump, bumpScale: 0.12,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.3,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    bumpMap: textures.sidewalkBump, bumpScale: 0.25,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.3,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const desertMat = new THREE.MeshStandardMaterial({
    map: textures.desertSand,
    bumpMap: textures.sandBump, bumpScale: 0.4,
    roughness: 0.97,
    metalness: 0.0,
    envMapIntensity: 0.22,
    polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4,
  });
  const grassMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    bumpMap: textures.grassBump, bumpScale: 0.2,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.25,
  });
  // Real grass: instanced tufts of thin tapered blades (never cones),
  // scattered ONLY on actual lawns — rejected on roads, sidewalks, paths,
  // water, driveways and buildings. One draw call.
  if (!isSoftwareGl) {
    const isLowPower = typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency ?? 8) <= 4 || window.innerWidth <= 820);
    // Actual grass rectangles: [cx, cz, w, d]
    const areas: Array<[number, number, number, number]> = [
      ...PARKS.filter((pk) => !(pk.x === 245 && pk.z === 245)) // that lawn is the souq plaza now
        .map((pk) => [pk.x, pk.z, pk.w - 2, pk.d - 2] as [number, number, number, number]),
      [612, 446, 152, 118], [612, 372, 136, 42], // حي البحيرة lawns
      [-612, -85, 116, 116], // وادي حنيفة
      [-85, -85, 114, 114], // حديقة الملك عبدالله
    ];
    const onGrass = (x: number, z: number): boolean => {
      if (isOnRoadSurface(x, z, 5.2)) return false; // road + sidewalk + curb
      // Lake water + sand rim
      const le = ((x - LAKE.x) / (LAKE.rx + 6)) ** 2 + ((z - LAKE.z) / (LAKE.rz + 5)) ** 2;
      if (le < 1) return false;
      if (x > 514 && x < 668 && z > 392 && z < 414) return false; // lake street + sidewalks
      if (x > 614 && x < 642 && z > 402 && z < 460) return false; // home driveway/garage
      if (x > 584 && x < 616 && z > 436 && z < 460) return false; // house
      if (Math.abs(x - 612) < 3.2 && z > 386 && z < 414) return false; // lake path
      if (Math.abs(z - 392.5) < 2.6 && x > 550 && x < 674) return false; // lakeside path
      if (Math.abs(x + 612) < 15 && Math.abs(z + 85) < 62) return false; // wadi river + banks
      if (Math.abs(z + 85) < 3.4 && x > -676 && x < -548) return false; // wadi bridge path
      if (Math.hypot(x + 85, z + 85) < 15.5) return false; // king park fountain
      if (Math.abs(x + 85) < 3.4 && Math.abs(z + 85) < 60) return false; // king park paths
      if (Math.abs(z + 85) < 3.4 && Math.abs(x + 85) < 60) return false;
      for (const pk of PARKS) {
        if (Math.abs(x - pk.x) < pk.w / 2 && Math.abs(z - pk.z) < pk.d / 2) {
          if (Math.abs(x - pk.x) < 2.8 || Math.abs(z - pk.z) < 2.8) return false; // cross paths
          if (Math.hypot(x - pk.x, z - pk.z) < 6.2) return false; // fountain
        }
      }
      for (const d of DRIVEWAYS) {
        if (x > d.minX - 1 && x < d.maxX + 1 && z > d.minZ - 1 && z < d.maxZ + 1) return false;
      }
      return true;
    };
    // One tuft = 7 thin tapered blades fanning out, dark base -> light tip.
    const bladePos: number[] = [];
    const bladeCol: number[] = [];
    const base = new THREE.Color('#2c6e35');
    const tip = new THREE.Color('#7cc95e');
    for (let b = 0; b < 7; b++) {
      const ang = (b / 7) * Math.PI * 2;
      const lean = 0.10 + (b % 3) * 0.07;
      const h = 0.34 + (b % 4) * 0.07;
      const wdt = 0.035;
      const px = Math.cos(ang), pz = Math.sin(ang);
      const tx = -pz * wdt, tz = px * wdt;
      const ox = px * 0.05, oz = pz * 0.05;
      bladePos.push(ox - tx, 0, oz - tz, ox + tx, 0, oz + tz, ox + px * lean, h, oz + pz * lean);
      bladeCol.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
    }
    const tuftGeo = new THREE.BufferGeometry();
    tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladePos, 3));
    tuftGeo.setAttribute('color', new THREE.Float32BufferAttribute(bladeCol, 3));
    tuftGeo.computeVertexNormals();
    const tuftMat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.95, side: THREE.DoubleSide,
    });
    const COUNT = isLowPower ? 5000 : 9500;
    const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, COUNT);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const col = new THREE.Color();
    const posV = new THREE.Vector3();
    const sclV = new THREE.Vector3();
    let seed = 1234567;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    let placed = 0;
    for (let tries = 0; tries < COUNT * 6 && placed < COUNT; tries++) {
      const a = areas[(rnd() * areas.length) | 0];
      const x = a[0] + (rnd() - 0.5) * a[2];
      const z = a[1] + (rnd() - 0.5) * a[3];
      if (!onGrass(x, z)) continue;
      e.set(0, rnd() * Math.PI * 2, 0);
      q.setFromEuler(e);
      const sc = 0.85 + rnd() * 0.9;
      posV.set(x, 0.10, z);
      sclV.set(sc, sc * (0.85 + rnd() * 0.5), sc);
      m4.compose(posV, q, sclV);
      tufts.setMatrixAt(placed, m4);
      const v = 0.82 + rnd() * 0.36;
      tufts.setColorAt(placed, col.setRGB(v, v, v));
      placed++;
    }
    tufts.count = placed;
    tufts.instanceMatrix.needsUpdate = true;
    if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
    scene.add(tufts);
  }

  // Flowers 🌹: colorful rose beds with soil + stone edging around the lake,
  // in the parks, at the boulevard, along وادي حنيفة and on roundabout
  // islands. Instanced (bushes + stems + petal heads + centers = 4 draw
  // calls), never on roads/water/paths.
  {
    type Bed = { x: number; z: number; w: number; d: number; y: number };
    type Ring = { x: number; z: number; rIn: number; rOut: number; y: number };
    const beds: Bed[] = [];
    const rings: Ring[] = [];
    const bed = (x: number, z: number, w: number, d: number, y = 0.12) => beds.push({ x, z, w, d, y });
    // حي البحيرة: beds hugging the south shore + both ends of the lake
    bed(572, 356, 26, 5); bed(652, 356, 26, 5);
    bed(556, 372, 6, 20); bed(668, 372, 6, 20);
    // Lake-neighborhood lawns (clear of house + driveway)
    bed(558, 438, 22, 6); bed(558, 472, 22, 6);
    bed(666, 438, 22, 6); bed(666, 472, 22, 6);
    // Parks: one bed per quadrant, clear of cross paths + fountain
    for (const pk of PARKS) {
      if (pk.x === 245 && pk.z === 245) continue; // souq plaza
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        bed(pk.x + sx * pk.w * 0.26, pk.z + sz * pk.d * 0.26, Math.min(30, pk.w * 0.36), 5.5, 0.22);
      }
    }
    // حديقة الملك عبدالله: ring around the fountain + quadrant beds
    rings.push({ x: -85, z: -85, rIn: 15.5, rOut: 19, y: 0.12 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bed(-85 + sx * 30, -85 + sz * 30, 22, 6);
    // بوليفارد سيتي plaza: ring around the fountain pool + corner planters
    rings.push({ x: -250, z: 82, rIn: 20.5, rOut: 25, y: 0.52 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bed(-250 + sx * 44, 82 + sz * 40, 20, 6, 0.52);
    // بوليفارد وورلد plaza rows
    bed(-462, -46, 26, 6); bed(-398, -46, 26, 6);
    bed(-462, -124, 26, 6); bed(-398, -124, 26, 6);
    // وادي حنيفة: long beds along both river banks (split at the bridge)
    for (const sx of [-21, 21]) for (const cz of [-110, -60]) bed(-612 + sx, cz, 6, 34);
    // Roundabout islands: flower ring around each monument
    for (const rb of ROUNDABOUTS) {
      rings.push({ x: rb.x, z: rb.z, rIn: 4.2, rOut: rb.innerRadius - 2.2, y: 0.74 });
    }

    let fseed = 987654321;
    const frnd = () => { fseed = (fseed * 16807) % 2147483647; return fseed / 2147483647; };
    const flowerOk = (x: number, z: number): boolean => {
      if (isOnRoadSurface(x, z, 1.2)) return false;
      const le = ((x - LAKE.x) / (LAKE.rx + 4)) ** 2 + ((z - LAKE.z) / (LAKE.rz + 3)) ** 2;
      return le >= 1;
    };

    // Soil + stone edging (instanced unit boxes)
    const soilMat = new THREE.MeshStandardMaterial({ color: '#4a3220', roughness: 1 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: '#d8c3a5', roughness: 0.85 });
    const soil = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), soilMat, beds.length);
    const edges = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), edgeMat, beds.length * 4);
    const fm4 = new THREE.Matrix4();
    const fq = new THREE.Quaternion();
    const fone = new THREE.Vector3(1, 1, 1);
    beds.forEach((b, i) => {
      fm4.compose(new THREE.Vector3(b.x, b.y, b.z), fq, new THREE.Vector3(b.w, 0.22, b.d));
      soil.setMatrixAt(i, fm4);
      const t = 0.35, h = 0.34;
      const parts: Array<[number, number, number, number]> = [
        [b.x, b.z - b.d / 2, b.w + t, t], [b.x, b.z + b.d / 2, b.w + t, t],
        [b.x - b.w / 2, b.z, t, b.d + t], [b.x + b.w / 2, b.z, t, b.d + t],
      ];
      parts.forEach(([ex, ez, ew, ed], j) => {
        fm4.compose(new THREE.Vector3(ex, b.y + 0.04, ez), fq, new THREE.Vector3(ew, h, ed));
        edges.setMatrixAt(i * 4 + j, fm4);
      });
    });
    soil.receiveShadow = true;
    scene.add(soil, edges);
    for (const r of rings) {
      const ringSoil = new THREE.Mesh(
        new THREE.RingGeometry(r.rIn, r.rOut, 40),
        soilMat
      );
      ringSoil.rotation.x = -Math.PI / 2;
      ringSoil.position.set(r.x, r.y + 0.1, r.z);
      ringSoil.receiveShadow = true;
      scene.add(ringSoil);
      for (const rr of [r.rIn, r.rOut]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.16, 6, 44), edgeMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(r.x, r.y + 0.12, r.z);
        scene.add(rim);
      }
    }

    // Sample flower positions, weighted by bed area
    const palette = ['#e11d48', '#ec4899', '#f8fafc', '#facc15', '#a855f7', '#fb923c']
      .map((c) => new THREE.Color(c));
    type Spot = { x: number; y: number; z: number; c: number };
    const spots: Spot[] = [];
    const isLowPowerFlowers = typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency ?? 8) <= 4 || window.innerWidth <= 820);
    const DENSITY = isSoftwareGl ? 0.9 : isLowPowerFlowers ? 1.5 : 2.2; // flowers per m²
    beds.forEach((b, bi) => {
      const n = Math.round(b.w * b.d * DENSITY);
      for (let i = 0; i < n; i++) {
        const x = b.x + (frnd() - 0.5) * (b.w - 0.8);
        const z = b.z + (frnd() - 0.5) * (b.d - 0.8);
        if (!flowerOk(x, z)) continue;
        // Color bands along the bed so each bed reads as planted rows
        const band = Math.floor(((b.w >= b.d ? x - b.x : z - b.z) + 60) / 4);
        spots.push({ x, y: b.y + 0.11, z, c: (bi + band) % palette.length });
      }
    });
    rings.forEach((r, ri) => {
      const area = Math.PI * (r.rOut ** 2 - r.rIn ** 2);
      const n = Math.round(area * DENSITY);
      for (let i = 0; i < n; i++) {
        const a = frnd() * Math.PI * 2;
        const rad = Math.sqrt(r.rIn ** 2 + frnd() * (r.rOut ** 2 - r.rIn ** 2));
        const x = r.x + Math.cos(a) * rad;
        const z = r.z + Math.sin(a) * rad;
        if (!flowerOk(x, z)) continue;
        const band = Math.floor(a / (Math.PI / 5));
        spots.push({ x, y: r.y + 0.11, z, c: (ri + band) % palette.length });
      }
    });

    // Green rose bushes under the flowers (one instanced sphere per ~6 spots)
    const bushGeo = new THREE.SphereGeometry(0.55, 8, 6);
    const bushMat = new THREE.MeshStandardMaterial({ color: '#1e7a3c', roughness: 0.95 });
    const bushCount = Math.ceil(spots.length / 6);
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    const fe = new THREE.Euler();
    const fcol = new THREE.Color();
    for (let i = 0; i < bushCount; i++) {
      const s = spots[Math.min(spots.length - 1, i * 6 + ((frnd() * 6) | 0))];
      fe.set(0, frnd() * Math.PI * 2, 0);
      fq.setFromEuler(fe);
      const sc = 0.9 + frnd() * 0.9;
      fm4.compose(
        new THREE.Vector3(s.x, s.y + 0.22, s.z), fq,
        new THREE.Vector3(sc * 1.5, sc * 0.62, sc * 1.5)
      );
      bushes.setMatrixAt(i, fm4);
      const v = 0.8 + frnd() * 0.45;
      bushes.setColorAt(i, fcol.setRGB(v, v, v));
    }
    bushes.castShadow = !isSoftwareGl;
    scene.add(bushes);

    // Stems: two crossed thin quads + two leaves, green
    const stemPos: number[] = [];
    const quad = (ax: number, az: number) => {
      const w = 0.022;
      stemPos.push(-az * w, 0, ax * w, az * w, 0, -ax * w, 0, 0.58, 0);
      stemPos.push(-az * w, 0, ax * w, 0, 0.58, 0, -az * w * 2, 0.3, ax * w * 2);
    };
    quad(1, 0); quad(0, 1);
    stemPos.push(0, 0.26, 0, 0.2, 0.36, 0.06, 0.05, 0.2, -0.05); // leaf
    stemPos.push(0, 0.34, 0, -0.18, 0.44, -0.05, -0.04, 0.28, 0.05); // leaf
    const stemGeo = new THREE.BufferGeometry();
    stemGeo.setAttribute('position', new THREE.Float32BufferAttribute(stemPos, 3));
    stemGeo.computeVertexNormals();
    const stems = new THREE.InstancedMesh(
      stemGeo,
      new THREE.MeshStandardMaterial({ color: '#2c7a3a', roughness: 0.95, side: THREE.DoubleSide }),
      spots.length
    );

    // Heads: 6 cupped petals (white, tinted per instance) + yellow center
    const petalPos: number[] = [];
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      const tipA = a, side = 0.55;
      petalPos.push(
        0, 0.62, 0,
        Math.cos(a - side) * 0.1, 0.6, Math.sin(a - side) * 0.1,
        Math.cos(tipA) * 0.19, 0.56, Math.sin(tipA) * 0.19,
        0, 0.62, 0,
        Math.cos(tipA) * 0.19, 0.56, Math.sin(tipA) * 0.19,
        Math.cos(a + side) * 0.1, 0.6, Math.sin(a + side) * 0.1,
      );
    }
    const headGeo = new THREE.BufferGeometry();
    headGeo.setAttribute('position', new THREE.Float32BufferAttribute(petalPos, 3));
    headGeo.computeVertexNormals();
    const heads = new THREE.InstancedMesh(
      headGeo,
      new THREE.MeshStandardMaterial({
        color: '#ffffff', roughness: 0.6, side: THREE.DoubleSide,
        emissive: '#ffffff', emissiveIntensity: 0.12,
      }),
      spots.length
    );
    const centers = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.06, 7, 5),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.7 }),
      spots.length
    );

    const fPosV = new THREE.Vector3();
    const fSclV = new THREE.Vector3();
    spots.forEach((s, i) => {
      fe.set((frnd() - 0.5) * 0.22, frnd() * Math.PI * 2, (frnd() - 0.5) * 0.22);
      fq.setFromEuler(fe);
      const sc = 0.85 + frnd() * 0.85;
      fPosV.set(s.x, s.y, s.z);
      fSclV.set(sc, sc, sc);
      fm4.compose(fPosV, fq, fSclV);
      stems.setMatrixAt(i, fm4);
      heads.setMatrixAt(i, fm4);
      heads.setColorAt(i, palette[s.c]);
      fPosV.set(s.x, s.y + 0.62 * sc, s.z);
      fSclV.set(sc, sc * 0.7, sc);
      fm4.compose(fPosV, fq, fSclV);
      centers.setMatrixAt(i, fm4);
    });
    for (const m of [stems, heads, centers]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      scene.add(m);
    }
    void fone;
  }
  const glassTowerMat = new THREE.MeshStandardMaterial({
    map: textures.skyscraperDay,
    bumpMap: textures.facadeBump, bumpScale: 0.1,
    emissive: '#ffffff',
    emissiveMap: textures.skyscraperEmissive,
    emissiveIntensity: 0.15,
    roughness: 0.12, // reflective curtain-wall glass
    metalness: 0.75,
    envMapIntensity: 1.7,
  });
  registerNightMat(glassTowerMat, 0.1, 1.6);

  const najdiMat = new THREE.MeshStandardMaterial({
    map: textures.najdiWall,
    bumpMap: textures.najdiBump, bumpScale: 0.3,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.28,
  });
  const goldAccentMat = new THREE.MeshStandardMaterial({
    color: '#e8b85c',
    emissive: '#7a5210',
    emissiveIntensity: 0.35,
    metalness: 0.95,
    roughness: 0.18,
  });
  const lampBulbMat = registerNightMat(
    new THREE.MeshStandardMaterial({
      color: '#fff4d6',
      emissive: '#ffcf7a',
      emissiveIntensity: 0.1,
      roughness: 0.2,
    }),
    0.05,
    1.9
  );
  const archGlowMat = registerNightMat(
    new THREE.MeshStandardMaterial({
      color: '#e5f2ff',
      emissive: '#7bc4ff',
      emissiveIntensity: 0.2,
      roughness: 0.25,
      metalness: 0.4,
    }),
    0.15,
    2.4
  );

  // 1. Expansive Desert Ground Plane + Surrounding Escarpment Dunes
  const groundGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE);
  const ground = new THREE.Mesh(groundGeo, desertMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.3;
  ground.receiveShadow = true;
  scene.add(ground);

  // Paved city plateau slightly above desert
  const cityBaseMat = sidewalkMat.clone();
  cityBaseMat.polygonOffset = true; cityBaseMat.polygonOffsetFactor = 3; cityBaseMat.polygonOffsetUnits = 3;
  if (cityBaseMat.map) {
    cityBaseMat.map = cityBaseMat.map.clone();
    cityBaseMat.map.repeat.set(240, 240);
    cityBaseMat.color = new THREE.Color('#cfc4ae');
    cityBaseMat.map.needsUpdate = true;
  }
  const cityBase = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_HALF_SIZE * 2, WORLD_HALF_SIZE * 2),
    cityBaseMat
  );
  cityBase.rotation.x = -Math.PI / 2;
  cityBase.position.y = -0.15;
  cityBase.receiveShadow = true;
  scene.add(cityBase);

  // NOTE: outer dune cones were removed (v29.26) — from far away the fog
  // turned them into a flat light-blue polygon shape behind the buildings.

  // 2. Road Network — intersections derived from the actual road grid so
  // EVERY crossing is treated: lane markings stop before the junction,
  // crosswalks sit across the real road width, and nothing overlaps.
  interface Crossing { x: number; z: number; nsWidth: number; ewWidth: number }
  const crossings: Crossing[] = [];
  for (const ns of ROADS.filter((r) => r.axis === 'z')) {
    for (const ew of ROADS.filter((r) => r.axis === 'x')) {
      if (Math.abs(ns.x - ew.x) > ew.length / 2 || Math.abs(ew.z - ns.z) > ns.length / 2) continue;
      if (ROUNDABOUTS.some((rb) => Math.abs(rb.x - ns.x) < 1 && Math.abs(rb.z - ew.z) < 1)) continue;
      crossings.push({ x: ns.x, z: ew.z, nsWidth: ns.width, ewWidth: ew.width });
    }
  }
  const CROSSWALK_DEPTH = 4.6; // zebra band depth along the road
  const junctionHalfAlong = (r: (typeof ROADS)[number], c: Crossing) =>
    (r.axis === 'z' ? c.ewWidth : c.nsWidth) / 2 + CROSSWALK_DEPTH + 1.2;

  for (const r of ROADS) {
    const halfLen = r.length / 2;
    // Plain asphalt base for the full length (clean joins under junctions)
    const base = new THREE.Mesh(new THREE.PlaneGeometry(r.width, r.length), asphaltPlainMat);
    base.rotation.x = -Math.PI / 2;
    if (r.axis === 'x') base.rotation.z = Math.PI / 2;
    base.position.set(r.x, 0.02, r.z);
    base.receiveShadow = true;
    scene.add(base);

    // Blocked spans along this road: junctions + roundabouts
    const blocked: Array<[number, number]> = [];
    for (const c of crossings) {
      const along = r.axis === 'z' ? c.z - r.z : c.x - r.x;
      const across = r.axis === 'z' ? c.x - r.x : c.z - r.z;
      if (Math.abs(across) < 1 && Math.abs(along) < halfLen) {
        const h = junctionHalfAlong(r, c);
        blocked.push([along - h, along + h]);
      }
    }
    for (const rb of ROUNDABOUTS) {
      const along = r.axis === 'z' ? rb.z - r.z : rb.x - r.x;
      const across = r.axis === 'z' ? rb.x - r.x : rb.z - r.z;
      if (Math.abs(across) < rb.outerRadius + 8 && Math.abs(along) < halfLen) {
        blocked.push([along - rb.outerRadius - 4, along + rb.outerRadius + 4]);
      }
    }
    blocked.sort((a, b) => a[0] - b[0]);
    const segments: Array<[number, number]> = [];
    let cursor = -halfLen;
    for (const [b0, b1] of blocked) {
      if (b0 > cursor + 3) segments.push([cursor, Math.min(b0, halfLen)]);
      cursor = Math.max(cursor, b1);
    }
    if (cursor < halfLen - 3) segments.push([cursor, halfLen]);

    // Lane-marked asphalt only between junctions (lines stop at crossings)
    for (const [a0, a1] of segments) {
      const segLen = a1 - a0;
      const mid = (a0 + a1) / 2;
      const mat = r.isHighway ? highwayMat.clone() : roadMat.clone();
      if (mat.map) {
        mat.map = mat.map.clone();
        mat.map.repeat.set(1, Math.max(1, Math.round(segLen / 42)));
        mat.map.needsUpdate = true;
      }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(r.width, segLen), mat);
      mesh.rotation.x = -Math.PI / 2;
      if (r.axis === 'x') mesh.rotation.z = Math.PI / 2;
      if (r.axis === 'z') mesh.position.set(r.x, 0.11, r.z + mid);
      else mesh.position.set(r.x + mid, 0.11, r.z);
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    // Raised sidewalks + curbs, CUT at every driveway mouth (v29.28):
    // workshops/gas/garage entrances are flush drive-in aprons straight
    // from the street — no sidewalk tiles or curb across the entrance.
    const walkW = r.isHighway ? 4.2 : 3.4;
    for (const [a0, a1] of segments) {
      for (const side of [-1, 1]) {
        const off = r.width / 2 + walkW / 2 + 0.28;
        const bandC = (r.axis === 'z' ? r.x : r.z) + side * off;
        // Driveway cuts overlapping this sidewalk band
        const cuts: Array<[number, number]> = [];
        for (const d of DRIVEWAYS) {
          const dMin = r.axis === 'z' ? d.minX : d.minZ;
          const dMax = r.axis === 'z' ? d.maxX : d.maxZ;
          if (bandC < dMin - 1 || bandC > dMax + 1) continue;
          const along0 = (r.axis === 'z' ? d.minZ : d.minX) - (r.axis === 'z' ? r.z : r.x);
          const along1 = (r.axis === 'z' ? d.maxZ : d.maxX) - (r.axis === 'z' ? r.z : r.x);
          if (along1 > a0 && along0 < a1) cuts.push([Math.max(a0, along0), Math.min(a1, along1)]);
        }
        cuts.sort((x, y) => x[0] - y[0]);
        const subs: Array<[number, number]> = [];
        let cur = a0;
        for (const [c0, c1] of cuts) { if (c0 > cur + 1) subs.push([cur, c0]); cur = Math.max(cur, c1); }
        if (cur < a1 - 1) subs.push([cur, a1]);
        for (const [s0, s1] of subs) {
          const segLen = s1 - s0;
          const mid = (s0 + s1) / 2;
          const walkMat = sidewalkMat.clone();
          if (walkMat.map) {
            walkMat.map = walkMat.map.clone();
            walkMat.map.repeat.set(1, Math.max(2, Math.round(segLen / 7)));
            walkMat.map.needsUpdate = true;
          }
          const walk = new THREE.Mesh(
            r.axis === 'z' ? new THREE.BoxGeometry(walkW, 0.18, segLen) : new THREE.BoxGeometry(segLen, 0.18, walkW),
            walkMat
          );
          if (r.axis === 'z') walk.position.set(r.x + side * off, 0.14, r.z + mid);
          else walk.position.set(r.x + mid, 0.14, r.z + side * off);
          walk.receiveShadow = true;
          scene.add(walk);
          const curbMat = new THREE.MeshStandardMaterial({ map: textures.curbStripe.clone(), roughness: 0.65 });
          if (curbMat.map) {
            curbMat.map.repeat.set(Math.max(2, Math.round(segLen / 3.2)), 1);
            curbMat.map.needsUpdate = true;
          }
          const curb = new THREE.Mesh(
            r.axis === 'z' ? new THREE.BoxGeometry(0.55, 0.3, segLen) : new THREE.BoxGeometry(segLen, 0.3, 0.55),
            curbMat
          );
          const coff = r.width / 2 + 0.28;
          if (r.axis === 'z') curb.position.set(r.x + side * coff, 0.2, r.z + mid);
          else curb.position.set(r.x + mid, 0.2, r.z + side * coff);
          curb.receiveShadow = true;
          scene.add(curb);
        }
      }
    }
  }

  // Junctions: plain asphalt box exactly the crossing roads' footprint,
  // zebra crossings across each approach's real width, approach-only stop
  // lines, corner sidewalk pads, and traffic lights at every junction.
  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#dbeafe',
    emissiveIntensity: 0.35,
    roughness: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const arrowMat = new THREE.MeshBasicMaterial({ map: textures.laneArrow, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  for (const c of crossings) {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(c.nsWidth, c.ewWidth), asphaltPlainMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(c.x, 0.07, c.z);
    patch.receiveShadow = true;
    scene.add(patch);

    const hx = c.nsWidth / 2; // half width of N-S road (x extent)
    const hz = c.ewWidth / 2; // half width of E-W road (z extent)
    // Zebra across N-S road (north & south approaches): stripes span road width
    for (const dir of [-1, 1]) {
      for (let s = -hx + 2.2; s <= hx - 2.2; s += 3.2) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.4, CROSSWALK_DEPTH - 0.6), stripeMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(c.x + s, 0.17, c.z + dir * (hz + CROSSWALK_DEPTH / 2 + 0.4));
        scene.add(stripe);
      }
      for (let s = -hz + 2.2; s <= hz - 2.2; s += 3.2) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(CROSSWALK_DEPTH - 0.6, 1.4), stripeMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(c.x + dir * (hx + CROSSWALK_DEPTH / 2 + 0.4), 0.17, c.z + s);
        scene.add(stripe);
      }
    }
    // Stop lines on the approach half only (right-hand traffic)
    const stopDefs: Array<[number, number, number, number]> = [
      // [x, z, w, d] — south approach (traffic heading north, right half = +x side... kept simple: approach half)
      [c.x + hx / 2, c.z + hz + CROSSWALK_DEPTH + 1.6, hx - 1, 0.9],
      [c.x - hx / 2, c.z - hz - CROSSWALK_DEPTH - 1.6, hx - 1, 0.9],
      [c.x + hx + CROSSWALK_DEPTH + 1.6, c.z - hz / 2, 0.9, hz - 1],
      [c.x - hx - CROSSWALK_DEPTH - 1.6, c.z + hz / 2, 0.9, hz - 1],
    ];
    for (const [sx, sz, sw, sd] of stopDefs) {
      const stop = new THREE.Mesh(new THREE.PlaneGeometry(sw, sd), stripeMat);
      stop.rotation.x = -Math.PI / 2;
      stop.position.set(sx, 0.18, sz);
      scene.add(stop);
    }
    // Lane-direction arrows on approaches
    const laneOffNS = Math.min(6.5, hx * 0.45);
    const laneOffEW = Math.min(6.5, hz * 0.45);
    const arrows: Array<[number, number, number]> = [
      [c.x + laneOffNS, c.z + hz + CROSSWALK_DEPTH + 8, 0],
      [c.x - laneOffNS, c.z - hz - CROSSWALK_DEPTH - 8, Math.PI],
      [c.x + hx + CROSSWALK_DEPTH + 8, c.z - laneOffEW, Math.PI / 2],
      [c.x - hx - CROSSWALK_DEPTH - 8, c.z + laneOffEW, -Math.PI / 2],
    ];
    for (const [ax, az, rot] of arrows) {
      const arrow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.2), arrowMat);
      arrow.rotation.x = -Math.PI / 2;
      arrow.rotation.z = rot;
      arrow.position.set(ax, 0.19, az);
      scene.add(arrow);
    }
    // Corner sidewalk pads (fill the corner, never on asphalt)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 4.6), sidewalkMat);
        pad.position.set(c.x + sx * (hx + 2.6), 0.14, c.z + sz * (hz + 2.6));
        pad.receiveShadow = true;
        scene.add(pad);
      }
    }

    // Traffic lights at every junction
    {
      const nsGreen = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#22c55e', emissiveIntensity: 2.2 });
      const nsYellow = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#facc15', emissiveIntensity: 0.1 });
      const nsRed = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#ef4444', emissiveIntensity: 0.1 });
      const ewGreen = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#22c55e', emissiveIntensity: 0.1 });
      const ewYellow = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#facc15', emissiveIntensity: 0.1 });
      const ewRed = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#ef4444', emissiveIntensity: 2.2 });
      const poleMat = new THREE.MeshStandardMaterial({ color: '#2b313c', metalness: 0.7, roughness: 0.4 });
      const corners = [
        { cx: c.x - hx - 1.6, cz: c.z - hz - 1.6, isNS: true },
        { cx: c.x + hx + 1.6, cz: c.z + hz + 1.6, isNS: true },
        { cx: c.x + hx + 1.6, cz: c.z - hz - 1.6, isNS: false },
        { cx: c.x - hx - 1.6, cz: c.z + hz + 1.6, isNS: false },
      ];
      for (const corner of corners) {
        const g = new THREE.Group();
        g.position.set(corner.cx, 0, corner.cz);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 6.8, 8), poleMat);
        pole.position.y = 3.4;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(corner.isNS ? 0.18 : 3.4, 0.18, corner.isNS ? 3.4 : 0.18), poleMat);
        arm.position.set(corner.isNS ? 0 : corner.cx > c.x ? -1.5 : 1.5, 6.4, corner.isNS ? (corner.cz > c.z ? -1.5 : 1.5) : 0);
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.55), poleMat);
        housing.position.set(arm.position.x * 1.4, 6.1, arm.position.z * 1.4);
        const topLight = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), corner.isNS ? nsRed : ewRed);
        topLight.position.set(housing.position.x, 6.55, housing.position.z);
        const midLight = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), corner.isNS ? nsYellow : ewYellow);
        midLight.position.set(housing.position.x, 6.1, housing.position.z);
        const botLight = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), corner.isNS ? nsGreen : ewGreen);
        botLight.position.set(housing.position.x, 5.65, housing.position.z);
        g.add(pole, arm, housing, topLight, midLight, botLight);
        scene.add(g);
        collidersCircle.push({ x: corner.cx, z: corner.cz, r: 0.45, maxY: 7 });
      }
      signals.push({ x: c.x, z: c.z, nsGreen, nsYellow, nsRed, ewGreen, ewYellow, ewRed });
    }
  }
  // 3. Grand Roundabouts with Sculptural Gold Monuments
  for (const rb of ROUNDABOUTS) {
    const asphaltRing = new THREE.Mesh(
      new THREE.RingGeometry(rb.innerRadius, rb.outerRadius, 36),
      asphaltPlainMat
    );
    asphaltRing.rotation.x = -Math.PI / 2;
    asphaltRing.position.set(rb.x, 0.09, rb.z);
    scene.add(asphaltRing);

    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(rb.innerRadius, rb.innerRadius + 0.5, 0.65, 28),
      sidewalkMat
    );
    island.position.set(rb.x, 0.32, rb.z);
    island.receiveShadow = true;
    scene.add(island);

    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(rb.innerRadius - 1.2, rb.innerRadius - 1.2, 0.12, 24), grassMat);
    lawn.position.set(rb.x, 0.66, rb.z);
    scene.add(lawn);

    // Sculptural golden ring arch monument
    const arch = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.55, 10, 28), goldAccentMat);
    arch.position.set(rb.x, 6.5, rb.z);
    arch.castShadow = !isSoftwareGl;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.2, 2.2, 12), najdiMat);
    ped.position.set(rb.x, 1.5, rb.z);
    scene.add(arch, ped);
    animatedObjects.push((elapsed) => {
      arch.rotation.y = elapsed * 0.25;
    });

    // Dashed white lane ring around the roundabout
    {
      const dashCount = 28;
      const dashGeo = new THREE.PlaneGeometry(0.55, 2.6);
      const dashMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
      const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const midR = (rb.innerRadius + rb.outerRadius) / 2;
      for (let i = 0; i < dashCount; i++) {
        const a = (i / dashCount) * Math.PI * 2;
        e.set(-Math.PI / 2, 0, -a);
        q.setFromEuler(e);
        m4.compose(
          new THREE.Vector3(rb.x + Math.cos(a) * midR, 0.17, rb.z + Math.sin(a) * midR),
          q,
          new THREE.Vector3(1, 1, 1)
        );
        dashes.setMatrixAt(i, m4);
      }
      scene.add(dashes);
    }
    collidersCircle.push({ x: rb.x, z: rb.z, r: rb.innerRadius + 0.3, maxY: 12 });
  }

  // 4. Parks with Walkways & Fountains
  for (const pk of PARKS) {
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(pk.w, 0.2, pk.d), grassMat);
    lawn.position.set(pk.x, 0.1, pk.z);
    lawn.receiveShadow = true;
    scene.add(lawn);

    // Cross stone paths
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(pk.w - 2, 0.24, 3.8), sidewalkMat);
    p1.position.set(pk.x, 0.12, pk.z);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, pk.d - 2), sidewalkMat);
    p2.position.set(pk.x, 0.12, pk.z);
    scene.add(p1, p2);

    // Central park fountain
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.9, 0.85, 20), sidewalkMat);
    basin.position.set(pk.x, 0.45, pk.z);
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(3.9, 3.9, 0.18, 20),
      new THREE.MeshStandardMaterial({ color: '#1b99c4', roughness: 0.12, metalness: 0.35 })
    );
    water.position.set(pk.x, 0.78, pk.z);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.65, 2.2, 10), goldAccentMat);
    spout.position.set(pk.x, 1.4, pk.z);
    scene.add(basin, water, spout);
    collidersCircle.push({ x: pk.x, z: pk.z, r: 4.8, maxY: 3 });
  }

  // 4b. Luxury parking lots (مواقف): dark polished asphalt, gold border,
  // white marked bays, glowing sign. Fully off the road lanes.
  {
    const lotMat = new THREE.MeshStandardMaterial({ map: textures.asphaltPlain, roughness: 0.52, metalness: 0.16 });
    const bayMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e0f2fe', emissiveIntensity: 0.3, roughness: 0.5 });
    const bayGeo = new THREE.PlaneGeometry(0.28, 7);
    const bayXforms: Array<[number, number, number]> = [];
    for (const lot of PARKING_LOTS) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(lot.w, 0.14, lot.d), lotMat);
      slab.position.set(lot.x, 0.1, lot.z);
      slab.receiveShadow = true;
      scene.add(slab);
      // Gold border trim
      for (const [bw, bd, bx, bz] of [
        [lot.w, 0.5, lot.x, lot.z - lot.d / 2], [lot.w, 0.5, lot.x, lot.z + lot.d / 2],
        [0.5, lot.d, lot.x - lot.w / 2, lot.z], [0.5, lot.d, lot.x + lot.w / 2, lot.z],
      ] as const) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.22, bd), goldAccentMat);
        trim.position.set(bx, 0.11, bz);
        scene.add(trim);
      }
      // Marked bays along both long edges
      for (let bx = lot.x - lot.w / 2 + 4; bx <= lot.x + lot.w / 2 - 4; bx += 5.4) {
        bayXforms.push([bx, lot.z - lot.d / 2 + 3.8, 0]);
        bayXforms.push([bx, lot.z + lot.d / 2 - 3.8, 0]);
      }
      // Sign: مواقف + lot name, on a gold pole at the lot corner (off-road)
      const signTex = createSignTexture('مواقف 🅿️', lot.name, '#0b1526', '#e8b85c');
      const signMat = registerNightMat(
        new THREE.MeshStandardMaterial({ map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.5, roughness: 0.3 }),
        0.3, 1.5
      );
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 6.4, 8), goldAccentMat);
      pole.position.set(lot.x - lot.w / 2 + 1.2, 3.2, lot.z - lot.d / 2 + 1.2);
      const board = new THREE.Mesh(new THREE.BoxGeometry(9, 2.8, 0.35), signMat);
      board.position.set(pole.position.x + 4.5, 6.6, pole.position.z);
      scene.add(pole, board);
      collidersCircle.push({ x: pole.position.x, z: pole.position.z, r: 0.5, maxY: 7 });
    }
    const bays = new THREE.InstancedMesh(bayGeo, bayMat, bayXforms.length);
    const dummy = new THREE.Object3D();
    bayXforms.forEach(([bx, bz], i) => {
      dummy.position.set(bx, 0.16, bz);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      bays.setMatrixAt(i, dummy.matrix);
    });
    bays.computeBoundingSphere();
    scene.add(bays);
  }

  // 5. ALL 8 FAMOUS RIYADH LANDMARKS
  for (const lm of LANDMARKS) {
    buildLandmark(
      scene,
      lm,
      textures,
      glassTowerMat,
      najdiMat,
      goldAccentMat,
      archGlowMat,
      collidersBox,
      collidersCircle,
      nightEmissiveMats,
      animatedObjects,
      isSoftwareGl
    );
  }

  // 6. ALL 12 INTERACTIVE BUSINESSES (+ detailed walk-in interiors & swinging doors)
  for (const biz of BUSINESSES) {
    const entry = buildBusiness(
      scene,
      biz,
      textures,
      collidersBox,
      nightEmissiveMats,
      animatedObjects,
      isSoftwareGl
    );
    doors.push(entry);
    disposables.push(...[]);
  }


  // 6a. Drive-in driveway aprons (workshops / gas / garage): paved slab from
  // the road across the sidewalk on a flush ramp, yellow edge lines, so a car
  // drives straight in without mounting the curb.
  for (const d of DRIVEWAYS) {
    const w = d.maxX - d.minX;
    const dep = d.maxZ - d.minZ;
    const cx = (d.minX + d.maxX) / 2;
    const cz = (d.minZ + d.maxZ) / 2;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, dep), asphaltPlainMat);
    slab.position.set(cx, 0.17, cz);
    slab.receiveShadow = true;
    scene.add(slab);
    // Flush ramp wedge where the driveway meets the road (over the curb)
    const rampMat = new THREE.MeshStandardMaterial({ color: '#3f454e', roughness: 0.85 });
    const horiz = w > dep; // driveway runs east-west
    const ramp = new THREE.Mesh(
      horiz ? new THREE.BoxGeometry(3.4, 0.14, dep - 1) : new THREE.BoxGeometry(w - 1, 0.14, 3.4),
      rampMat
    );
    if (horiz) {
      const edgeX = d.roadX > cx ? d.maxX - 1.2 : d.minX + 1.2;
      ramp.position.set(edgeX, 0.18, cz);
      ramp.rotation.z = d.roadX > cx ? 0.09 : -0.09;
    } else {
      const edgeZ = d.roadZ > cz ? d.maxZ - 1.2 : d.minZ + 1.2;
      ramp.position.set(cx, 0.18, edgeZ);
      ramp.rotation.x = d.roadZ > cz ? -0.09 : 0.09;
    }
    scene.add(ramp);
    // Yellow edge lines + white direction dashes down the middle
    const lineMat = new THREE.MeshStandardMaterial({
      color: '#facc15', emissive: '#a16207', emissiveIntensity: 0.35, roughness: 0.6,
    });
    for (const side of [-1, 1]) {
      const line = new THREE.Mesh(
        horiz ? new THREE.BoxGeometry(w, 0.05, 0.32) : new THREE.BoxGeometry(0.32, 0.05, dep),
        lineMat
      );
      if (horiz) line.position.set(cx, 0.23, cz + side * (dep / 2 - 0.5));
      else line.position.set(cx + side * (w / 2 - 0.5), 0.23, cz);
      scene.add(line);
    }
    const dashMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
    const len = horiz ? w : dep;
    for (let t = -len / 2 + 2.5; t < len / 2 - 1; t += 4) {
      const dash = new THREE.Mesh(
        horiz ? new THREE.BoxGeometry(2.2, 0.05, 0.3) : new THREE.BoxGeometry(0.3, 0.05, 2.2),
        dashMat
      );
      if (horiz) dash.position.set(cx + t, 0.23, cz);
      else dash.position.set(cx, 0.23, cz + t);
      scene.add(dash);
    }
  }

  // 6b. Bus stations (محطات حافلات) on sidewalks + police jail (سجن الرياض)
  {
    const M = (c: string, r = 0.65) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const busSpots: Array<[number, number, number]> = [
      [19, 90, 0], [-19, -90, Math.PI], [90, 19, Math.PI / 2], [-90, -19, -Math.PI / 2],
      [179, 60, 0], [-179, -60, Math.PI], [60, 179, Math.PI / 2], [-60, -179, -Math.PI / 2],
      [359, 40, 0], [-359, -40, Math.PI], [40, 359, Math.PI / 2], [-40, -359, -Math.PI / 2],
    ];
    for (const [bx, bz, ry] of busSpots) {
      const g = new THREE.Group(); g.position.set(bx, 0, bz); g.rotation.y = ry;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(7, 0.25, 2.6), M('#0e7450'));
      roof.position.y = 3.1; g.add(roof);
      for (const px of [-3.2, 3.2]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.1, 8), M('#334155'));
        pole.position.set(px, 1.55, -1); g.add(pole);
      }
      const bench = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 0.8), M('#8a5a33'));
      bench.position.set(0, 0.75, -0.5); g.add(bench);
      const tex = createSignTexture('محطة حافلات 🚌', 'حافلات الرياض', '#052e22', '#34d399');
      const s = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.3),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.55, side: THREE.DoubleSide }));
      s.position.set(0, 2.45, 0.4); g.add(s);
      scene.add(g);
      collidersCircle.push({ x: bx, z: bz, r: 1.1, maxY: 3.2 });
    }
    // Jail: cell block with bars, bed, sign — arrest puts the player inside
    const jx = JAIL.x, jz = JAIL.z;
    const jbox = (w: number, h: number, d: number, c: string, x: number, y: number, z: number, collide = false) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(c, 0.8));
      mesh.position.set(x, y, z); mesh.castShadow = !isSoftwareGl && h > 2; scene.add(mesh);
      if (collide) collidersBox.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, maxY: y + h / 2, isBuilding: true });
      return mesh;
    };
    jbox(34, 0.3, 30, '#6b7280', jx, 0.15, jz);
    jbox(34, 9, 1, '#9aa1a9', jx, 4.5, jz - 14, true);
    jbox(1, 9, 30, '#9aa1a9', jx - 16.5, 4.5, jz, true);
    jbox(1, 9, 30, '#9aa1a9', jx + 16.5, 4.5, jz, true);
    jbox(13, 9, 1, '#9aa1a9', jx - 10.5, 4.5, jz + 14, true);
    jbox(13, 9, 1, '#9aa1a9', jx + 10.5, 4.5, jz + 14, true);
    jbox(36, 1, 32, '#374151', jx, 9.5, jz);
    // Cell bars across the middle (player cell behind them)
    for (let bx = -15; bx <= 15; bx += 1.5) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 7, 6), M('#1f2937', 0.4));
      bar.position.set(jx + bx, 3.5, jz - 2); scene.add(bar);
    }
    collidersBox.push({ minX: jx - 16, maxX: jx + 16, minZ: jz - 2.4, maxZ: jz - 1.6, maxY: 7, isBuilding: true });
    jbox(4, 0.7, 7, '#4b5563', jx - 12, 0.6, jz - 9, true); // cell bed
    jbox(3.6, 0.3, 2, '#dbe4ee', jx - 12, 1.1, jz - 11.5);
    const jtex = createSignTexture('سجن الرياض 🚔', 'ادفع الكفالة أو اهرب', '#111827', '#facc15');
    const js = new THREE.Mesh(new THREE.PlaneGeometry(18, 4.2),
      new THREE.MeshStandardMaterial({ map: jtex, emissive: '#ffffff', emissiveMap: jtex, emissiveIntensity: 0.6, side: THREE.DoubleSide }));
    js.position.set(jx, 11.5, jz + 14.6); scene.add(js);
  }

  // 7. Ambient City Skyline Blocks (Najdi villas + mid-rise & high-rise towers)
  populateDistrictBuildings(scene, glassTowerMat, najdiMat, collidersBox, isSoftwareGl);

  // 7b. Saudi heritage filling the empty corners/blocks: جبل الفيل (Elephant
  // Rock), العلا (AlUla mesas + Hegra facade), الدرعية (Diriyah mud-brick
  // old town), a Najdi fort oasis, and Najdi houses in empty mid blocks.
  populateSaudiHeritage(scene, najdiMat, collidersBox, collidersCircle, isSoftwareGl);
  populateWowDistricts(scene, glassTowerMat, najdiMat, grassMat, collidersBox, collidersCircle, isSoftwareGl);

  // 7c. حي البحيرة — purchasable house + attached garage + lake + neighbors
  {
    const H_ = HOME;
    const matCacheH = new Map<string, THREE.MeshStandardMaterial>();
    const HM = (color: string, rough = 0.75, metal = 0, emissive = '', ei = 0) => {
      const key = `${color}|${rough}|${metal}|${emissive}|${ei}`;
      let m = matCacheH.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...(emissive ? { emissive, emissiveIntensity: ei } : {}) });
        matCacheH.set(key, m);
      }
      return m;
    };
    const hbox = (w: number, h: number, d: number, color: string, x: number, y: number, z: number,
      o: { rough?: number; metal?: number; emissive?: string; ei?: number; collide?: boolean; vehicleOnly?: boolean } = {}) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), HM(color, o.rough ?? 0.75, o.metal ?? 0, o.emissive ?? '', o.ei ?? 0));
      mesh.position.set(x, y, z);
      mesh.castShadow = !isSoftwareGl && h > 2;
      mesh.receiveShadow = true;
      scene.add(mesh);
      if (o.collide) collidersBox.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, maxY: y + h / 2, isBuilding: true, vehicleOnly: o.vehicleOnly });
      return mesh;
    };
    const hcyl = (r: number, h: number, color: string, x: number, y: number, z: number, seg = 12) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), HM(color, 0.7));
      mesh.position.set(x, y, z);
      scene.add(mesh);
      return mesh;
    };
    const hsign = (title: string, sub: string, bg: string, accent: string, w: number, h: number, x: number, y: number, z: number, ry = 0) => {
      const tex = createSignTexture(title, sub, bg, accent);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.55, side: THREE.DoubleSide, roughness: 0.4 }));
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      scene.add(mesh);
      return mesh;
    };
    const tree = (x: number, z: number, s = 1) => {
      hcyl(0.28 * s, 2.6 * s, '#6b4632', x, 1.3 * s, z, 8);
      const greens = ['#16a34a', '#22c55e', '#15803d'];
      for (let i = 0; i < 3; i++) {
        const ballM = new THREE.Mesh(new THREE.SphereGeometry((1.7 - i * 0.35) * s, 12, 10), HM(greens[i], 0.9));
        ballM.position.set(x + (i - 1) * 0.7 * s, (3.4 + i * 0.85) * s, z + (i % 2 ? 0.5 : -0.4) * s);
        ballM.castShadow = !isSoftwareGl;
        scene.add(ballM);
      }
      collidersCircle.push({ x, z, r: 0.55 * s, maxY: 6 * s });
    };
    const palm = (x: number, z: number, s = 1) => {
      const trunk = hcyl(0.24 * s, 5.2 * s, '#8a6a48', x, 2.6 * s, z, 8);
      trunk.rotation.z = 0.08;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(2.3 * s, 1.1 * s, 9), HM('#1f9d55', 0.9));
      crown.position.set(x + 0.4 * s, 5.6 * s, z);
      crown.scale.y = 0.55;
      scene.add(crown);
      collidersCircle.push({ x, z, r: 0.5 * s, maxY: 6 * s });
    };

    // Green neighborhood ground + lake park
    const grass1 = new THREE.Mesh(new THREE.BoxGeometry(156, 0.12, 122), grassMat);
    grass1.position.set(612, 0.0, 446);
    grass1.receiveShadow = true;
    const grass2 = new THREE.Mesh(new THREE.BoxGeometry(140, 0.12, 46), grassMat);
    grass2.position.set(612, 0.0, 372);
    grass2.receiveShadow = true;
    scene.add(grass1, grass2);
    // Neat stone edging around the grass so ground transitions are clean
    for (const [ex, ez, ew, ed] of [[612, 385, 158, 1.2], [612, 507, 158, 1.2], [533, 446, 1.2, 124], [691, 446, 1.2, 124], [612, 349, 142, 1.2]] as Array<[number, number, number, number]>) {
      hbox(ew, 0.34, ed, '#a89a7d', ex, 0.17, ez, { rough: 0.9 });
    }
    // Paved walking paths: street -> lake, street -> house door
    hbox(4.5, 0.16, 22, '#d8c3a5', 612, 0.14, 400, { rough: 0.85 });
    hbox(120, 0.16, 3.6, '#d8c3a5', 612, 0.14, 392.5, { rough: 0.85 });

    // Neighborhood street (from outer east boulevard) + sidewalks + dashes
    const street = new THREE.Mesh(new THREE.BoxGeometry(146, 0.14, 14), asphaltPlainMat);
    street.position.set(591, 0.04, 403); // top flush at y=0.11 matching all Riyadh roads
    street.receiveShadow = true;
    scene.add(street);
    // North sidewalk (continuous along lake edge)
    const swNorth = new THREE.Mesh(new THREE.BoxGeometry(146, 0.22, 2.6), sidewalkMat);
    swNorth.position.set(591, 0.07, 394.6);
    scene.add(swNorth);
    // South sidewalk split cleanly around garage driveway apron (x = 615.5..638.5)
    const swSouthL = new THREE.Mesh(new THREE.BoxGeometry(97.5, 0.22, 2.6), sidewalkMat);
    swSouthL.position.set(566.75, 0.07, 411.4);
    const swSouthR = new THREE.Mesh(new THREE.BoxGeometry(25.5, 0.22, 2.6), sidewalkMat);
    swSouthR.position.set(651.25, 0.07, 411.4);
    scene.add(swSouthL, swSouthR);
    for (let x = 528; x < 660; x += 8) hbox(3.4, 0.04, 0.42, '#f8fafc', x, 0.12, 403, { emissive: '#ffffff', ei: 0.25 });
    // Driveway apron into the attached garage (top flush at y=0.11)
    const drive = new THREE.Mesh(new THREE.BoxGeometry(23, 0.14, 40), asphaltPlainMat);
    drive.position.set(627, 0.04, 428);
    drive.receiveShadow = true;
    scene.add(drive);
    // Entrance sign + street lamps
    hbox(0.5, 6.4, 0.5, '#7c4a2d', 546, 3.2, 395.5, { collide: true });
    hbox(0.5, 6.4, 0.5, '#7c4a2d', 546, 3.2, 410.5, { collide: true });
    hsign('حي البحيرة 🏡', 'بيوت · بحيرة · جيران', '#052e22', '#4ade80', 11, 2.6, 546, 7.0, 403, -Math.PI / 2);
    for (const lx of [560, 600, 640]) {
      hcyl(0.14, 5.6, '#334155', lx, 2.8, 394.6, 8);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), lampBulbMat);
      bulb.position.set(lx, 5.85, 394.6);
      scene.add(bulb);
      collidersCircle.push({ x: lx, z: 394.6, r: 0.4, maxY: 6 });
    }

    // ===== Lake (بحيرة) with sand rim, rocks, reeds, benches =====
    const rim = new THREE.Mesh(new THREE.CircleGeometry(1, 40), HM('#e7d3a1', 0.95));
    rim.rotation.x = -Math.PI / 2;
    rim.scale.set(LAKE.rx + 5, LAKE.rz + 4, 1);
    rim.position.set(LAKE.x, 0.1, LAKE.z);
    scene.add(rim);
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#1d7fd1', emissive: '#0b4f86', emissiveIntensity: 0.55, roughness: 0.12, metalness: 0.35,
      transparent: true, opacity: 0.92,
    });
    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 44), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.scale.set(LAKE.rx, LAKE.rz, 1);
    water.position.set(LAKE.x, 0.17, LAKE.z);
    scene.add(water);
    animatedObjects.push((elapsed) => {
      waterMat.emissiveIntensity = 0.5 + Math.sin(elapsed * 1.6) * 0.16;
      water.position.y = 0.17 + Math.sin(elapsed * 0.9) * 0.02;
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rx2 = LAKE.x + Math.cos(a) * (LAKE.rx + 2.5);
      const rz2 = LAKE.z + Math.sin(a) * (LAKE.rz + 2);
      if (i % 2 === 0) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 + (i % 3) * 0.35), HM('#9a8f7d', 0.95));
        rock.position.set(rx2, 0.55, rz2);
        rock.rotation.set(i, i * 2, 0);
        scene.add(rock);
        collidersCircle.push({ x: rx2, z: rz2, r: 1.0, maxY: 2 });
      } else {
        const reed = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.0, 7), HM('#2f9e44', 0.9));
        reed.position.set(rx2, 1.0, rz2);
        scene.add(reed);
      }
    }
    for (const bx of [578, 612, 646]) {
      hbox(3.2, 0.16, 0.95, '#8a5a33', bx, 0.72, 392.5, { collide: true });
      hbox(3.2, 0.8, 0.14, '#8a5a33', bx, 1.15, 393.05);
      hbox(0.18, 0.7, 0.8, '#3f3f46', bx - 1.35, 0.36, 392.5, { metal: 0.6 });
      hbox(0.18, 0.7, 0.8, '#3f3f46', bx + 1.35, 0.36, 392.5, { metal: 0.6 });
    }
    hsign('بحيرة الحي 🌊', 'مكان هادي للتمشية', '#082f49', '#38bdf8', 8.5, 2.0, 612, 3.4, 391.5);
    tree(552, 362, 1.25); tree(672, 362, 1.25); tree(566, 388, 1.05); tree(658, 388, 1.05);
    palm(580, 356, 1.1); palm(644, 356, 1.1); palm(612, 352.5, 1.0);

    // ===== Player house (walk-in interior, door on north side) =====
    const hx = H_.x, hz = H_.z, HW = 26, HD = 18, HH = 7;
    const floorH = new THREE.Mesh(new THREE.BoxGeometry(HW, 0.18, HD), HM('#d8c3a5', 0.6));
    floorH.position.set(hx, 0.09, hz);
    floorH.receiveShadow = true;
    scene.add(floorH);
    const wallC = '#f3e9d7';
    hbox(HW, HH, 0.6, wallC, hx, HH / 2, hz + HD / 2 - 0.3, { collide: true }); // south
    hbox(0.6, HH, HD, wallC, hx - HW / 2 + 0.3, HH / 2, hz, { collide: true }); // west
    hbox(0.6, HH, HD, wallC, hx + HW / 2 - 0.3, HH / 2, hz, { collide: true }); // east
    const segW = (HW - 4.6) / 2;
    hbox(segW, HH, 0.6, wallC, hx - (2.3 + segW / 2), HH / 2, hz - HD / 2 + 0.3, { collide: true }); // north L
    hbox(segW, HH, 0.6, wallC, hx + (2.3 + segW / 2), HH / 2, hz - HD / 2 + 0.3, { collide: true }); // north R
    hbox(4.8, HH - 3.8, 0.6, wallC, hx, 3.8 + (HH - 3.8) / 2, hz - HD / 2 + 0.3); // lintel
    hbox(HW + 1.2, 0.55, HD + 1.2, '#b45309', hx, HH + 0.28, hz); // roof
    hbox(HW + 1.6, 0.4, HD + 1.6, '#92400e', hx, HH + 0.72, hz);
    // Lit windows (night glow) + door + sign
    const winMatH = registerNightMat(new THREE.MeshStandardMaterial({
      color: '#20344d', emissive: '#ffca7a', emissiveIntensity: 0.5, roughness: 0.2, metalness: 0.3,
    }), 0.35, 1.9);
    for (const wx of [hx - 8.5, hx + 8.5]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.0, 0.18), winMatH);
      win.position.set(wx, 3.4, hz - HD / 2 - 0.05);
      scene.add(win);
      const win2 = win.clone();
      win2.position.z = hz + HD / 2 + 0.05;
      scene.add(win2);
    }
    hbox(4.2, 3.7, 0.16, '#7c4a2d', hx - 2.15, 1.95, hz - HD / 2 + 0.1); // door leaf (open look)
    hsign('بيت حي البحيرة 🏡', 'كراج ملتصق · عند البحيرة', '#3b2410', '#facc15', 10.5, 2.4, hx, HH - 0.9, hz - HD / 2 - 0.45);
    // Car can never enter the house itself (garage next door is for cars)
    collidersBox.push({ minX: hx - HW / 2, maxX: hx + HW / 2, minZ: hz - HD / 2, maxZ: hz + HD / 2, maxY: HH, isBuilding: true, vehicleOnly: true });
    // Interior: bed, sofa+TV, kitchen, dining, wardrobe, rug, lamps
    hbox(3.4, 0.55, 5.2, '#7c4a2d', H_.bedX, 0.45, H_.bedZ, { collide: true }); // bed frame
    hbox(3.1, 0.42, 4.9, '#f8fafc', H_.bedX, 0.92, H_.bedZ); // mattress
    hbox(3.15, 0.3, 3.1, '#2563eb', H_.bedX, 1.12, H_.bedZ + 0.75); // blanket
    hbox(1.9, 0.32, 0.95, '#ffffff', H_.bedX, 1.22, H_.bedZ - 1.85); // pillow
    hbox(3.4, 1.7, 0.28, '#5b3a29', H_.bedX, 1.15, H_.bedZ - 2.62); // headboard
    hsign('سريرك 🛏️', 'نام واصحى الصباح', '#172554', '#93c5fd', 4.6, 1.1, H_.bedX, 3.6, hz + HD / 2 - 0.75, Math.PI);
    hbox(1.15, 0.95, 1.0, '#8a5a33', H_.bedX + 2.6, 0.62, H_.bedZ - 2.0, { collide: true }); // nightstand
    const bedLamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), lampBulbMat);
    bedLamp.position.set(H_.bedX + 2.6, 1.55, H_.bedZ - 2.0);
    scene.add(bedLamp);
    hbox(2.6, 5.2, 1.1, '#6b4632', hx - HW / 2 + 1.6, 2.75, hz - 4.5, { collide: true }); // wardrobe
    hbox(7.5, 0.1, 5.5, '#7a1f24', hx + 3.5, 0.24, hz + 1.5, { rough: 0.95 }); // rug
    // Sofa with readable detail: base, 3 seat cushions, 3 back cushions,
    // armrests, contrast pillows and wooden legs
    hbox(5.6, 0.75, 1.8, '#0f3d24', hx + 3.5, 0.55, hz + 4.6, { collide: true, rough: 0.95 }); // sofa base
    for (let i = -1; i <= 1; i++) {
      hbox(1.68, 0.34, 1.55, i === 0 ? '#1d7a45' : '#196b3c', hx + 3.5 + i * 1.78, 1.08, hz + 4.5, { rough: 0.95 }); // seat cushion
      hbox(1.68, 0.95, 0.34, '#14532d', hx + 3.5 + i * 1.78, 1.62, hz + 5.28, { rough: 0.95 }); // back cushion
    }
    hbox(0.55, 1.05, 1.85, '#0f3d24', hx + 0.85, 0.95, hz + 4.6, { rough: 0.95 }); // armrest L
    hbox(0.55, 1.05, 1.85, '#0f3d24', hx + 6.15, 0.95, hz + 4.6, { rough: 0.95 }); // armrest R
    hbox(0.72, 0.72, 0.24, '#d4a64a', hx + 1.75, 1.5, hz + 5.05, { rough: 0.9 }); // gold pillow
    hbox(0.72, 0.72, 0.24, '#f5ead2', hx + 5.25, 1.5, hz + 5.05, { rough: 0.9 }); // cream pillow
    for (const lx of [hx + 1.0, hx + 6.0]) for (const lz of [hz + 3.85, hz + 5.35])
      hbox(0.18, 0.34, 0.18, '#4a2c17', lx, 0.17, lz); // legs
    hbox(4.6, 2.5, 0.16, '#0ea5e9', hx + 3.5, 2.7, hz - 1.6, { emissive: '#38bdf8', ei: 0.85 }); // TV
    hbox(5.0, 0.75, 1.0, '#4a2518', hx + 3.5, 0.55, hz - 1.5, { collide: true }); // TV stand
    hbox(6.4, 1.15, 1.5, '#e5e7eb', hx + 8.6, 0.72, hz + HD / 2 - 1.35, { collide: true }); // kitchen counter
    hbox(1.7, 3.4, 1.5, '#cbd5e1', hx + 11.2, 1.85, hz + 3.4, { metal: 0.5, rough: 0.3, collide: true }); // fridge
    const dining = hcyl(1.35, 0.12, '#8a5a33', hx - 6.5, 1.02, hz - 4.2, 18);
    dining.castShadow = false;
    hcyl(0.14, 0.95, '#5b3a29', hx - 6.5, 0.55, hz - 4.2, 10);
    collidersCircle.push({ x: hx - 6.5, z: hz - 4.2, r: 1.35, maxY: 1.4 });
    const ceilH = new THREE.Mesh(new THREE.BoxGeometry(9, 0.14, 6),
      registerNightMat(new THREE.MeshStandardMaterial({ color: '#fff5df', emissive: '#ffcf86', emissiveIntensity: 0.8 }), 0.55, 1.35));
    ceilH.position.set(hx, HH - 0.45, hz);
    scene.add(ceilH);
    // Front garden hedges + path + trees
    hbox(1.1, 0.14, 13, '#d8c3a5', hx, 0.12, hz - HD / 2 - 6.5);
    for (const gx of [hx - 8.5, hx + 8.5]) {
      hbox(8.5, 1.0, 1.1, '#1f7a3d', gx, 0.62, hz - HD / 2 - 3.2, { collide: true, rough: 0.95 });
    }
    tree(hx - 16, hz - 8, 1.15);
    palm(hx + 15, hz + 13.5, 1.05);

    // ===== Attached garage (كراج تحت/ملتصق) — drive in from the north =====
    const gx = H_.garageX, gz = H_.garageZ, GW = 26, GD = 20, GH = 6.2;
    const gfloor = new THREE.Mesh(new THREE.BoxGeometry(GW, 0.16, GD), asphaltPlainMat);
    gfloor.position.set(gx, 0.08, gz);
    gfloor.receiveShadow = true;
    scene.add(gfloor);
    hbox(GW, GH, 0.6, '#e8ddc9', gx, GH / 2, gz + GD / 2 - 0.3, { collide: true }); // back
    hbox(0.6, GH, GD, '#e8ddc9', gx + GW / 2 - 0.3, GH / 2, gz, { collide: true }); // east
    hbox(0.6, GH, GD, '#e8ddc9', gx - GW / 2 + 0.3, GH / 2, gz, { collide: true }); // west (shared side)
    // Enclosed front: wall segments + lintel + roller door that opens
    const doorW = 13;
    const segGW = (GW - doorW) / 2;
    hbox(segGW, GH, 0.6, '#e8ddc9', gx - doorW / 2 - segGW / 2, GH / 2, gz - GD / 2 + 0.3, { collide: true });
    hbox(segGW, GH, 0.6, '#e8ddc9', gx + doorW / 2 + segGW / 2, GH / 2, gz - GD / 2 + 0.3, { collide: true });
    hbox(doorW, GH - 4.6, 0.6, '#e8ddc9', gx, 4.6 + (GH - 4.6) / 2, gz - GD / 2 + 0.3, { collide: true });
    garageDoorGroup = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(doorW, 0.88, 0.28),
        HM(i % 2 ? '#b6c2d1' : '#cbd5e1', 0.35, 0.65)
      );
      slat.position.set(gx, 0.46 + i * 0.92, gz - GD / 2 + 0.3);
      slat.castShadow = !isSoftwareGl;
      garageDoorGroup.add(slat);
    }
    const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.34, 0.32), HM('#b45309', 0.5, 0.3));
    doorStripe.position.set(gx, 0.5, gz - GD / 2 + 0.3);
    garageDoorGroup.add(doorStripe);
    scene.add(garageDoorGroup);
    garageDoorCollider = {
      minX: gx - doorW / 2, maxX: gx + doorW / 2,
      minZ: gz - GD / 2, maxZ: gz - GD / 2 + 0.6,
      maxY: 4.6, isBuilding: true,
    };
    collidersBox.push(garageDoorCollider);
    hbox(GW + 1.2, 0.55, GD + 1.2, '#92400e', gx, GH + 0.28, gz); // roof
    hsign('كراج سياراتك 🚗', 'وقف سياراتك هنا', '#111827', '#facc15', 9.5, 2.2, gx, GH - 0.4, gz - GD / 2 - 0.45);
    // Parking bay lines (2 bays) + tool cabinet + shelves + tires
    for (const bx of [gx - 6.2, gx, gx + 6.2]) hbox(0.32, 0.05, 13, '#facc15', bx, 0.19, gz + 1.5, { emissive: '#facc15', ei: 0.3 });
    hbox(12.7, 0.05, 0.32, '#facc15', gx, 0.19, gz + 8, { emissive: '#facc15', ei: 0.3 });
    hbox(2.0, 2.4, 1.0, '#b91c1c', gx + GW / 2 - 1.7, 1.35, gz + 6.5, { metal: 0.4, rough: 0.4, collide: true });
    hbox(7.5, 2.3, 0.95, '#e5e7eb', gx - 4.5, 1.3, gz + GD / 2 - 1.25, { collide: true });
    for (let i = 0; i < 8; i++) {
      hbox(0.72, 0.5, 0.6, ['#f59e0b', '#3b82f6', '#ef4444', '#22c55e'][i % 4], gx - 7.6 + i * 0.92, 1.95, gz + GD / 2 - 1.25);
    }
    for (let i = 0; i < 3; i++) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.25, 10, 20), HM('#18181b', 0.9));
      tire.rotation.x = Math.PI / 2;
      tire.position.set(gx - GW / 2 + 1.8, 0.45 + i * 0.52, gz + 6.8);
      scene.add(tire);
    }
    collidersCircle.push({ x: gx - GW / 2 + 1.8, z: gz + 6.8, r: 0.85, maxY: 2 });

    // ===== Neighbor villas (بيوت الجيران) =====
    const villa = (vx: number, vz: number, wall: string, roofC: string, label: string) => {
      hbox(22, 7.5, 16, wall, vx, 3.75, vz, { collide: true });
      hbox(23.4, 0.6, 17.4, roofC, vx, 7.8, vz);
      hbox(15, 3.2, 11, wall, vx, 9.6, vz);
      hbox(16.2, 0.5, 12.2, roofC, vx, 11.4, vz);
      for (const wx of [vx - 6.5, vx + 6.5]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 0.18), winMatH);
        win.position.set(wx, 3.6, vz - 8.05);
        scene.add(win);
      }
      hbox(3.4, 4.4, 0.2, '#5b3a29', vx, 2.2, vz - 8.05);
      hsign(label, '', '#2a1a08', '#facc15', 7.5, 1.7, vx, 6.4, vz - 8.35);
      for (const gx2 of [vx - 7.5, vx + 7.5]) hbox(6.5, 0.95, 1.0, '#1f7a3d', gx2, 0.6, vz - 11.5, { collide: true, rough: 0.95 });
      tree(vx - 14.5, vz - 6, 1.05);
      palm(vx + 14.5, vz - 5, 1.0);
    };
    villa(558, 448, '#efe3cc', '#a16207', 'بيت أبو فهد');
    villa(668, 448, '#e3ecf5', '#7c4a2d', 'بيت أم سارة');
    villa(612, 492, '#f5e6da', '#92400e', 'بيت خالد ونورة');
    tree(545, 420, 1.1); tree(682, 420, 1.1); palm(545, 478, 1.05); palm(682, 478, 1.05);
  }

  // 8. Instanced Date Palm Trees lining highways, parks & boulevards!
  populatePalms(scene, collidersCircle, isSoftwareGl);

  // 9. Streetlights along King Fahd Highway & main avenues (glow warmly at night!)
  populateStreetlights(scene, lampBulbMat);

  // 10. HERO PROMENADE DETAILS: Waving Saudi Flag, Gold-Ring Curb Bollards, Elevated Monorail Viaduct, and Riyadh Boulevard Sign Pavilion
  {
    // Tall waving Saudi Arabian flag on brushed steel mast right in center-distance of hero promenade!
    const flagGroup = new THREE.Group();
    flagGroup.position.set(21.5, 0, 21.5);
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 16.5, 10),
      new THREE.MeshStandardMaterial({ color: '#c8d1de', metalness: 0.9, roughness: 0.2 })
    );
    mast.position.y = 8.25;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), goldAccentMat);
    finial.position.y = 16.6;
    const flagBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.5, 12), new THREE.MeshStandardMaterial({ color: '#1b2434', roughness: 0.5 }));
    flagBase.position.y = 0.25;

    const flagGeo = new THREE.PlaneGeometry(6.8, 4.4, 16, 8);
    flagGeo.translate(3.4, 0, 0);
    const basePos = new Float32Array(flagGeo.attributes.position.array);
    const flagMat = new THREE.MeshStandardMaterial({
      map: textures.saudiFlag,
      side: THREE.DoubleSide,
      roughness: 0.65,
      emissive: '#004d25',
      emissiveIntensity: 0.28,
    });
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.set(0.16, 13.8, 0);
    flagMesh.rotation.y = 0.12;
    flagGroup.add(mast, finial, flagBase, flagMesh);
    scene.add(flagGroup);
    collidersCircle.push({ x: 21.5, z: 21.5, r: 0.75, maxY: 16 });

    animatedObjects.push((elapsed) => {
      const posAttr = flagGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = basePos[i * 3];
        const by = basePos[i * 3 + 1];
        const weight = bx / 6.8;
        const wave = Math.sin(bx * 1.15 - elapsed * 4.2) * 0.42 * weight + Math.cos(by * 0.8 + elapsed * 2.5) * 0.1 * weight;
        posAttr.setZ(i, wave);
      }
      posAttr.needsUpdate = true;
    });

    // Dark metallic sidewalk bollards with glowing gold rings along east curb!
    const bollardGeo = new THREE.CylinderGeometry(0.18, 0.2, 1.05, 12);
    const bollardMat = new THREE.MeshStandardMaterial({ color: '#131720', metalness: 0.75, roughness: 0.3 });
    const ringGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.11, 12);
    const ringMat = registerNightMat(
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.65 }),
      0.3,
      2.2
    );
    for (let bz = -18; bz <= 56; bz += 9.5) {
      if (Math.abs(bz) < 19) continue; // never in Tahlia street lanes
      const b = new THREE.Mesh(bollardGeo, bollardMat);
      b.position.set(22.4, 0.52, bz);
      const r = new THREE.Mesh(ringGeo, ringMat);
      r.position.set(22.4, 0.82, bz);
      scene.add(b, r);
      collidersCircle.push({ x: 22.4, z: bz, r: 0.28, maxY: 1.2 });
    }

    // Elevated sleek monorail / transit viaduct on west flank of King Fahd Highway!
    const viaductMat = new THREE.MeshStandardMaterial({ color: '#c4cdd9', metalness: 0.35, roughness: 0.45 });
    const viaductDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.8, 320), viaductMat);
    viaductDeck.position.set(-28, 12.2, -30);
    const stripMat = registerNightMat(
      new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#6ec2ff', emissiveIntensity: 0.4 }),
      0.15,
      2.4
    );
    const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.32, 320), stripMat);
    lightStrip.position.set(-28, 11.4, -30);
    scene.add(viaductDeck, lightStrip);
    for (let pz = -160; pz <= 100; pz += 38) {
      if (isOnRoadSurface(-28, pz, 2)) continue; // bridge pier must never stand in a road
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 12, 2.8), viaductMat);
      pier.position.set(-28, 6, pz);
      scene.add(pier);
    }

    // Riyadh Boulevard sleek palm emblem fascia pavilion right past CarePlus Pharmacy
    const blvPav = new THREE.Mesh(
      new THREE.BoxGeometry(16, 12.5, 22),
      new THREE.MeshStandardMaterial({ color: '#1b2638', roughness: 0.48, metalness: 0.35 })
    );
    blvPav.position.set(36, 6.25, -34);
    const blvSignMat = registerNightMat(
      new THREE.MeshStandardMaterial({
        map: textures.boulevardSign,
        emissive: '#ffffff',
        emissiveMap: textures.boulevardSign,
        emissiveIntensity: 0.6,
      }),
      0.35,
      1.65
    );
    const blvSign = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 14.5), blvSignMat);
    blvSign.position.set(27.8, 9.2, -34);
    scene.add(blvPav, blvSign);
    collidersBox.push({ minX: 28, maxX: 44, minZ: -45, maxZ: -23, maxY: 13, isBuilding: true });

    // Overhead steel Saudi highway gantries spanning King Fahd Road (KAFD / King Fahd Road)
    const gantrySteelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.78, roughness: 0.34 });
    const kafdBoardMat = registerNightMat(
      new THREE.MeshStandardMaterial({
        map: textures.highwayGantryKafd,
        emissive: '#ffffff',
        emissiveMap: textures.highwayGantryKafd,
        emissiveIntensity: 0.35,
        roughness: 0.32,
      }),
      0.22,
      1.15
    );
    const kingFahdBoardMat = registerNightMat(
      new THREE.MeshStandardMaterial({
        map: textures.highwayGantryKingFahd,
        emissive: '#ffffff',
        emissiveMap: textures.highwayGantryKingFahd,
        emissiveIntensity: 0.35,
        roughness: 0.32,
      }),
      0.22,
      1.15
    );
    for (const gz of [-36, 92]) {
      const gantry = new THREE.Group();
      gantry.position.set(0, 0, gz);
      // Left & right steel truss legs safely behind curbs
      for (const px of [-19.4, 19.4]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 12.2, 10), gantrySteelMat);
        leg.position.set(px, 6.1, 0);
        const footing = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 1.6), gantrySteelMat);
        footing.position.set(px, 0.4, 0);
        gantry.add(leg, footing);
        collidersCircle.push({ x: px, z: gz, r: 0.85, maxY: 12 });
      }
      // Horizontal overhead crossbar spanning all 6 lanes
      const beamTop = new THREE.Mesh(new THREE.BoxGeometry(39.6, 0.55, 0.65), gantrySteelMat);
      beamTop.position.set(0, 11.4, 0);
      const beamBot = new THREE.Mesh(new THREE.BoxGeometry(39.6, 0.45, 0.65), gantrySteelMat);
      beamBot.position.set(0, 10.2, 0);
      gantry.add(beamTop, beamBot);

      // Emerald Saudi highway sign panels facing both directions!
      const kafdPanel = new THREE.Mesh(new THREE.BoxGeometry(14.5, 4.4, 0.36), kafdBoardMat);
      kafdPanel.position.set(-8.2, 10.8, 0.55);
      const kfPanel = new THREE.Mesh(new THREE.BoxGeometry(14.5, 4.4, 0.36), kingFahdBoardMat);
      kfPanel.position.set(8.2, 10.8, 0.55);
      gantry.add(kafdPanel, kfPanel);
      scene.add(gantry);
    }
  }

  // Pre-build signal timing
  const signalStateNSGreen = (elapsed: number) => signalPhaseAt(elapsed).ns === 'green';

  return {
    collidersBox,
    collidersCircle,
    doors,
    signals,
    signalStateNSGreen,
    signalPhase: signalPhaseAt,
    updateGarageDoor: (playerX: number, playerZ: number, dt: number) => {
      const gx = HOME.garageX, gz = HOME.garageZ;
      const nearDoor = Math.hypot(playerX - gx, playerZ - (gz - 10)) < 19;
      const inside = Math.abs(playerX - gx) < 14 && playerZ > gz - 12 && playerZ < gz + 12;
      const target = nearDoor || inside ? 1 : 0;
      garageOpenAmount += THREE.MathUtils.clamp(target - garageOpenAmount, -dt * 0.55, dt * 0.55);
      if (garageDoorGroup) garageDoorGroup.position.y = garageOpenAmount * 4.55;
      if (garageDoorCollider) {
        const open = garageOpenAmount > 0.62;
        garageDoorCollider.minX = open ? 99990 : gx - 6.5;
        garageDoorCollider.maxX = open ? 99999 : gx + 6.5;
      }
    },
    roadMats: [roadMat, highwayMat, asphaltPlainMat],
    setNightFactor: (nightFactor: number, elapsed: number) => {
      for (const item of nightEmissiveMats) {
        item.mat.emissiveIntensity = THREE.MathUtils.lerp(item.day, item.night, nightFactor);
      }
      for (const fn of animatedObjects) fn(elapsed);

      // Update traffic signals (green / yellow / red cycle)
      const phase = signalPhaseAt(elapsed);
      for (const s of signals) {
        s.nsGreen.emissiveIntensity = phase.ns === 'green' ? 2.6 : 0.08;
        s.nsYellow.emissiveIntensity = phase.ns === 'yellow' ? 2.6 : 0.08;
        s.nsRed.emissiveIntensity = phase.ns === 'red' ? 2.6 : 0.08;
        s.ewGreen.emissiveIntensity = phase.ew === 'green' ? 2.6 : 0.08;
        s.ewYellow.emissiveIntensity = phase.ew === 'yellow' ? 2.6 : 0.08;
        s.ewRed.emissiveIntensity = phase.ew === 'red' ? 2.6 : 0.08;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

function buildLandmark(
  scene: THREE.Scene,
  lm: LandmarkDef,
  textures: TextureBundle,
  glassTowerMat: THREE.MeshStandardMaterial,
  najdiMat: THREE.MeshStandardMaterial,
  goldAccentMat: THREE.MeshStandardMaterial,
  archGlowMat: THREE.MeshStandardMaterial,
  collidersBox: ColliderBox[],
  collidersCircle: ColliderCircle[],
  nightMats: Array<{ mat: THREE.MeshStandardMaterial; day: number; night: number }>,
  animatedObjects: Array<(elapsed: number) => void>,
  isSoftwareGl: boolean
): void {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);

  const register = (mat: THREE.MeshStandardMaterial, day: number, night: number) => {
    nightMats.push({ mat, day, night });
    return mat;
  };


  if (lm.type === 'airport' || lm.type === 'train_station') {
    const M = (c: string, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const box = (w: number, h: number, d: number, c: string, x: number, y: number, z: number, collide = false) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(c));
      mesh.position.set(x, y, z); mesh.castShadow = !isSoftwareGl && h > 2; mesh.receiveShadow = true;
      g.add(mesh);
      if (collide) collidersBox.push({ minX: lm.x + x - w / 2, maxX: lm.x + x + w / 2, minZ: lm.z + z - d / 2, maxZ: lm.z + z + d / 2, maxY: y + h / 2, isBuilding: true });
      return mesh;
    };
    const sign = (title: string, sub: string, w: number, x: number, y: number, z: number) => {
      const tex = createSignTexture(title, sub, '#082f49', '#38bdf8');
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.24),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.6, side: THREE.DoubleSide }));
      mesh.position.set(x, y, z); g.add(mesh);
    };
    if (lm.type === 'airport') {
      // Runway with markings + sleek terminal + control tower + real entrance gatehouse & parking lot + widebody airliners!
      const runway = new THREE.Mesh(new THREE.PlaneGeometry(185, 28), M('#181c23', 0.9));
      runway.rotation.x = -Math.PI / 2; runway.position.y = 0.07; runway.receiveShadow = true; g.add(runway);
      for (let x = -84; x <= 84; x += 16) box(8, 0.06, 0.7, '#f8fafc', x, 0.11, 0);
      for (const zz of [-12.5, 12.5]) box(185, 0.06, 0.6, '#facc15', 0, 0.11, zz);
      box(94, 15, 26, '#e2e8f0', 0, 7.5, 34, true); // sleek glass terminal
      box(100, 2.2, 30, '#0e7490', 0, 15.8, 34);
      const glassFront = new THREE.Mesh(
        new THREE.BoxGeometry(62, 8.5, 0.4),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.1, metalness: 0.85, emissive: '#38bdf8', emissiveIntensity: 0.25 })
      );
      glassFront.position.set(0, 5.2, 20.8);
      g.add(glassFront);
      sign('مطار الرياض ✈️', 'صالة المغادرة · رحلات إلى جدة ودبي والكويت', 48, 0, 11.8, 20.5);
      box(6, 32, 6, '#cbd5e1', 58, 16, 30, true); // tower
      box(11.5, 5, 11.5, '#164e63', 58, 34, 30);
      sign('برج المراقبة', 'مطار الرياض', 16, 58, 25, 26.8);

      // Grand Airport Entrance Gatehouse + Shaded Parking Lot (south/city side, clear of terminal z:21..47)
      buildAirportEntranceComplex(g, collidersBox, lm.x, lm.z, 48, 'مطار الرياض', '#38bdf8', isSoftwareGl, 1);

      // Real sculpted widebody airliners (parked + smooth takeoff/landing loop!)
      const parked1 = buildAirliner('#0e7490'); parked1.position.set(-40, 2.35, 20); parked1.rotation.y = 0.08; g.add(parked1);
      const parked2 = buildAirliner('#b31d25'); parked2.position.set(34, 2.35, 20); parked2.rotation.y = -0.1; g.add(parked2);
      const flying = buildAirliner('#1447c8'); g.add(flying);
      const landing = buildAirliner('#047857'); g.add(landing);
      // Ordered airport traffic (v29.27): both movements head EAST on the
      // same runway, half a cycle apart, so planes never fly at each other.
      // Takeoff: hold -> accelerating roll -> rotate -> liftoff -> climb ->
      // gentle bank away. Landing: stable approach -> flare -> touchdown ->
      // decelerating rollout -> taxi off. Resets happen far/high, off-view.
      const smooth = (u: number) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
      animatedObjects.push((elapsed) => {
        const CYCLE = 44;
        const t1 = (elapsed % CYCLE) / CYCLE; // takeoff plane
        if (t1 < 0.10) { // lined up, holding at runway start
          flying.position.set(-84, 2.35, 0); flying.rotation.set(0, 0, 0);
        } else if (t1 < 0.34) { // accelerating roll (ease-in = gaining speed)
          const u = (t1 - 0.10) / 0.24;
          flying.position.set(-84 + u * u * 118, 2.35, 0);
          flying.rotation.set(0, 0, smooth((u - 0.82) / 0.18) * 0.10); // rotate at the end
        } else if (t1 < 0.62) { // liftoff + smooth climb + gentle bank away
          const u = (t1 - 0.34) / 0.28;
          flying.position.set(34 + u * 190, 2.35 + smooth(u) * 78, -smooth(u) * 46);
          flying.rotation.set(-smooth(u) * 0.16, smooth(u) * 0.28, 0.10 + smooth(Math.min(1, u * 2)) * 0.10);
        } else { // far away / high: parked out of sight until next cycle
          flying.position.set(320, 120, -160); flying.rotation.set(0, 0.3, 0.12);
        }
        const t2 = ((elapsed + CYCLE / 2) % CYCLE) / CYCLE; // landing plane, same direction
        if (t2 < 0.30) { // stable approach from the west, descending
          const u = t2 / 0.30;
          landing.position.set(-300 + u * 218, 2.35 + (1 - smooth(u)) * 62, 0);
          landing.rotation.set(0, 0, 0.045 + (1 - u) * 0.03);
        } else if (t2 < 0.38) { // flare + touchdown
          const u = (t2 - 0.30) / 0.08;
          landing.position.set(-82 + u * 34, 2.35 + (1 - smooth(u)) * 2.2, 0);
          landing.rotation.set(0, 0, 0.075 - smooth(u) * 0.075);
        } else if (t2 < 0.58) { // decelerating rollout (ease-out)
          const u = (t2 - 0.38) / 0.20;
          landing.position.set(-48 + (1 - (1 - u) * (1 - u)) * 128, 2.35, 0);
          landing.rotation.set(0, 0, 0);
        } else if (t2 < 0.72) { // taxi off the runway toward the terminal
          const u = smooth((t2 - 0.58) / 0.14);
          landing.position.set(80 + u * 26, 2.35, u * 17);
          landing.rotation.set(0, -u * 0.9, 0);
        } else { // parked clear of the runway
          landing.position.set(106, 2.35, 17); landing.rotation.set(0, -0.9, 0);
        }
      });
    } else {
      // Metro station (v29.27): proper Riyadh Metro — elevated-style
      // platform, canopy, signage, and a driverless train that arrives,
      // decelerates, STOPS at the platform with doors opening, then
      // accelerates away. Smooth ease in/out, never constant-speed teleport.
      box(70, 13, 24, '#e7ddc9', 0, 6.5, -22, true);
      box(76, 2, 28, '#0d4f3c', 0, 14, -22);
      sign('محطة مترو الرياض 🚇', 'المترو · إلى المطار والدرعية والبوليفارد', 44, 0, 10, -9.6);
      box(150, 1.1, 7, '#9aa1a9', 0, 0.55, 2); // platform
      box(150, 0.25, 0.8, '#facc15', 0, 1.15, 5.2); // yellow safety line
      for (let x = -66; x <= 66; x += 12) box(0.7, 7.5, 0.7, '#475569', x, 4.6, -0.5); // canopy pillars
      box(150, 0.7, 9, '#0d4f3c', 0, 8.6, 2); // platform canopy
      for (const zz of [9, 11.4]) box(300, 0.18, 0.35, '#6b7280', 0, 0.2, zz);
      for (let x = -144; x <= 144; x += 6) box(1.2, 0.12, 3.6, '#5b4632', x, 0.1, 10.2);
      const train = new THREE.Group();
      const doors: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const cx = i * 21 - 31.5;
        const car = new THREE.Mesh(new THREE.BoxGeometry(20, 4.2, 3.4), M(i === 0 ? '#0d4f3c' : '#e8edf2', 0.35, 0.4));
        car.position.set(cx, 2.9, 0); train.add(car);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(19, 0.5, 3.0), M('#94a3b8', 0.4, 0.5));
        roof.position.set(cx, 5.2, 0); train.add(roof);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(20.1, 0.55, 3.45), M('#0d4f3c', 0.35, 0.4));
        stripe.position.set(cx, 1.55, 0); train.add(stripe);
        const win = new THREE.Mesh(new THREE.BoxGeometry(18, 1.2, 3.5), M('#164e63', 0.2, 0.4));
        win.position.set(cx, 3.7, 0); train.add(win);
        // sliding doors on the platform side (z = -1.75), open while stopped
        for (const dx of [-5.5, 5.5]) {
          const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.4, 0.18), M('#facc15', 0.35, 0.4));
          door.position.set(cx + dx, 2.6, -1.78); door.userData.baseX = cx + dx;
          train.add(door); doors.push(door);
        }
        for (const bx of [-7, 7]) { // bogies / wheels
          const bogie = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 2.6), M('#1f2937', 0.8));
          bogie.position.set(cx + bx, 0.55, 0); train.add(bogie);
        }
      }
      const nose = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 3.2), M('#0d4f3c', 0.3, 0.45));
      nose.position.set(43.5, 2.8, 0); train.add(nose);
      const headlamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
      headlamp.position.set(45.2, 2.2, 0); train.add(headlamp);
      train.position.set(0, 0, 10.2); g.add(train);
      const easeIO = (u: number) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
      animatedObjects.push((elapsed) => {
        // 48s service cycle: arrive (ease-out) -> dwell at platform, doors
        // open -> depart (ease-in) -> away -> next train from the other end
        const t = (elapsed % 48) / 48;
        let x: number, doorOpen = 0;
        if (t < 0.30) { x = -230 + easeIO(t / 0.30) * 230; }              // arriving, braking
        else if (t < 0.52) { x = 0; doorOpen = easeIO(Math.min(1, (t - 0.30) / 0.05)) * (1 - easeIO(Math.max(0, (t - 0.47) / 0.05))); } // stopped, doors
        else if (t < 0.82) { const u = (t - 0.52) / 0.30; x = u * u * 230; } // departing, accelerating
        else { x = 999; }                                                  // away (reset off-view)
        train.position.x = x;
        for (const d of doors) d.position.x = d.userData.baseX + doorOpen * 1.15;
      });
    }
    scene.add(g);
    return;
  }

  if (lm.type === 'kingdom_centre') {
    // ICONIC PARABOLIC ARCH SKYSCRAPER (Kingdom Centre Tower!)
    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(74, 1.2, 54),
      new THREE.MeshStandardMaterial({ color: '#d9cfc0', roughness: 0.72 })
    );
    plaza.position.y = 0.6;
    plaza.receiveShadow = true;
    g.add(plaza);

    // Podium luxury mall base
    const podium = new THREE.Mesh(
      new THREE.BoxGeometry(58, 18, 34),
      new THREE.MeshStandardMaterial({ color: '#dfd6c8', roughness: 0.52, metalness: 0.1 })
    );
    podium.position.y = 9.6;
    podium.castShadow = !isSoftwareGl;
    podium.receiveShadow = true;
    g.add(podium);

    // Extruded parabolic tower silhouette with famous inverted catenary arch opening at the top!
    const shape = new THREE.Shape();
    shape.moveTo(-21, 0);
    shape.lineTo(21, 0);
    shape.quadraticCurveTo(22.5, 90, 17, 176);
    shape.lineTo(-17, 176);
    shape.quadraticCurveTo(-22.5, 90, -21, 0);

    // Arch-shaped cutout hole near summit
    const hole = new THREE.Path();
    hole.moveTo(-10.5, 168);
    hole.lineTo(10.5, 168);
    hole.quadraticCurveTo(10.8, 130, 0, 128);
    hole.quadraticCurveTo(-10.8, 130, -10.5, 168);
    shape.holes.push(hole);

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 18,
      bevelEnabled: true,
      bevelThickness: 1.5,
      bevelSize: 1.2,
      bevelSegments: 2,
    });
    extrudeGeo.translate(0, 0, -9);

    const kcMat = register(
      new THREE.MeshStandardMaterial({
        color: '#88a9c4',
        map: textures.skyscraperDay,
        emissive: '#a4d3ff',
        emissiveMap: textures.skyscraperEmissive,
        emissiveIntensity: 0.2,
        metalness: 0.85,
        roughness: 0.18,
      }),
      0.14,
      1.35
    );
    const tower = new THREE.Mesh(extrudeGeo, kcMat);
    tower.position.y = 18;
    tower.castShadow = !isSoftwareGl;
    g.add(tower);

    // Famous illuminated Skybridge spanning across the summit!
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(26, 4.4, 7.5),
      archGlowMat
    );
    bridge.position.set(0, 189, 0);
    g.add(bridge);

    // Illuminated arch rib neon outline inside opening
    const archRibbon = new THREE.Mesh(new THREE.TorusGeometry(10.2, 0.7, 8, 24, Math.PI), archGlowMat);
    archRibbon.rotation.z = Math.PI;
    archRibbon.position.set(0, 158, 9.6);
    const archRibbonBack = archRibbon.clone();
    archRibbonBack.position.z = -9.6;
    g.add(archRibbon, archRibbonBack);

    collidersBox.push({ minX: lm.x - 29, maxX: lm.x + 29, minZ: lm.z - 17, maxZ: lm.z + 17, maxY: 196, isBuilding: true });
  } else if (lm.type === 'al_faisaliah') {
    // ICONIC PYRAMIDAL TOWER + GOLDEN GEODESIC GLOBE
    const podium = new THREE.Mesh(new THREE.BoxGeometry(46, 12, 46), najdiMat);
    podium.position.y = 6;
    g.add(podium);

    const pyrMat = register(
      new THREE.MeshStandardMaterial({
        color: '#a3b3c6',
        map: textures.skyscraperDay,
        emissive: '#ffd58a',
        emissiveMap: textures.skyscraperEmissive,
        emissiveIntensity: 0.18,
        metalness: 0.78,
        roughness: 0.22,
      }),
      0.1,
      1.15
    );
    const pyramid = new THREE.Mesh(new THREE.ConeGeometry(21, 148, 4), pyrMat);
    pyramid.position.y = 86;
    pyramid.rotation.y = Math.PI / 4;
    pyramid.castShadow = !isSoftwareGl;
    g.add(pyramid);

    // Golden geodesic globe nestled near summit
    const globeMat = register(
      new THREE.MeshStandardMaterial({
        color: '#d4a64a',
        emissive: '#f5b041',
        emissiveIntensity: 0.25,
        metalness: 0.92,
        roughness: 0.15,
      }),
      0.2,
      1.8
    );
    const globe = new THREE.Mesh(new THREE.SphereGeometry(7.6, 20, 14), globeMat);
    globe.position.y = 124;
    g.add(globe);

    // Summit spire
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 1.0, 28, 8), goldAccentMat);
    spire.position.y = 168;
    g.add(spire);

    collidersBox.push({ minX: lm.x - 23, maxX: lm.x + 23, minZ: lm.z - 23, maxZ: lm.z + 23, maxY: 175, isBuilding: true });
  } else if (lm.type === 'kafd') {
    // KAFD: proper detailed glass skyscrapers (curtain-wall windows, fins,
    // stepped crowns, podiums) — NOT plain pillars.
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(112, 0.8, 112), new THREE.MeshStandardMaterial({ color: '#7e8a96', roughness: 0.7 }));
    plaza.position.y = 0.4;
    plaza.receiveShadow = true;
    g.add(plaza);
    // plaza paving strips + reflecting pool so the ground reads designed
    const stripMat = new THREE.MeshStandardMaterial({ color: '#c8a24a', roughness: 0.4, metalness: 0.6 });
    for (let i = -2; i <= 2; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(112, 0.12, 1.1), stripMat);
      strip.position.set(0, 0.86, i * 22);
      g.add(strip);
    }

    const towers = [
      { ox: 0, oz: -6, w: 30, d: 30, h: 168, tint: '#9fc6e8', rot: 0.12 },
      { ox: -34, oz: -28, w: 24, d: 24, h: 126, tint: '#b9d4ea', rot: -0.08 },
      { ox: 34, oz: -30, w: 22, d: 26, h: 112, tint: '#8fb8dc', rot: 0.2 },
      { ox: -32, oz: 28, w: 21, d: 21, h: 92, tint: '#c7d9ea', rot: 0.05 },
      { ox: 32, oz: 26, w: 24, d: 22, h: 104, tint: '#7fb0da', rot: -0.15 },
      { ox: 0, oz: 38, w: 18, d: 18, h: 72, tint: '#aecfe9', rot: 0.3 },
    ];
    const finMat = new THREE.MeshStandardMaterial({ color: '#d9e6f2', metalness: 0.85, roughness: 0.25 });
    const podiumMat = new THREE.MeshStandardMaterial({ color: '#4b5866', roughness: 0.55, metalness: 0.3 });
    for (const t of towers) {
      const tg = new THREE.Group();
      tg.position.set(t.ox, 0, t.oz);
      tg.rotation.y = t.rot;
      // podium base with entrance canopy
      const podium = new THREE.Mesh(new THREE.BoxGeometry(t.w + 7, 5, t.d + 7), podiumMat);
      podium.position.y = 2.5;
      tg.add(podium);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(t.w * 0.6, 0.7, 5), goldAccentMat);
      canopy.position.set(0, 6.4, t.d / 2 + 4.6);
      tg.add(canopy);
      // glass shaft: cloned curtain-wall texture scaled to the tower so
      // windows/floors read at real size on every face
      const dayTex = textures.skyscraperDay.clone();
      dayTex.repeat.set(Math.max(2, Math.round(t.w / 11)), Math.max(4, Math.round(t.h / 26)));
      dayTex.needsUpdate = true;
      const emTex = textures.skyscraperEmissive.clone();
      emTex.repeat.copy(dayTex.repeat);
      emTex.needsUpdate = true;
      const mat = register(
        new THREE.MeshStandardMaterial({
          color: t.tint,
          map: dayTex,
          emissive: '#bfe2ff',
          emissiveMap: emTex,
          emissiveIntensity: 0.22,
          metalness: 0.55,
          roughness: 0.22,
        }),
        0.14,
        1.5
      );
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), mat);
      shaft.position.y = 5 + t.h / 2;
      shaft.castShadow = !isSoftwareGl;
      tg.add(shaft);
      // vertical aluminium fins on all faces (facade depth, not a smooth pillar)
      const finGeo = new THREE.BoxGeometry(0.55, t.h, 0.55);
      const finsPerSide = Math.max(3, Math.round(t.w / 6));
      for (let i = 0; i <= finsPerSide; i++) {
        const fx = -t.w / 2 + (i / finsPerSide) * t.w;
        for (const fz of [-t.d / 2 - 0.18, t.d / 2 + 0.18]) {
          const fin = new THREE.Mesh(finGeo, finMat);
          fin.position.set(fx, 5 + t.h / 2, fz);
          tg.add(fin);
        }
      }
      const finsPerSideD = Math.max(3, Math.round(t.d / 6));
      for (let i = 1; i < finsPerSideD; i++) {
        const fz = -t.d / 2 + (i / finsPerSideD) * t.d;
        for (const fx of [-t.w / 2 - 0.18, t.w / 2 + 0.18]) {
          const fin = new THREE.Mesh(finGeo, finMat);
          fin.position.set(fx, 5 + t.h / 2, fz);
          tg.add(fin);
        }
      }
      // stepped crown: two shrinking glass tiers + gold rim + spire light
      const tier1 = new THREE.Mesh(new THREE.BoxGeometry(t.w * 0.78, 9, t.d * 0.78), mat);
      tier1.position.y = 5 + t.h + 4.5;
      const tier2 = new THREE.Mesh(new THREE.BoxGeometry(t.w * 0.52, 8, t.d * 0.52), mat);
      tier2.position.y = 5 + t.h + 13;
      const rim = new THREE.Mesh(new THREE.BoxGeometry(t.w * 0.56, 1.1, t.d * 0.56), goldAccentMat);
      rim.position.y = 5 + t.h + 17.4;
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 10, 8),
        register(new THREE.MeshStandardMaterial({ color: '#ffe9b0', emissive: '#ffb52e', emissiveIntensity: 0.7 }), 0.5, 2.6)
      );
      beacon.position.y = 5 + t.h + 19.6;
      tg.add(tier1, tier2, rim, beacon);
      g.add(tg);
      collidersBox.push({
        minX: lm.x + t.ox - t.w / 2 - 2, maxX: lm.x + t.ox + t.w / 2 + 2,
        minZ: lm.z + t.oz - t.d / 2 - 2, maxZ: lm.z + t.oz + t.d / 2 + 2,
        maxY: t.h + 24, isBuilding: true,
      });
    }
    // Glass sky-bridge between the two tallest towers
    const walk = new THREE.Mesh(new THREE.BoxGeometry(38, 3.4, 5), archGlowMat);
    walk.position.set(-17, 46, -17);
    walk.rotation.y = 0.58;
    g.add(walk);
  } else if (lm.type === 'boulevard') {
    // BOULEVARD CITY: vibrant crowded entertainment plaza, dancing fountains, cafe umbrellas, neon arches, LED screens & string lights!
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(118, 0.5, 108), new THREE.MeshStandardMaterial({ color: '#1b2435', roughness: 0.52 }));
    plaza.position.y = 0.25;
    plaza.receiveShadow = true;
    g.add(plaza);

    // Fountain reflecting pool with multi-jet choreography
    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(18, 18.6, 0.45, 32),
      new THREE.MeshStandardMaterial({ color: '#0d7fb5', roughness: 0.08, metalness: 0.5 })
    );
    pool.position.set(0, 0.52, 0);
    g.add(pool);
    const poolRim = new THREE.Mesh(
      new THREE.TorusGeometry(18.2, 0.45, 8, 36),
      goldAccentMat
    );
    poolRim.rotation.x = Math.PI / 2;
    poolRim.position.y = 0.72;
    g.add(poolRim);

    const jet = new THREE.Mesh(new THREE.ConeGeometry(2.6, 13, 12), archGlowMat);
    jet.position.set(0, 6.8, 0);
    g.add(jet);
    const subJets: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const sj = new THREE.Mesh(new THREE.ConeGeometry(1.0, 6.5, 8), archGlowMat);
      sj.position.set(Math.cos(ang) * 9.5, 3.6, Math.sin(ang) * 9.5);
      g.add(sj);
      subJets.push(sj);
    }
    animatedObjects.push((elapsed) => {
      jet.scale.y = 0.7 + Math.abs(Math.sin(elapsed * 2.4)) * 0.85;
      subJets.forEach((sj, i) => {
        sj.scale.y = 0.55 + Math.abs(Math.sin(elapsed * 3.1 + i * 1.1)) * 0.85;
      });
    });

    // Illuminated glowing gateway arches + iconic BOULEVARD CITY marquee!
    const neonGold = register(
      new THREE.MeshStandardMaterial({ color: '#f5b041', emissive: '#ff9e2c', emissiveIntensity: 0.9 }),
      0.5,
      2.6
    );
    const neonCyan = register(
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.9 }),
      0.5,
      2.5
    );
    const neonRose = register(
      new THREE.MeshStandardMaterial({ color: '#fb7185', emissive: '#f43f5e', emissiveIntensity: 0.85 }),
      0.5,
      2.4
    );
    for (const [ax, az, mat] of [[-26, 26, neonGold], [26, 26, neonCyan], [-26, -26, neonRose], [26, -26, neonGold]] as const) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(11, 0.85, 8, 24, Math.PI), mat);
      arch.position.set(ax, 1, az);
      g.add(arch);
    }
    // Main grand Boulevard City entrance sign facing East toward the road drop-off lane!
    const blvEntranceTex = createSignTexture('بوليفارد سيتي', 'مطاعم · عروض · نوافير · الرياض', '#141c33', '#facc15');
    const blvEntranceMat = new THREE.MeshStandardMaterial({
      map: blvEntranceTex,
      emissive: '#ffffff',
      emissiveMap: blvEntranceTex,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    nightMats.push({ mat: blvEntranceMat, day: 0.5, night: 1.85 });
    const entryBanner = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 26), blvEntranceMat);
    entryBanner.position.set(52, 13.5, 0);
    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 13.5, 10), goldAccentMat);
    post1.position.set(52, 6.75, -12);
    const post2 = post1.clone();
    post2.position.z = 12;
    g.add(entryBanner, post1, post2);

    // Outdoor café umbrellas, warm tables & glowing pergola light strips around the fountain
    const umbColors = ['#f59e0b', '#0ea5e9', '#ef4444', '#10b981'];
    const tableMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.45 });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.7, roughness: 0.35 });
    const cafeCoords = [
      [-32, -8], [-32, 8], [32, -8], [32, 8], [-12, 34], [12, 34], [-12, -34], [12, -34],
    ];
    cafeCoords.forEach(([cx, cz], i) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.0, 8), poleMat);
      pole.position.set(cx, 1.5, cz);
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(2.6, 1.1, 8),
        new THREE.MeshStandardMaterial({ color: umbColors[i % umbColors.length], roughness: 0.65 })
      );
      canopy.position.set(cx, 3.2, cz);
      const tbl = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.85, 12), tableMat);
      tbl.position.set(cx, 0.42, cz);
      g.add(pole, canopy, tbl);
    });

    // Overhead warm festoon string lights crisscrossing the plaza
    const bulbMat = register(
      new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#ffcf6e', emissiveIntensity: 1.5 }),
      0.4,
      2.6
    );
    const bulbGeo = new THREE.SphereGeometry(0.32, 6, 6);
    for (let sx = -36; sx <= 36; sx += 9) {
      for (const sz of [-20, 20]) {
        const b = new THREE.Mesh(bulbGeo, bulbMat);
        b.position.set(sx, 8.6 + Math.abs(sx) * 0.02, sz);
        g.add(b);
      }
    }

    // Giant LED billboard screens
    const screen1 = new THREE.Mesh(
      new THREE.BoxGeometry(28, 13, 1.2),
      new THREE.MeshBasicMaterial({ map: textures.billboard1 })
    );
    screen1.position.set(-22, 11, -34);
    const screen2 = new THREE.Mesh(
      new THREE.BoxGeometry(28, 13, 1.2),
      new THREE.MeshBasicMaterial({ map: textures.billboard2 })
    );
    screen2.position.set(22, 11, -34);
    g.add(screen1, screen2);

    // Corner boutique pavilions with glowing glass strips
    for (const [bx, bz] of [[-42, -34], [42, -34], [-42, 34], [42, 34]]) {
      const pav = new THREE.Mesh(new THREE.BoxGeometry(16, 10, 14), new THREE.MeshStandardMaterial({ color: '#242e40', roughness: 0.45, metalness: 0.4 }));
      pav.position.set(bx, 5, bz);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(16.3, 0.5, 14.3), neonGold);
      glow.position.set(bx, 9.6, bz);
      g.add(pav, glow);
      collidersBox.push({ minX: lm.x + bx - 8, maxX: lm.x + bx + 8, minZ: lm.z + bz - 7, maxZ: lm.z + bz + 7, maxY: 11, isBuilding: true });
    }
    collidersCircle.push({ x: lm.x, z: lm.z, r: 17.8, maxY: 4 });
  } else if (lm.type === 'kingdom_arena') {
    // Sleek glowing modern stadium arena dome
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(48, 52, 16, 28),
      new THREE.MeshStandardMaterial({ color: '#1b2840', metalness: 0.65, roughness: 0.3 })
    );
    base.position.y = 8;
    base.castShadow = !isSoftwareGl;
    g.add(base);

    const roof = new THREE.Mesh(
      new THREE.SphereGeometry(48, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.4),
      new THREE.MeshStandardMaterial({ color: '#c4cdd9', metalness: 0.72, roughness: 0.28 })
    );
    roof.position.y = 14;
    roof.scale.y = 0.5;
    g.add(roof);

    // Glowing arena halo ring
    const halo = new THREE.Mesh(new THREE.TorusGeometry(49.5, 0.9, 10, 42), archGlowMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 14.5;
    g.add(halo);

    // Floodlight pylons
    const goldHalo = register(
      new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffd98a', emissiveIntensity: 0.3 }),
      0.15,
      2.8
    );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 44, 8), goldAccentMat);
      mast.position.set(Math.cos(a) * 52, 22, Math.sin(a) * 52);
      const head = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 2), goldHalo);
      head.position.set(mast.position.x, 44, mast.position.z);
      head.lookAt(0, 20, 0);
      g.add(mast, head);
    }

    collidersCircle.push({ x: lm.x, z: lm.z, r: 51, maxY: 36 });
  } else if (lm.type === 'masmak') {
    // Historic Masmak Fortress: Najdi clay-brick citadel + 4 tapered watchtowers!
    const keep = new THREE.Mesh(new THREE.BoxGeometry(50, 14, 44), najdiMat);
    keep.position.y = 7;
    keep.castShadow = !isSoftwareGl;
    g.add(keep);

    // Wooden citadel gate
    const gate = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 8.5, 1.2),
      new THREE.MeshStandardMaterial({ color: '#5c3c22', roughness: 0.85 })
    );
    gate.position.set(0, 4.3, -22.2);
    g.add(gate);

    // Corner watchtowers
    for (const [tx, tz] of [[-25, -22], [25, -22], [-25, 22], [25, 22]]) {
      const wt = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.2, 21, 14), najdiMat);
      wt.position.set(tx, 10.5, tz);
      wt.castShadow = !isSoftwareGl;
      g.add(wt);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 1.6, 14), new THREE.MeshStandardMaterial({ color: '#b88f64', roughness: 0.88 }));
      cap.position.set(tx, 21.4, tz);
      g.add(cap);
    }
    // Serrated triangular battlements
    const battGeo = new THREE.ConeGeometry(1.6, 2.6, 4);
    for (let bx = -22; bx <= 22; bx += 5.5) {
      for (const bz of [-22, 22]) {
        const bt = new THREE.Mesh(battGeo, najdiMat);
        bt.position.set(bx, 15.2, bz);
        g.add(bt);
      }
    }
    collidersBox.push({ minX: lm.x - 27, maxX: lm.x + 27, minZ: lm.z - 24, maxZ: lm.z + 24, maxY: 22, isBuilding: true });
  } else if (lm.type === 'national_museum') {
    // Sweeping curved sandstone crescent museum
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(92, 0.5, 62), new THREE.MeshStandardMaterial({ color: '#b3a184', roughness: 0.8 }));
    plaza.position.y = 0.25;
    g.add(plaza);

    const stone = new THREE.MeshStandardMaterial({ color: '#e2cba5', roughness: 0.68 });
    const wing = new THREE.Mesh(new THREE.BoxGeometry(74, 15, 22), stone);
    wing.position.set(0, 7.5, 10);
    wing.castShadow = !isSoftwareGl;
    g.add(wing);

    const crescent = new THREE.Mesh(
      new THREE.CylinderGeometry(28, 28, 18, 24, 1, false, 0, Math.PI),
      stone
    );
    crescent.rotation.z = Math.PI / 2;
    crescent.rotation.y = Math.PI / 2;
    crescent.position.set(0, 0.5, 0);
    crescent.scale.set(0.65, 1, 1.3);
    g.add(crescent);

    const pool = new THREE.Mesh(
      new THREE.BoxGeometry(52, 0.35, 12),
      new THREE.MeshStandardMaterial({ color: '#218eb5', roughness: 0.12, metalness: 0.3 })
    );
    pool.position.set(0, 0.55, -18);
    g.add(pool);

    const bannerMat = register(new THREE.MeshStandardMaterial({ color: '#1b2638', emissive: '#d4a64a', emissiveIntensity: 0.25 }), 0.2, 1.2);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(16, 4.5, 0.6), bannerMat);
    sign.position.set(0, 17, -1);
    g.add(sign);

    collidersBox.push({ minX: lm.x - 38, maxX: lm.x + 38, minZ: lm.z - 2, maxZ: lm.z + 24, maxY: 22, isBuilding: true });
  } else if (lm.type === 'grand_mosque') {
    // Imam Turki bin Abdullah Grand Mosque: limestone colonnades, central dome, twin tall minarets
    const limestone = new THREE.MeshStandardMaterial({ color: '#ede0c8', roughness: 0.66 });
    const courtyard = new THREE.Mesh(new THREE.BoxGeometry(84, 0.7, 78), limestone);
    courtyard.position.y = 0.35;
    g.add(courtyard);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(62, 14, 42), limestone);
    hall.position.set(0, 7.5, 12);
    hall.castShadow = !isSoftwareGl;
    g.add(hall);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(12.5, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), limestone);
    dome.position.set(0, 14.2, 12);
    g.add(dome);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.9, 5, 8), goldAccentMat);
    finial.position.set(0, 28.5, 12);
    g.add(finial);

    // Twin iconic slender minarets
    for (const mx of [-32, 32]) {
      const mBase = new THREE.Mesh(new THREE.BoxGeometry(5.5, 36, 5.5), limestone);
      mBase.position.set(mx, 18.5, -20);
      mBase.castShadow = !isSoftwareGl;
      const mBalc = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.4, 7.2), goldAccentMat);
      mBalc.position.set(mx, 36.5, -20);
      const mTop = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.5, 14, 8), limestone);
      mTop.position.set(mx, 44, -20);
      const mCap = new THREE.Mesh(new THREE.ConeGeometry(2.0, 5.5, 8), goldAccentMat);
      mCap.position.set(mx, 53.5, -20);
      g.add(mBase, mBalc, mTop, mCap);
    }

    // Courtyard glowing lantern perimeter
    const lanternMat = register(new THREE.MeshStandardMaterial({ color: '#fff3d4', emissive: '#ffcf7a', emissiveIntensity: 0.2 }), 0.1, 2.2);
    for (let cx = -30; cx <= 30; cx += 15) {
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 8), lanternMat);
      lan.position.set(cx, 5.5, -14);
      g.add(lan);
    }

    collidersBox.push({ minX: lm.x - 32, maxX: lm.x + 32, minZ: lm.z - 10, maxZ: lm.z + 34, maxY: 32, isBuilding: true });
  }

  scene.add(g);
}

function buildBusiness(
  scene: THREE.Scene,
  biz: BusinessDef,
  textures: TextureBundle,
  collidersBox: ColliderBox[],
  nightMats: Array<{ mat: THREE.MeshStandardMaterial; day: number; night: number }>,
  animatedObjects: Array<(elapsed: number) => void>,
  isSoftwareGl: boolean
): DoorEntry {
  const g = new THREE.Group();
  g.position.set(biz.x, 0, biz.z);
  g.rotation.y = biz.rotation;

  const wallMat = new THREE.MeshStandardMaterial({ color: biz.wallColor, roughness: 0.5, metalness: 0.18 }); // polished stone facade
  const W = biz.width;
  const D = biz.depth;
  const H = biz.height;

  // Gas station canopy structure
  if (biz.category === 'gas_station') {
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(W, 1.3, D), new THREE.MeshStandardMaterial({ color: '#0f3628', roughness: 0.45 }));
    canopy.position.y = H;
    canopy.castShadow = !isSoftwareGl;
    g.add(canopy);
    for (const px of [-W * 0.36, W * 0.36]) {
      for (const pz of [-D * 0.32, D * 0.32]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, H, 10), wallMat);
        col.position.set(px, H * 0.5, pz);
        g.add(col);
      }
    }
    // Fuel pumps
    for (const fx of [-6, 0, 6]) {
      const pump = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.8), new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.38 }));
      pump.position.set(fx, 1.1, 0);
      g.add(pump);
    }
  } else if (biz.hasInterior) {
    // WALK-IN BUILDING with real interior walls, doorway gap, glowing interior lighting, and props!
    const t = 0.55;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, D), new THREE.MeshStandardMaterial({ map: textures.tileFloor, bumpMap: textures.tileBump, bumpScale: 0.1, roughness: 0.42, metalness: 0.05, envMapIntensity: 0.55 }));
    floor.position.y = 0.08;
    floor.receiveShadow = true;
    g.add(floor);
    // Entrance corridor: worn runner rug from the doorway into the shop,
    // skirting boards and wall panelling so walking in reads like a real
    // interior passage, not a flat box. All visual-only (no new colliders).
    const runner = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.035, D * 0.62),
      new THREE.MeshStandardMaterial({ color: biz.signAccent, roughness: 0.96 })
    );
    runner.position.set(0, 0.175, D * 0.5 - D * 0.31);
    runner.receiveShadow = true;
    const runnerTrim = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 0.03, D * 0.62),
      new THREE.MeshStandardMaterial({ color: '#2a2118', roughness: 0.9 })
    );
    runnerTrim.position.set(0, 0.165, D * 0.5 - D * 0.31);
    g.add(runnerTrim, runner);
    const skirtMat = new THREE.MeshStandardMaterial({ color: '#3a2e22', roughness: 0.6 });
    const panelMat = new THREE.MeshStandardMaterial({ color: '#e8dcc4', roughness: 0.82 });
    for (const sx of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, D - 1), skirtMat);
      skirt.position.set(sx * (W * 0.5 - 0.62), 0.32, 0);
      g.add(skirt);
      for (let pz = -D * 0.36; pz <= D * 0.37; pz += D * 0.24) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.1, D * 0.17), panelMat);
        panel.position.set(sx * (W * 0.5 - 0.6), 1.55, pz);
        g.add(panel);
      }
    }
    const backSkirt = new THREE.Mesh(new THREE.BoxGeometry(W - 1, 0.32, 0.1), skirtMat);
    backSkirt.position.set(0, 0.32, -D * 0.5 + 0.62);
    g.add(backSkirt);
    // Ceiling beams across the corridor for depth overhead
    const beamMat = new THREE.MeshStandardMaterial({ color: '#4a3a28', roughness: 0.7 });
    for (let bz = -D * 0.36; bz <= D * 0.37; bz += D * 0.24) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(W - 1.1, 0.3, 0.42), beamMat);
      beam.position.set(0, H - 0.72, bz);
      g.add(beam);
    }

    // Roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.6, D + 0.6), wallMat);
    roof.position.y = H;
    roof.castShadow = !isSoftwareGl;
    g.add(roof);

    // Back wall (-Z), Left wall (-X), Right wall (+X)
    const back = new THREE.Mesh(new THREE.BoxGeometry(W, H, t), wallMat);
    back.position.set(0, H * 0.5, -D * 0.5 + t * 0.5);
    const left = new THREE.Mesh(new THREE.BoxGeometry(t, H, D), wallMat);
    left.position.set(-W * 0.5 + t * 0.5, H * 0.5, 0);
    const right = new THREE.Mesh(new THREE.BoxGeometry(t, H, D), wallMat);
    right.position.set(W * 0.5 - t * 0.5, H * 0.5, 0);
    g.add(back, left, right);

    // Front wall split around a generous 3.8m doorway!
    const sideW = (W - 4.0) * 0.5;
    const frontL = new THREE.Mesh(new THREE.BoxGeometry(sideW, H, t), wallMat);
    frontL.position.set(-(2.0 + sideW * 0.5), H * 0.5, D * 0.5 - t * 0.5);
    const frontR = new THREE.Mesh(new THREE.BoxGeometry(sideW, H, t), wallMat);
    frontR.position.set(2.0 + sideW * 0.5, H * 0.5, D * 0.5 - t * 0.5);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.2, H - 3.6, t), wallMat);
    lintel.position.set(0, 3.6 + (H - 3.6) * 0.5, D * 0.5 - t * 0.5);
    g.add(frontL, frontR, lintel);

    // Warm glowing interior ceiling light panel
    const ceilMat = new THREE.MeshStandardMaterial({ color: '#fff5df', emissive: '#ffcf86', emissiveIntensity: 1.5 });
    nightMats.push({ mat: ceilMat, day: 0.9, night: 2.2 });
    const ceilLight = new THREE.Mesh(new THREE.BoxGeometry(W * 0.55, 0.14, D * 0.45), ceilMat);
    ceilLight.position.set(0, H - 0.45, 0);
    g.add(ceilLight);

    // Warm floor-to-ceiling glowing glass windows on Page Shawarma House!
    if (biz.id === 'page_shawarma') {
      const glassFrameMat = new THREE.MeshStandardMaterial({ color: '#211812', roughness: 0.4, metalness: 0.6 });
      const glowGlassMat = new THREE.MeshBasicMaterial({
        color: '#ffce7d',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      for (const wx of [-W * 0.34, W * 0.34]) {
        const gPane = new THREE.Mesh(new THREE.BoxGeometry(W * 0.24, 4.4, 0.14), glowGlassMat);
        gPane.position.set(wx, 2.3, D * 0.5 - 0.08);
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.8, 0.28), glassFrameMat);
        mullion.position.set(wx, 2.4, D * 0.5 - 0.08);
        g.add(gPane, mullion);
      }
      // Subtle counter staff silhouette glowing warmly inside
      const staffBody = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.0, 0.4), new THREE.MeshStandardMaterial({ color: '#1a1d26' }));
      staffBody.position.set(2.8, 1.5, -D * 0.14);
      const staffHead = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), new THREE.MeshStandardMaterial({ color: '#d8a67d' }));
      staffHead.position.set(2.8, 2.2, -D * 0.14);
      g.add(staffBody, staffHead);
    }

    // Facade dressing: striped awning over the door, glowing shop windows,
    // and a row of white Najdi triangles (Saudi style) above the entrance.
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 0.18, 2.0),
      new THREE.MeshStandardMaterial({ color: biz.signAccent, roughness: 0.7 })
    );
    awning.position.set(0, 3.9, D * 0.5 + 0.85);
    awning.rotation.x = 0.32;
    g.add(awning);
    // Luxury gold band across the facade + dark marble plinth at the base
    const goldBand = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.3, 0.42, 0.3),
      new THREE.MeshStandardMaterial({ color: '#e8b85c', emissive: '#7a5210', emissiveIntensity: 0.45, metalness: 0.95, roughness: 0.18 })
    );
    goldBand.position.set(0, H - 0.7, D * 0.5 + 0.1);
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.4, 0.9, 0.35),
      new THREE.MeshStandardMaterial({ color: '#141a26', roughness: 0.3, metalness: 0.5 })
    );
    plinth.position.set(0, 0.45, D * 0.5 + 0.08);
    g.add(goldBand, plinth);
    const shopWinMat = new THREE.MeshStandardMaterial({
      color: '#16283f', emissive: '#ffca7a', emissiveIntensity: 0.55, metalness: 0.4, roughness: 0.2,
    });
    nightMats.push({ mat: shopWinMat, day: 0.35, night: 1.5 });
    for (const wx of [-W * 0.33, W * 0.33]) {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(Math.max(2.4, W * 0.2), 2.9, 0.16), shopWinMat);
      pane.position.set(wx, 1.85, D * 0.5 + 0.04);
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(2.7, W * 0.22), 3.2, 0.1),
        new THREE.MeshStandardMaterial({ color: '#2a2118', roughness: 0.6 })
      );
      frame.position.set(wx, 1.85, D * 0.5 - 0.02);
      g.add(frame, pane);
    }
    const triMat = new THREE.MeshStandardMaterial({ color: '#f5ead2', roughness: 0.8 });
    for (let i = -3; i <= 3; i++) {
      const tri = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.8, 3), triMat);
      tri.position.set(i * 1.15, H - 0.75, D * 0.5 + 0.12);
      tri.rotation.z = Math.PI;
      g.add(tri);
    }
    // Roof parapet trim in accent colour
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.9, 0.5, D + 0.9),
      new THREE.MeshStandardMaterial({ color: biz.signColor, roughness: 0.65 })
    );
    parapet.position.y = H + 0.28;
    g.add(parapet);

    // ===== Detailed interior dressing helpers (تفاصيل داخلية) =====
    // Props are simple geometry with cached materials; the hundreds of
    // small products (boxes/cans/bottles/fruit) go into 3 InstancedMeshes
    // so a full supermarket costs ~3 draw calls, iPhone-safe.
    const propColliders: Array<{ x: number; z: number; hw: number; hd: number }> = [];
    const matCache = new Map<string, THREE.MeshStandardMaterial>();
    const M = (color: string, rough = 0.7, metal = 0, emissive = '', ei = 0) => {
      const key = `${color}|${rough}|${metal}|${emissive}|${ei}`;
      let m = matCache.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({
          color, roughness: rough, metalness: metal,
          ...(emissive ? { emissive, emissiveIntensity: ei } : {}),
        });
        matCache.set(key, m);
      }
      return m;
    };
    interface PBox { x: number; y: number; z: number; w: number; h: number; d: number; c: string }
    const prodBoxes: PBox[] = [];
    const prodCyls: PBox[] = [];
    const prodBalls: PBox[] = [];
    // Deterministic pseudo-random so shelves look stocked the same every load
    let seed = 7;
    for (const ch of biz.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
    const box = (
      w: number, h: number, d: number, color: string,
      x: number, y: number, z: number,
      o: { rough?: number; metal?: number; emissive?: string; ei?: number; ry?: number; rx?: number; collide?: boolean } = {}
    ) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(color, o.rough ?? 0.7, o.metal ?? 0, o.emissive ?? '', o.ei ?? 0));
      mesh.position.set(x, y, z);
      if (o.ry) mesh.rotation.y = o.ry;
      if (o.rx) mesh.rotation.x = o.rx;
      g.add(mesh);
      if (o.collide) propColliders.push({ x, z, hw: w / 2, hd: d / 2 });
      return mesh;
    };
    const cyl = (
      r: number, h: number, color: string, x: number, y: number, z: number,
      o: { rough?: number; metal?: number; emissive?: string; ei?: number; seg?: number; rx?: number; rz?: number } = {}
    ) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, o.seg ?? 12), M(color, o.rough ?? 0.6, o.metal ?? 0, o.emissive ?? '', o.ei ?? 0));
      mesh.position.set(x, y, z);
      if (o.rx) mesh.rotation.x = o.rx;
      if (o.rz) mesh.rotation.z = o.rz;
      g.add(mesh);
      return mesh;
    };
    const ball = (r: number, color: string, x: number, y: number, z: number, emissive = '', ei = 0) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), M(color, 0.55, 0, emissive, ei));
      mesh.position.set(x, y, z);
      g.add(mesh);
      return mesh;
    };
    const signPlane = (title: string, sub: string, bg: string, accent: string, w: number, h: number, x: number, y: number, z: number, ry = 0) => {
      const tex = createSignTexture(title, sub, bg, accent);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.55, side: THREE.DoubleSide, roughness: 0.4 })
      );
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      g.add(mesh);
      return mesh;
    };
    const PRODUCT_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#ec4899', '#a855f7', '#facc15', '#14b8a6', '#f97316', '#e2e8f0'];
    // One row of mixed products along Z (for gondola shelves) or X (wall shelves)
    const productRow = (cx: number, cy: number, cz: number, len: number, alongZ: boolean, palette = PRODUCT_COLORS) => {
      const n = Math.max(3, Math.floor(len / 0.46));
      for (let i = 0; i < n; i++) {
        if (rnd() < 0.08) continue; // occasional gap, like a real shelf
        const off = -len / 2 + (i + 0.5) * (len / n);
        const px = alongZ ? cx : cx + off;
        const pz = alongZ ? cz + off : cz;
        const kind = rnd();
        const c = pick(palette);
        if (kind < 0.55) {
          // Cereal/snack box with a white label band + coloured top flap,
          // so it reads as real packaging, not a plain block
          const h = 0.38 + rnd() * 0.24;
          prodBoxes.push({ x: px, y: cy + h / 2, z: pz, w: 0.36, h, d: 0.3, c });
          prodBoxes.push({ x: px, y: cy + h * 0.52, z: pz, w: 0.375, h: h * 0.34, d: 0.315, c: '#f8fafc' });
          prodBoxes.push({ x: px, y: cy + h - 0.035, z: pz, w: 0.375, h: 0.07, d: 0.315, c: pick(palette) });
        } else if (kind < 0.8) {
          // Bottle: body + white label band + neck + cap
          prodCyls.push({ x: px, y: cy + 0.2, z: pz, w: 0.17, h: 0.4, d: 0.17, c });
          prodCyls.push({ x: px, y: cy + 0.2, z: pz, w: 0.18, h: 0.16, d: 0.18, c: '#f8fafc' });
          prodCyls.push({ x: px, y: cy + 0.44, z: pz, w: 0.09, h: 0.1, d: 0.09, c });
          prodCyls.push({ x: px, y: cy + 0.52, z: pz, w: 0.075, h: 0.07, d: 0.075, c: pick(palette) });
        } else {
          // Can: body + silver top + label stripe
          prodCyls.push({ x: px, y: cy + 0.15, z: pz, w: 0.19, h: 0.3, d: 0.19, c });
          prodCyls.push({ x: px, y: cy + 0.15, z: pz, w: 0.2, h: 0.1, d: 0.2, c: '#f8fafc' });
          prodCyls.push({ x: px, y: cy + 0.31, z: pz, w: 0.17, h: 0.025, d: 0.17, c: '#cbd5e1' });
        }
      }
    };
    // Double-sided gondola shelf unit running along Z, with Arabic end sign
    const gondola = (x: number, z: number, len: number, label: string, accent: string, palette = PRODUCT_COLORS) => {
      box(1.25, 0.28, len, '#334155', x, 0.3, z, { collide: true });
      box(0.1, 2.05, len, '#e5e7eb', x, 1.25, z, { rough: 0.5 });
      for (const ly of [0.48, 0.98, 1.48, 1.98]) {
        box(1.2, 0.07, len, '#f1f5f9', x, ly, z, { rough: 0.45 });
        box(0.05, 0.09, len, '#facc15', x - 0.62, ly + 0.02, z, { emissive: '#facc15', ei: 0.25 }); // price strip
        box(0.05, 0.09, len, '#facc15', x + 0.62, ly + 0.02, z, { emissive: '#facc15', ei: 0.25 });
        box(0.04, 0.03, len, '#ffffff', x - 0.55, ly - 0.06, z, { emissive: '#ffffff', ei: 1.6 }); // shelf light
        box(0.04, 0.03, len, '#ffffff', x + 0.55, ly - 0.06, z, { emissive: '#ffffff', ei: 1.6 });
        productRow(x - 0.33, ly + 0.04, z, len - 0.5, true, palette);
        productRow(x + 0.33, ly + 0.04, z, len - 0.5, true, palette);
      }
      box(1.3, 0.16, len, accent, x, 2.38, z, { emissive: accent, ei: 0.35 });
      signPlane(label, '', '#0f2e1f', accent, 2.1, 0.62, x, 2.95, z + len / 2 - 0.4);
      cyl(0.035, 0.55, '#94a3b8', x - 0.8, 3.35, z + len / 2 - 0.4, { metal: 0.8 });
      cyl(0.035, 0.55, '#94a3b8', x + 0.8, 3.35, z + len / 2 - 0.4, { metal: 0.8 });
    };
    // Wall shelf along X (back wall) or Z (side wall, facing inward)
    const wallShelf = (x: number, z: number, len: number, alongZ: boolean, palette = PRODUCT_COLORS) => {
      if (alongZ) box(0.85, 2.3, len, '#e5e7eb', x, 1.3, z, { rough: 0.5, collide: true });
      else box(len, 2.3, 0.85, '#e5e7eb', x, 1.3, z, { rough: 0.5, collide: true });
      for (const ly of [0.5, 1.0, 1.5, 2.0]) {
        if (alongZ) {
          box(0.95, 0.07, len, '#f8fafc', x, ly, z, { rough: 0.45 });
          productRow(x, ly + 0.04, z, len - 0.5, true, palette);
        } else {
          box(len, 0.07, 0.95, '#f8fafc', x, ly, z, { rough: 0.45 });
          productRow(x, ly + 0.04, z, len - 0.5, false, palette);
        }
      }
    };
    const chair = (x: number, z: number, ry: number, color = '#7c4a2d') => {
      box(0.62, 0.09, 0.6, color, x, 0.62, z, { ry });
      const bx = x - Math.sin(ry) * 0.3, bz = z - Math.cos(ry) * 0.3;
      box(0.62, 0.75, 0.09, color, bx, 1.05, bz, { ry });
      box(0.09, 0.6, 0.09, '#3f3f46', x - 0.24, 0.3, z - 0.24, { metal: 0.6 });
      box(0.09, 0.6, 0.09, '#3f3f46', x + 0.24, 0.3, z - 0.24, { metal: 0.6 });
      box(0.09, 0.6, 0.09, '#3f3f46', x - 0.24, 0.3, z + 0.24, { metal: 0.6 });
      box(0.09, 0.6, 0.09, '#3f3f46', x + 0.24, 0.3, z + 0.24, { metal: 0.6 });
    };
    const tableSet = (x: number, z: number, topColor = '#d4a64a') => {
      cyl(0.85, 0.09, topColor, x, 0.95, z, { rough: 0.35 });
      cyl(0.09, 0.9, '#3f3f46', x, 0.48, z, { metal: 0.7 });
      propColliders.push({ x, z, hw: 0.85, hd: 0.85 });
      chair(x - 1.25, z, Math.PI / 2);
      chair(x + 1.25, z, -Math.PI / 2);
      chair(x, z + 1.25, Math.PI);
      prodCyls.push({ x: x + 0.25, y: 1.09, z, w: 0.11, h: 0.2, d: 0.11, c: '#ef4444' });
      prodCyls.push({ x: x - 0.3, y: 1.09, z: z + 0.2, w: 0.11, h: 0.2, d: 0.11, c: '#3b82f6' });
    };
    const plant = (x: number, z: number, s = 1) => {
      cyl(0.34 * s, 0.55 * s, '#9a3412', x, 0.42 * s, z, { seg: 10 });
      cyl(0.05, 0.7 * s, '#365314', x, 0.95 * s, z);
      ball(0.5 * s, '#16a34a', x, 1.55 * s, z);
      ball(0.36 * s, '#22c55e', x + 0.3 * s, 1.3 * s, z + 0.15);
      ball(0.32 * s, '#15803d', x - 0.3 * s, 1.35 * s, z - 0.12);
      propColliders.push({ x, z, hw: 0.4 * s, hd: 0.4 * s });
    };
    const hangingLamp = (x: number, z: number) => {
      cyl(0.03, H - 3.4, '#27272a', x, (H + 3.4) / 2, z);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.5, 14, 1, true), M('#1c1917', 0.5, 0.4));
      shade.position.set(x, 3.35, z);
      g.add(shade);
      ball(0.17, '#ffe9b8', x, 3.18, z, '#ffca7a', 2.2);
    };
    const checkout = (x: number, z: number, accent: string) => {
      box(3.4, 1.0, 1.25, '#14532d', x, 0.62, z, { collide: true });
      box(2.2, 0.1, 1.0, '#27272a', x - 0.4, 1.16, z, { rough: 0.35 }); // belt
      box(0.85, 0.65, 0.65, '#f8fafc', x + 1.25, 1.45, z, { rough: 0.4 }); // register
      box(0.7, 0.5, 0.07, '#0ea5e9', x + 1.25, 1.95, z - 0.15, { emissive: '#38bdf8', ei: 1.1, rx: -0.25 }); // screen
      box(3.4, 0.35, 0.08, accent, x, 2.5, z, { emissive: accent, ei: 0.5 });
      signPlane('الكاشير', '', '#052e16', accent, 2.2, 0.6, x, 2.95, z);
      prodBoxes.push({ x: x - 0.9, y: 1.38, z, w: 0.4, h: 0.34, d: 0.35, c: '#f59e0b' });
      prodCyls.push({ x: x - 0.25, y: 1.4, z: z + 0.2, w: 0.15, h: 0.38, d: 0.15, c: '#ef4444' });
      prodBoxes.push({ x: x + 0.35, y: 1.36, z: z - 0.2, w: 0.36, h: 0.3, d: 0.3, c: '#22c55e' });
    };
    const fridge = (x: number, z: number, w: number, label: string) => {
      box(w, 3.0, 1.05, '#0f2a3d', x, 1.62, z, { rough: 0.3, metal: 0.3, collide: true });
      box(w - 0.35, 2.35, 0.1, '#bfe9ff', x, 1.55, z + 0.5, { emissive: '#7dd3fc', ei: 0.85, rough: 0.15 });
      for (const ly of [0.75, 1.3, 1.85, 2.4]) {
        productRow(x, ly, z + 0.42, w - 0.8, false, ['#38bdf8', '#f472b6', '#facc15', '#4ade80', '#f8fafc', '#fb923c']);
      }
      signPlane(label, '', '#082f49', '#38bdf8', Math.min(3.2, w), 0.55, x, 3.35, z + 0.55);
    };
    const produceCrate = (x: number, z: number, fruit: string) => {
      box(1.7, 0.75, 1.25, '#92400e', x, 0.5, z, { collide: true });
      box(1.8, 0.12, 1.35, '#b45309', x, 0.92, z);
      for (let i = 0; i < 14; i++) {
        prodBalls.push({
          x: x - 0.65 + rnd() * 1.3, y: 1.05 + (i > 9 ? 0.22 : 0), z: z - 0.42 + rnd() * 0.84,
          w: 0.17, h: 0.17, d: 0.17, c: fruit,
        });
      }
    };
    // Interior wall trim + extra ceiling light strips (all themes)
    box(W - 1.2, 0.5, 0.12, biz.signAccent, 0, 3.05, -D * 0.5 + 0.62, { emissive: biz.signAccent, ei: 0.3 });
    for (const lz of [-D * 0.28, D * 0.28]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.6, 0.12, 0.7), ceilMat);
      strip.position.set(0, H - 0.5, lz);
      g.add(strip);
    }

    // Detailed interior props by theme!
    if (biz.interiorTheme === 'shawarma') {
      // Service counter
      const counter = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 1.1, 1.4), new THREE.MeshStandardMaterial({ color: '#4a2518', roughness: 0.6 }));
      counter.position.set(0, 0.58, -D * 0.24);
      g.add(counter);
      // Glowing menu board on back wall
      const menu = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.2), new THREE.MeshBasicMaterial({ map: textures.shawarmaMenu }));
      menu.position.set(0, 4.2, -D * 0.5 + 0.72);
      g.add(menu);
      // Rotating Shawarma spit cone!
      const spitMat = new THREE.MeshStandardMaterial({ color: '#a85a26', roughness: 0.68 });
      const spit = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.36, 1.65, 14), spitMat);
      spit.position.set(-2.5, 2.1, -D * 0.34);
      g.add(spit);
      animatedObjects.push((elapsed) => {
        spit.rotation.y = elapsed * 1.4;
      });
      // Booth tables
      for (const tx of [-W * 0.32, W * 0.32]) {
        const tbl = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 1.3), new THREE.MeshStandardMaterial({ color: '#d4a64a', roughness: 0.4 }));
        tbl.position.set(tx, 0.48, D * 0.12);
        g.add(tbl);
        propColliders.push({ x: tx, z: D * 0.12, hw: 1.1, hd: 0.65 });
        chair(tx - 1.7, D * 0.12, Math.PI / 2);
        chair(tx + 1.7, D * 0.12, -Math.PI / 2);
      }
      propColliders.push({ x: 0, z: -D * 0.24, hw: W * 0.31, hd: 0.7 });
      // Glass display on the counter with colourful food trays
      box(W * 0.4, 0.62, 0.85, '#cfe8ff', -1.8, 1.48, -D * 0.24, { emissive: '#93c5fd', ei: 0.35, rough: 0.15 });
      for (let i = 0; i < 6; i++) {
        prodBoxes.push({ x: -4.6 + i * 1.15, y: 1.32, z: -D * 0.24, w: 0.85, h: 0.22, d: 0.6, c: pick(['#f59e0b', '#22c55e', '#ef4444', '#facc15']) });
      }
      // Register + drinks fridge + extra round tables + lamps + plants
      box(0.8, 0.6, 0.6, '#f8fafc', W * 0.24, 1.45, -D * 0.24);
      box(0.62, 0.45, 0.07, '#0ea5e9', W * 0.24, 1.92, -D * 0.24 - 0.12, { emissive: '#38bdf8', ei: 1.0, rx: -0.25 });
      fridge(-W * 0.5 + 2.3, -D * 0.5 + 1.15, 3.6, 'مشروبات');
      fridge(W * 0.5 - 2.3, -D * 0.5 + 1.15, 3.6, 'عصائر');
      tableSet(-W * 0.34, D * 0.34);
      tableSet(W * 0.34, D * 0.34);
      hangingLamp(-4.5, D * 0.15);
      hangingLamp(4.5, D * 0.15);
      hangingLamp(0, -D * 0.05);
      plant(-W * 0.5 + 1.1, D * 0.5 - 1.2);
      plant(W * 0.5 - 1.1, D * 0.5 - 1.2);
      signPlane('شاورما على الفحم', 'صاج طازج', '#3b1503', '#f59e0b', 5.2, 1.3, -W * 0.5 + 0.75, 3.6, -1, Math.PI / 2);
      signPlane('أهلًا وسهلًا', '', '#3b1503', '#facc15', 4.4, 1.1, W * 0.5 - 0.75, 3.6, -1, -Math.PI / 2);
    } else if (biz.interiorTheme === 'coffee') {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, 1.15, 1.3), new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.55 }));
      bar.position.set(0, 0.6, -D * 0.22);
      const espresso = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.8), new THREE.MeshStandardMaterial({ color: '#b5b8bf', metalness: 0.85, roughness: 0.2 }));
      espresso.position.set(0, 1.55, -D * 0.22);
      g.add(bar, espresso);
      propColliders.push({ x: 0, z: -D * 0.22, hw: W * 0.29, hd: 0.65 });
      // Pastry display case with cakes, cup stacks, bean jars on back shelves
      box(2.6, 0.85, 0.95, '#ffe9c9', -W * 0.3, 0.62, -D * 0.22, { emissive: '#fbbf24', ei: 0.3, rough: 0.2, collide: true });
      for (let i = 0; i < 5; i++) {
        prodBoxes.push({ x: -W * 0.3 - 0.9 + i * 0.45, y: 1.12, z: -D * 0.22, w: 0.34, h: 0.24, d: 0.5, c: pick(['#ec4899', '#f59e0b', '#a16207', '#f8fafc']) });
      }
      for (let i = 0; i < 4; i++) {
        prodCyls.push({ x: 1.6 + i * 0.42, y: 1.32, z: -D * 0.22, w: 0.13, h: 0.3, d: 0.13, c: '#f8fafc' });
      }
      wallShelf(0, -D * 0.5 + 0.95, W * 0.62, false, ['#92400e', '#78350f', '#f59e0b', '#f8fafc']);
      signPlane('قهوة الدرعية', 'قهوة مختصة', '#2a1608', '#d4a64a', 5.4, 1.35, 0, 4.3, -D * 0.5 + 0.75);
      // Café tables, sofa corner, lamps, plants
      tableSet(-W * 0.33, D * 0.16, '#8a5a33');
      tableSet(W * 0.33, D * 0.16, '#8a5a33');
      tableSet(-2.7, D * 0.36, '#8a5a33');
      box(3.4, 0.7, 1.2, '#4a2e1f', -W * 0.5 + 2.1, 0.5, -D * 0.32, { collide: true, rough: 0.95 });
      for (let i = -1; i <= 1; i++) {
        box(1.02, 0.28, 1.02, i === 0 ? '#8a5a33' : '#7c4f2b', -W * 0.5 + 2.1 + i * 1.08, 0.98, -D * 0.32 + 0.05, { rough: 0.95 });
        box(1.02, 0.72, 0.26, '#6b4632', -W * 0.5 + 2.1 + i * 1.08, 1.38, -D * 0.32 - 0.48, { rough: 0.95 });
      }
      box(0.42, 0.95, 1.22, '#4a2e1f', -W * 0.5 + 0.55, 0.82, -D * 0.32, { rough: 0.95 });
      box(0.42, 0.95, 1.22, '#4a2e1f', -W * 0.5 + 3.65, 0.82, -D * 0.32, { rough: 0.95 });
      box(0.55, 0.55, 0.2, '#d4a64a', -W * 0.5 + 1.15, 1.3, -D * 0.32 - 0.3, { rough: 0.9 });
      hangingLamp(-3.6, D * 0.1);
      hangingLamp(3.6, D * 0.1);
      hangingLamp(0, -D * 0.02);
      plant(W * 0.5 - 1.1, D * 0.5 - 1.2);
      plant(-W * 0.5 + 1.1, D * 0.5 - 1.2);
    } else if (biz.interiorTheme === 'saudi') {
      // Woven crimson Najdi carpet & golden low majlis cushions
      const rug = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.08, D * 0.48), new THREE.MeshStandardMaterial({ color: '#7a1f24', roughness: 0.92 }));
      rug.position.set(0, 0.18, -D * 0.08);
      g.add(rug);
      for (const cx of [-4, 0, 4]) {
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.48, 1.2), new THREE.MeshStandardMaterial({ color: '#d4a64a', roughness: 0.82 }));
        cushion.position.set(cx, 0.44, -D * 0.32);
        g.add(cushion);
        propColliders.push({ x: cx, z: -D * 0.32, hw: 1.1, hd: 0.6 });
      }
      // Majlis sofas along both walls, low tables with dallah + cups
      for (const sx of [-W * 0.5 + 1.5, W * 0.5 - 1.5]) {
        box(1.5, 0.8, 6.5, '#7a1f24', sx, 0.58, -D * 0.05, { collide: true });
        box(0.35, 1.15, 6.5, '#8f2a30', sx + (sx < 0 ? -0.62 : 0.62), 1.05, -D * 0.05);
        for (let i = 0; i < 4; i++) {
          box(1.15, 0.22, 1.15, i % 2 ? '#d4a64a' : '#f5ead2', sx, 1.08, -D * 0.05 - 2.4 + i * 1.6, { ry: 0.3 });
        }
      }
      for (const tz of [-D * 0.18, D * 0.14]) {
        cyl(1.05, 0.1, '#8a5a33', 0, 0.55, tz, { rough: 0.4 });
        cyl(0.12, 0.5, '#5b3a29', 0, 0.3, tz);
        propColliders.push({ x: 0, z: tz, hw: 1.0, hd: 1.0 });
        cyl(0.22, 0.55, '#d4a64a', 0.25, 0.88, tz, { metal: 0.9, rough: 0.25 }); // dallah
        cyl(0.05, 0.4, '#d4a64a', 0.52, 1.0, tz, { metal: 0.9, rz: 0.7 });
        for (let i = 0; i < 4; i++) {
          prodCyls.push({ x: -0.45 + i * 0.3, y: 0.68, z: tz + 0.45, w: 0.09, h: 0.14, d: 0.09, c: '#f8fafc' });
        }
        prodBalls.push({ x: -0.2, y: 0.72, z: tz - 0.4, w: 0.3, h: 0.18, d: 0.3, c: '#92400e' }); // dates bowl
      }
      // Serving counter + hanging lanterns + wall signs
      box(5.2, 1.05, 1.25, '#4a2518', 0, 0.66, -D * 0.5 + 1.5, { collide: true });
      for (let i = 0; i < 5; i++) {
        prodBoxes.push({ x: -1.9 + i * 0.95, y: 1.32, z: -D * 0.5 + 1.5, w: 0.7, h: 0.24, d: 0.7, c: pick(['#f59e0b', '#b45309', '#22c55e']) });
      }
      for (const lx of [-4, 0, 4]) {
        cyl(0.03, H - 3.6, '#27272a', lx, (H + 3.6) / 2, 0);
        cyl(0.34, 0.62, '#d4a64a', lx, 3.3, 0, { emissive: '#f59e0b', ei: 1.4, metal: 0.7, seg: 8 });
      }
      signPlane('مطبخ نجد التراثي', 'أكلات شعبية', '#2a0f0f', '#d4a64a', 6.2, 1.5, 0, 4.5, -D * 0.5 + 0.75);
      plant(-W * 0.5 + 1.1, D * 0.5 - 1.2);
      plant(W * 0.5 - 1.1, D * 0.5 - 1.2);
    } else if (biz.interiorTheme === 'garage') {
      // Showroom glowing gold turntable circle
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(4.6, 4.9, 0.22, 28),
        new THREE.MeshStandardMaterial({ color: '#1b263b', metalness: 0.7, roughness: 0.25 })
      );
      pad.position.set(0, 0.18, -0.5);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(4.75, 0.14, 8, 32),
        new THREE.MeshStandardMaterial({ color: '#d4a64a', emissive: '#d4a64a', emissiveIntensity: 0.9 })
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 0.3, -0.5);
      g.add(pad, rim);
      // Tool cabinets, tire stacks, workbench, parts shelves, cones
      for (const cx of [-W * 0.5 + 1.6, W * 0.5 - 1.6]) {
        box(1.9, 2.3, 0.95, '#b91c1c', cx, 1.3, -D * 0.28, { rough: 0.4, metal: 0.4, collide: true });
        for (let i = 0; i < 4; i++) box(1.6, 0.09, 0.06, '#e5e7eb', cx, 0.65 + i * 0.48, -D * 0.28 + 0.5, { metal: 0.8 });
      }
      for (const tx of [-W * 0.36, W * 0.36]) {
        for (let i = 0; i < 3; i++) {
          const tire = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.24, 10, 20), M('#18181b', 0.9));
          tire.rotation.x = Math.PI / 2;
          tire.position.set(tx, 0.42 + i * 0.5, D * 0.3);
          g.add(tire);
        }
        propColliders.push({ x: tx, z: D * 0.3, hw: 0.8, hd: 0.8 });
      }
      box(4.6, 1.0, 1.2, '#374151', 0, 0.66, -D * 0.5 + 1.4, { collide: true });
      for (let i = 0; i < 6; i++) {
        prodBoxes.push({ x: -1.9 + i * 0.76, y: 1.34, z: -D * 0.5 + 1.4, w: 0.5, h: 0.36, d: 0.6, c: pick(['#f59e0b', '#3b82f6', '#ef4444', '#94a3b8']) });
      }
      wallShelf(-W * 0.5 + 1.0, D * 0.05, 7, true, ['#f59e0b', '#94a3b8', '#ef4444', '#3b82f6']);
      wallShelf(W * 0.5 - 1.0, D * 0.05, 7, true, ['#22c55e', '#facc15', '#94a3b8', '#f97316']);
      for (const cx of [-3.4, 3.4]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 14), M('#f97316', 0.6));
        cone.position.set(cx, 0.62, D * 0.36);
        g.add(cone);
        box(0.7, 0.1, 0.7, '#ea580c', cx, 0.2, D * 0.36);
      }
      signPlane('قراج أبيكس', 'صيانة وتعديل', '#111827', '#facc15', 6.4, 1.55, 0, 4.6, -D * 0.5 + 0.75);
      hangingLamp(-4.5, 0);
      hangingLamp(4.5, 0);
    } else if (biz.interiorTheme === 'bank') {
      // Walk-in Bank Interior: marble counter, gold teller barrier, ATM wall, round steel vault door!
      const desk = new THREE.Mesh(new THREE.BoxGeometry(W * 0.66, 1.2, 1.3), new THREE.MeshStandardMaterial({ color: '#0c2340', roughness: 0.35, metalness: 0.25 }));
      desk.position.set(0, 0.6, -D * 0.22);
      const goldTop = new THREE.Mesh(new THREE.BoxGeometry(W * 0.68, 0.14, 1.45), new THREE.MeshStandardMaterial({ color: '#d4a64a', metalness: 0.9, roughness: 0.2 }));
      goldTop.position.set(0, 1.26, -D * 0.22);
      const barrier = new THREE.Mesh(
        new THREE.BoxGeometry(W * 0.64, 1.4, 0.08),
        new THREE.MeshBasicMaterial({ color: '#93c5fd', transparent: true, opacity: 0.26 })
      );
      barrier.position.set(0, 2.0, -D * 0.22);
      const vault = new THREE.Mesh(
        new THREE.CylinderGeometry(2.2, 2.2, 0.4, 24),
        new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.92, roughness: 0.22 })
      );
      vault.rotation.x = Math.PI / 2;
      vault.position.set(0, 2.8, -D * 0.5 + 0.8);
      const atmMat = new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#38bdf8', emissiveIntensity: 0.7 });
      const atm1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.6), atmMat);
      atm1.position.set(-W * 0.34, 1.1, D * 0.12);
      const atm2 = atm1.clone();
      atm2.position.x = -W * 0.34 + 1.5;
      g.add(desk, goldTop, barrier, vault, atm1, atm2);
      propColliders.push({ x: 0, z: -D * 0.22, hw: W * 0.33, hd: 0.65 });
      propColliders.push({ x: -W * 0.34 + 0.75, z: D * 0.12, hw: 1.3, hd: 0.35 });
      // Teller stations: monitors, chairs, paper stacks behind the counter
      for (const tx of [-4.4, 0, 4.4]) {
        box(1.15, 0.75, 0.08, '#0ea5e9', tx, 1.95, -D * 0.22 - 0.35, { emissive: '#38bdf8', ei: 0.9, rx: -0.12 });
        box(0.12, 0.45, 0.12, '#334155', tx, 1.5, -D * 0.22 - 0.35, { metal: 0.7 });
        chair(tx, -D * 0.22 - 1.35, 0, '#1e3a5f');
        prodBoxes.push({ x: tx + 0.85, y: 1.42, z: -D * 0.22, w: 0.55, h: 0.16, d: 0.7, c: '#f8fafc' });
        prodBoxes.push({ x: tx - 0.85, y: 1.4, z: -D * 0.22, w: 0.45, h: 0.12, d: 0.45, c: '#22c55e' });
      }
      // Waiting chairs + side desks with monitors (خدمة العملاء)
      for (let i = 0; i < 4; i++) chair(W * 0.5 - 1.6, -2.4 + i * 1.7, -Math.PI / 2, '#1e3a5f');
      propColliders.push({ x: W * 0.5 - 1.6, z: 0.15, hw: 0.45, hd: 3.2 });
      for (const dz2 of [-3.2, 0.6]) {
        box(1.5, 0.95, 2.6, '#0c2340', -W * 0.5 + 1.55, 0.64, dz2, { collide: true });
        box(0.08, 0.7, 1.05, '#0ea5e9', -W * 0.5 + 1.35, 1.62, dz2, { emissive: '#38bdf8', ei: 0.9 });
        chair(-W * 0.5 + 2.9, dz2, -Math.PI / 2, '#1e3a5f');
      }
      // Queue rope posts in front of the counter
      for (const qx of [-4.4, -1.5, 1.5, 4.4]) {
        cyl(0.3, 0.08, '#d4a64a', qx, 0.2, D * 0.08, { metal: 0.9 });
        cyl(0.05, 0.95, '#d4a64a', qx, 0.68, D * 0.08, { metal: 0.9 });
        ball(0.11, '#facc15', qx, 1.22, D * 0.08, '#f59e0b', 0.4);
      }
      for (const qx of [-2.95, 0, 2.95]) box(2.9, 0.09, 0.09, '#991b1b', qx, 1.08, D * 0.08, { rough: 0.85 });
      propColliders.push({ x: 0, z: D * 0.08, hw: 4.6, hd: 0.16 });
      // Wall clock, Arabic signs, plants, carpet runner to the counter
      const clock = cyl(0.85, 0.12, '#f8fafc', 5.8, 4.6, -D * 0.5 + 0.72, { rx: Math.PI / 2 });
      clock.scale.set(1, 1, 1);
      box(0.08, 0.6, 0.06, '#111827', 5.8, 4.85, -D * 0.5 + 0.82);
      box(0.5, 0.08, 0.06, '#111827', 6.02, 4.6, -D * 0.5 + 0.82);
      signPlane('بنك الرياض', 'خدمة العملاء', '#0c2340', '#d4a64a', 6.4, 1.55, -4.6, 4.7, -D * 0.5 + 0.75);
      signPlane('صراف آلي', '٢٤ ساعة', '#082f49', '#38bdf8', 3.6, 1.05, -W * 0.34 + 0.75, 3.3, D * 0.12 - 0.6);
      box(3.2, 0.07, D * 0.62, '#7a1f24', 0, 0.2, D * 0.12, { rough: 0.95 });
      plant(W * 0.5 - 1.1, D * 0.5 - 1.2, 1.2);
      plant(-W * 0.5 + 1.1, D * 0.5 - 1.2, 1.2);
      hangingLamp(-4.5, D * 0.18);
      hangingLamp(4.5, D * 0.18);
    } else if (biz.interiorTheme === 'grocery') {
      // SUPERMARKET (سوبرماركت الرياض): stocked gondola aisles you walk
      // between, fridges, produce crates, two checkouts, Arabic aisle signs.
      gondola(-7.6, -1.6, 8.4, 'حلويات وبسكويت', '#ec4899');
      gondola(-3.9, -1.6, 8.4, 'معلبات وأرز', '#f59e0b');
      gondola(3.9, -1.6, 8.4, 'ألبان وأجبان', '#38bdf8', ['#f8fafc', '#38bdf8', '#facc15', '#f472b6']);
      gondola(7.6, -1.6, 8.4, 'مشروبات وعصائر', '#22c55e');
      // Side wall shelves + back-wall fridges/freezers
      wallShelf(-W * 0.5 + 1.0, -1.6, 8.4, true);
      wallShelf(W * 0.5 - 1.0, -1.6, 8.4, true);
      fridge(-5.6, -D * 0.5 + 1.15, 6.4, 'ثلاجة الحليب');
      // Glowing milk carton you physically take (مهمة اخذ الحليب)
      box(0.55, 0.85, 0.55, '#f8fafc', -5.6, 1.55, -D * 0.5 + 2.05, { emissive: '#bae6fd', ei: 0.9, rough: 0.3 });
      box(0.57, 0.3, 0.57, '#0284c7', -5.6, 1.72, -D * 0.5 + 2.05, { emissive: '#38bdf8', ei: 0.7 });
      signPlane('حليب 🥛', 'اخذني', '#082f49', '#38bdf8', 2.0, 0.6, -5.6, 2.55, -D * 0.5 + 2.1);
      fridge(1.8, -D * 0.5 + 1.15, 6.4, 'مشروبات باردة');
      box(4.6, 1.15, 1.6, '#e0f2fe', 7.6, 0.72, -D * 0.5 + 1.6, { emissive: '#7dd3fc', ei: 0.4, rough: 0.25, collide: true }); // freezer chest
      signPlane('مجمدات', '', '#082f49', '#7dd3fc', 2.6, 0.6, 7.6, 1.85, -D * 0.5 + 2.45);
      for (let i = 0; i < 8; i++) {
        prodBoxes.push({ x: 5.9 + (i % 4) * 1.1, y: 1.42, z: -D * 0.5 + 1.35 + Math.floor(i / 4) * 0.6, w: 0.8, h: 0.26, d: 0.45, c: pick(['#f8fafc', '#fda4af', '#a5f3fc']) });
      }
      // Produce crates near the entrance + bread shelf
      produceCrate(-6.2, D * 0.36, '#f97316');
      produceCrate(-4.2, D * 0.36, '#ef4444');
      produceCrate(4.2, D * 0.36, '#84cc16');
      produceCrate(6.2, D * 0.36, '#facc15');
      signPlane('خضار وفواكه طازجة', '', '#052e16', '#4ade80', 4.6, 0.95, -5.2, 2.6, D * 0.36 + 0.4);
      signPlane('خضار وفواكه طازجة', '', '#052e16', '#4ade80', 4.6, 0.95, 5.2, 2.6, D * 0.36 + 0.4);
      // Two checkout counters flanking the central aisle + trolleys
      checkout(-5.4, D * 0.5 - 2.6, '#4ade80');
      checkout(5.4, D * 0.5 - 2.6, '#4ade80');
      for (const tx of [-8.6, 8.6]) {
        box(1.15, 0.75, 1.7, '#94a3b8', tx, 0.85, D * 0.5 - 2.2, { metal: 0.75, rough: 0.35, collide: true });
        box(1.25, 0.1, 0.18, '#dc2626', tx, 1.35, D * 0.5 - 3.05);
        for (const [wx, wz] of [[-0.45, -0.65], [0.45, -0.65], [-0.45, 0.65], [0.45, 0.65]] as const) {
          cyl(0.14, 0.1, '#27272a', tx + wx, 0.2, D * 0.5 - 2.2 + wz, { rz: Math.PI / 2 });
        }
        prodBoxes.push({ x: tx, y: 1.35, z: D * 0.5 - 2.2, w: 0.7, h: 0.4, d: 0.9, c: '#f59e0b' });
      }
      signPlane('سوبرماركت الرياض', 'كل شيء عندنا', '#052e16', '#4ade80', 7.2, 1.7, 0, 4.9, -D * 0.5 + 0.75);
      plant(-W * 0.5 + 1.1, D * 0.5 - 1.2);
      plant(W * 0.5 - 1.1, D * 0.5 - 1.2);
    } else if (biz.interiorTheme === 'pharmacy') {
      // PHARMACY (صيدلية كير بلس): medicine gondolas, back-wall shelves,
      // glowing green cross, counter, waiting chairs, small fridge.
      const MEDS = ['#f8fafc', '#bbf7d0', '#bfdbfe', '#fde68a', '#fecdd3', '#e2e8f0'];
      gondola(-3.4, -1.4, 7.6, 'أدوية وفيتامينات', '#34d399', MEDS);
      gondola(3.4, -1.4, 7.6, 'عناية بالبشرة', '#38bdf8', MEDS);
      wallShelf(-W * 0.5 + 1.0, -1.4, 7.6, true, MEDS);
      wallShelf(W * 0.5 - 1.0, -1.4, 7.6, true, MEDS);
      wallShelf(-3.6, -D * 0.5 + 0.95, 7.5, false, MEDS);
      fridge(4.6, -D * 0.5 + 1.15, 4.6, 'أدوية باردة');
      // Glowing green cross on the back wall
      box(0.65, 2.1, 0.18, '#22c55e', 0.2, 4.35, -D * 0.5 + 0.72, { emissive: '#22c55e', ei: 1.6 });
      box(2.1, 0.65, 0.18, '#22c55e', 0.2, 4.35, -D * 0.5 + 0.72, { emissive: '#22c55e', ei: 1.6 });
      signPlane('صيدلية كير بلس', 'مفتوحة ٢٤ ساعة', '#052e22', '#34d399', 6.0, 1.45, -4.4, 4.55, -D * 0.5 + 0.75);
      checkout(4.6, D * 0.5 - 2.5, '#34d399');
      for (let i = 0; i < 3; i++) chair(-5.6 + i * 1.7, D * 0.5 - 2.4, Math.PI, '#0f766e');
      propColliders.push({ x: -3.9, z: D * 0.5 - 2.4, hw: 2.4, hd: 0.45 });
      plant(-W * 0.5 + 1.1, D * 0.5 - 1.2);
      hangingLamp(-3.4, D * 0.12);
      hangingLamp(3.4, D * 0.12);
    }

    // Flush instanced products (one draw call per shape for the whole shop)
    const flush = (items: PBox[], geo: THREE.BufferGeometry) => {
      if (!items.length) return;
      const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.05 }), items.length);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const col = new THREE.Color();
      items.forEach((p, i) => {
        m4.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.w, p.h, p.d));
        inst.setMatrixAt(i, m4);
        inst.setColorAt(i, col.set(p.c));
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      g.add(inst);
    };
    flush(prodBoxes, new THREE.BoxGeometry(1, 1, 1));
    flush(prodCyls, new THREE.CylinderGeometry(0.5, 0.5, 1, 14));
    flush(prodBalls, new THREE.SphereGeometry(0.5, 14, 10));

    // Add outer perimeter wall colliders leaving doorway open so player can walk right in!
    const cos = Math.cos(biz.rotation);
    const sin = Math.sin(biz.rotation);
    const toWorld = (lx: number, lz: number) => ({
      x: biz.x + lx * cos + lz * sin,
      z: biz.z - lx * sin + lz * cos,
    });
    const backPt = toWorld(0, -D * 0.5 + 0.4);
    const side1Pt = toWorld(-W * 0.5 + 0.4, 0);
    const side2Pt = toWorld(W * 0.5 - 0.4, 0);
    // Conservative colliders aligned with world axes for clean sliding
    const isFlippedZ = Math.abs(Math.sin(biz.rotation)) < 0.5;
    if (isFlippedZ) {
      collidersBox.push({ minX: backPt.x - W * 0.5, maxX: backPt.x + W * 0.5, minZ: backPt.z - 0.6, maxZ: backPt.z + 0.6, maxY: H, isBuilding: true });
      collidersBox.push({ minX: side1Pt.x - 0.6, maxX: side1Pt.x + 0.6, minZ: side1Pt.z - D * 0.5, maxZ: side1Pt.z + D * 0.5, maxY: H, isBuilding: true });
      collidersBox.push({ minX: side2Pt.x - 0.6, maxX: side2Pt.x + 0.6, minZ: side2Pt.z - D * 0.5, maxZ: side2Pt.z + D * 0.5, maxY: H, isBuilding: true });
    } else {
      collidersBox.push({ minX: backPt.x - 0.6, maxX: backPt.x + 0.6, minZ: backPt.z - W * 0.5, maxZ: backPt.z + W * 0.5, maxY: H, isBuilding: true });
      collidersBox.push({ minX: side1Pt.x - D * 0.5, maxX: side1Pt.x + D * 0.5, minZ: side1Pt.z - 0.6, maxZ: side1Pt.z + 0.6, maxY: H, isBuilding: true });
      collidersBox.push({ minX: side2Pt.x - D * 0.5, maxX: side2Pt.x + D * 0.5, minZ: side2Pt.z - 0.6, maxZ: side2Pt.z + 0.6, maxY: H, isBuilding: true });
    }
    // FRONT wall colliders (were missing — cars/people walked through the
    // front wall anywhere). Two segments leave only the doorway open.
    const segLen = (W - 4.0) * 0.5;
    for (const sgn of [-1, 1]) {
      const c = toWorld(sgn * (2.0 + segLen * 0.5), D * 0.5 - 0.4);
      if (isFlippedZ) {
        collidersBox.push({ minX: c.x - segLen * 0.5, maxX: c.x + segLen * 0.5, minZ: c.z - 0.6, maxZ: c.z + 0.6, maxY: H, isBuilding: true });
      } else {
        collidersBox.push({ minX: c.x - 0.6, maxX: c.x + 0.6, minZ: c.z - segLen * 0.5, maxZ: c.z + segLen * 0.5, maxY: H, isBuilding: true });
      }
    }
    // Interior prop colliders (shelves/counters/tables): player walks
    // BETWEEN aisles, never through the furniture.
    for (const p of propColliders) {
      const c = toWorld(p.x, p.z);
      const hw = isFlippedZ ? p.hw : p.hd;
      const hd = isFlippedZ ? p.hd : p.hw;
      collidersBox.push({ minX: c.x - hw, maxX: c.x + hw, minZ: c.z - hd, maxZ: c.z + hd, maxY: 2.6, isBuilding: true });
    }
    // VEHICLE-ONLY full footprint: the player walks in through the door,
    // but a car can NEVER enter the building.
    const rot90v = Math.abs(Math.sin(biz.rotation)) > 0.5;
    const vhw = rot90v ? D * 0.5 : W * 0.5;
    const vhd = rot90v ? W * 0.5 : D * 0.5;
    collidersBox.push({ minX: biz.x - vhw, maxX: biz.x + vhw, minZ: biz.z - vhd, maxZ: biz.z + vhd, maxY: H, isBuilding: true, vehicleOnly: true });
  } else {
    // Exterior retail storefront with illuminated window facade
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), wallMat);
    body.position.y = H * 0.5;
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = true;
    g.add(body);
    // Luxury gold band + dark marble plinth (matches walk-in shops)
    const goldBand2 = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.3, 0.42, 0.3),
      new THREE.MeshStandardMaterial({ color: '#e8b85c', emissive: '#7a5210', emissiveIntensity: 0.45, metalness: 0.95, roughness: 0.18 })
    );
    goldBand2.position.set(0, H - 0.7, D * 0.5 + 0.1);
    const plinth2 = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.4, 0.9, 0.35),
      new THREE.MeshStandardMaterial({ color: '#141a26', roughness: 0.3, metalness: 0.5 })
    );
    plinth2.position.set(0, 0.45, D * 0.5 + 0.08);
    g.add(goldBand2, plinth2);

    const winMat = new THREE.MeshStandardMaterial({
      color: '#1b2c44',
      emissive: biz.signAccent,
      emissiveIntensity: 0.14,
      metalness: 0.65,
      roughness: 0.18,
    });
    nightMats.push({ mat: winMat, day: 0.1, night: 0.72 });
    const win = new THREE.Mesh(new THREE.BoxGeometry(W * 0.76, H * 0.52, 0.2), winMat);
    win.position.set(0, H * 0.34, D * 0.5 + 0.08);
    g.add(win);

    // Axis-aligned collision box
    const rot90 = Math.abs(Math.sin(biz.rotation)) > 0.5;
    const hw = rot90 ? D * 0.5 : W * 0.5;
    const hd = rot90 ? W * 0.5 : D * 0.5;
    collidersBox.push({ minX: biz.x - hw, maxX: biz.x + hw, minZ: biz.z - hd, maxZ: biz.z + hd, maxY: H, isBuilding: true });
  }

  // Glowing Door Pivot (hinged at doorway side!)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-1.6, 0, biz.category === 'gas_station' ? 0 : D * 0.5 - 0.15);
  if (biz.category !== 'gas_station') {
    const doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 3.4, 0.18),
      new THREE.MeshPhysicalMaterial({
        color: '#253954',
        emissive: biz.signAccent,
        emissiveIntensity: 0.12,
        transparent: true,
        opacity: 0.75,
        metalness: 0.3,
        roughness: 0.15,
      })
    );
    doorMesh.position.set(1.6, 1.75, 0);
    doorPivot.add(doorMesh);
  }
  g.add(doorPivot);

  // Glowing Business Sign above entrance
  const signTex =
    biz.id === 'page_shawarma'
      ? textures.shawarmaMarquee
      : biz.id === 'careplus_pharmacy'
      ? textures.pharmacySign
      : createSignTexture(biz.name, biz.tagline, biz.signColor, biz.signAccent);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: '#ffffff',
    emissiveMap: signTex,
    emissiveIntensity: biz.id === 'page_shawarma' || biz.id === 'careplus_pharmacy' ? 0.85 : 0.45,
    roughness: 0.25,
  });
  nightMats.push({
    mat: signMat,
    day: biz.id === 'page_shawarma' ? 0.55 : 0.35,
    night: biz.id === 'page_shawarma' || biz.id === 'careplus_pharmacy' ? 1.85 : 1.45,
  });
  const signW = biz.id === 'page_shawarma' ? W * 1.02 : Math.min(W * 0.92, 13.5);
  const signH = biz.id === 'page_shawarma' ? 4.2 : 2.9;
  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.42), signMat);
  signMesh.position.set(0, H + (biz.id === 'page_shawarma' ? 1.45 : 1.35), D * 0.5 - 0.05);
  g.add(signMesh);

  // Polished modern architectural storefront: illuminated awning, accent roof trim & framed doorway!
  if (biz.category !== 'gas_station') {
    const accentTrimMat = new THREE.MeshStandardMaterial({
      color: biz.signAccent,
      emissive: biz.signAccent,
      emissiveIntensity: 0.42,
      roughness: 0.28,
      metalness: 0.35,
    });
    nightMats.push({ mat: accentTrimMat, day: 0.22, night: 0.95 });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(Math.min(W * 0.94, W - 0.6), 0.38, 2.2), accentTrimMat);
    awning.position.set(0, 4.35, D * 0.5 + 0.95);
    const roofBand = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.35, D + 0.4), accentTrimMat);
    roofBand.position.set(0, H + 0.12, 0);
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.8, 0.36), accentTrimMat);
    frameL.position.set(-1.78, 1.9, D * 0.5 + 0.08);
    const frameR = frameL.clone();
    frameR.position.x = 1.78;
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.28, 0.36), accentTrimMat);
    frameTop.position.set(0, 3.76, D * 0.5 + 0.08);
    g.add(awning, roofBand, frameL, frameR, frameTop);
  }

  scene.add(g);

  // Calculate world door position
  const cos = Math.cos(biz.rotation);
  const sin = Math.sin(biz.rotation);
  const doorLocalZ = biz.category === 'gas_station' ? 0 : D * 0.5 + 1.2;
  const worldPos = new THREE.Vector3(biz.x + doorLocalZ * sin, 0, biz.z + doorLocalZ * cos);

  return {
    business: biz,
    pivot: doorPivot,
    openAmount: 0,
    targetOpen: 0,
    worldPos,
    interiorCenter: biz.hasInterior ? new THREE.Vector3(biz.x, 0, biz.z) : undefined,
    interiorRadius: biz.hasInterior ? Math.min(W, D) * 0.42 : undefined,
  };
}

function populateDistrictBuildings(
  scene: THREE.Scene,
  glassMat: THREE.MeshStandardMaterial,
  najdiMat: THREE.MeshStandardMaterial,
  collidersBox: ColliderBox[],
  isSoftwareGl: boolean
): void {
  const blockCenters: Array<{ x: number; z: number; hMin: number; hMax: number; modern: boolean }> = [
    // Inner luxury ring skyscrapers & residential towers
    { x: -95, z: -245, hMin: 42, hMax: 88, modern: true },
    { x: -45, z: -250, hMin: 36, hMax: 72, modern: true },
    { x: 52, z: -245, hMin: 38, hMax: 78, modern: true },
    { x: 108, z: -250, hMin: 30, hMax: 60, modern: true },
    { x: -420, z: -250, hMin: 26, hMax: 52, modern: true },
    { x: -420, z: -85, hMin: 20, hMax: 44, modern: true },
    { x: -420, z: 85, hMin: 16, hMax: 34, modern: false },
    { x: -420, z: 250, hMin: 10, hMax: 22, modern: false },
    { x: 420, z: -250, hMin: 28, hMax: 62, modern: true },
    { x: 420, z: -85, hMin: 24, hMax: 48, modern: true },
    { x: 420, z: 85, hMin: 12, hMax: 26, modern: false },
    { x: 420, z: 250, hMin: 10, hMax: 20, modern: false },
    { x: -250, z: -420, hMin: 30, hMax: 64, modern: true },
    { x: -85, z: -420, hMin: 26, hMax: 56, modern: true },
    { x: 85, z: -420, hMin: 28, hMax: 60, modern: true },
    { x: 250, z: -420, hMin: 24, hMax: 48, modern: true },
    { x: -250, z: 420, hMin: 10, hMax: 22, modern: false },
    { x: -85, z: 420, hMin: 10, hMax: 22, modern: false },
    { x: 85, z: 420, hMin: 10, hMax: 20, modern: false },
    { x: 250, z: 420, hMin: 12, hMax: 24, modern: false },
    // New outer districts on the enlarged map (beyond the ±520 boulevards)
    { x: -612, z: -250, hMin: 24, hMax: 58, modern: true },
    { x: -612, z: 250, hMin: 14, hMax: 30, modern: false },
    { x: 612, z: -250, hMin: 26, hMax: 62, modern: true },
    { x: 612, z: 250, hMin: 14, hMax: 32, modern: true },
    { x: -250, z: -612, hMin: 24, hMax: 56, modern: true },
    { x: 250, z: -612, hMin: 26, hMax: 60, modern: true },
    { x: -250, z: 612, hMin: 12, hMax: 26, modern: false },
    { x: 250, z: 612, hMin: 14, hMax: 30, modern: true },
    { x: -612, z: 0, hMin: 18, hMax: 40, modern: true },
    { x: 612, z: 0, hMin: 18, hMax: 42, modern: true },
    { x: 0, z: -612, hMin: 20, hMax: 46, modern: true },
    { x: 0, z: 612, hMin: 16, hMax: 36, modern: false },
    // v30 grand-ring districts (beyond the ±760 ring road)
    { x: 832, z: -250, hMin: 26, hMax: 64, modern: true },
    { x: 832, z: 250, hMin: 16, hMax: 36, modern: true },
    { x: -832, z: -250, hMin: 24, hMax: 56, modern: true },
    { x: -832, z: 250, hMin: 14, hMax: 32, modern: false },
    { x: -250, z: -832, hMin: 26, hMax: 62, modern: true },
    { x: 250, z: -832, hMin: 28, hMax: 66, modern: true },
    { x: -250, z: 832, hMin: 14, hMax: 30, modern: false },
    { x: 250, z: 832, hMin: 16, hMax: 34, modern: true },
    { x: 832, z: 612, hMin: 18, hMax: 42, modern: true },
    { x: -832, z: -612, hMin: 20, hMax: 48, modern: true },
    { x: 612, z: -832, hMin: 24, hMax: 58, modern: true },
    { x: -612, z: 832, hMin: 14, hMax: 30, modern: false },
  ];

  // Deterministic pseudo-random helper so skyline stays balanced every load
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Shared lit-window facade texture (some windows warm-lit, Saudi towers)
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 256; winCanvas.height = 512;
  const wctx = winCanvas.getContext('2d')!;
  const facadeGrad = wctx.createLinearGradient(0, 0, 256, 512);
  facadeGrad.addColorStop(0, '#22364e'); facadeGrad.addColorStop(0.45, '#101c2c'); facadeGrad.addColorStop(1, '#0a141f');
  wctx.fillStyle = facadeGrad; wctx.fillRect(0, 0, 256, 512);
  // diagonal sky reflection sheen, like real curtain-wall glass
  wctx.fillStyle = 'rgba(160,210,255,0.13)';
  wctx.beginPath(); wctx.moveTo(0, 512); wctx.lineTo(150, 0); wctx.lineTo(256, 0); wctx.lineTo(110, 512); wctx.closePath(); wctx.fill();
  let wseed = 4242;
  const wrand = () => { wseed = (wseed * 16807) % 2147483647; return (wseed - 1) / 2147483646; };
  for (let fy = 0; fy < 24; fy++) {
    // floor slab shadow line
    wctx.fillStyle = 'rgba(0,0,0,0.45)'; wctx.fillRect(0, fy * 21 + 18, 256, 3);
    for (let fx = 0; fx < 8; fx++) {
      const lit = wrand() > 0.5;
      const wx = 8 + fx * 31; const wy = 5 + fy * 21;
      // mullion frame + glass pane with top-light gradient + sill
      wctx.fillStyle = '#05090f'; wctx.fillRect(wx - 2, wy - 2, 26, 17);
      const pane = wctx.createLinearGradient(wx, wy, wx, wy + 13);
      if (lit) { pane.addColorStop(0, wrand() > 0.5 ? '#ffe6a8' : '#d8f1ff'); pane.addColorStop(1, wrand() > 0.5 ? '#c98f2e' : '#5d8fb8'); }
      else { pane.addColorStop(0, '#3d5a78'); pane.addColorStop(0.5, '#1d2f47'); pane.addColorStop(1, '#0e1a29'); }
      wctx.fillStyle = pane; wctx.fillRect(wx, wy, 22, 13);
      wctx.fillStyle = 'rgba(255,255,255,0.35)'; wctx.fillRect(wx, wy, 22, 2);
      if (wrand() > 0.72) { wctx.fillStyle = 'rgba(10,14,20,0.55)'; wctx.fillRect(wx + 11, wy, 11, 13); } // blind half-down
    }
  }
  const winTex = new THREE.CanvasTexture(winCanvas);
  const winFacadeMat = new THREE.MeshStandardMaterial({
    map: winTex, emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: 0.85, roughness: 0.22, metalness: 0.55,
  });
  const winPlaneGeo = new THREE.PlaneGeometry(1, 1);
  const acMat = new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.8 });

  for (const blk of blockCenters) {
    const count = 3;
    for (let i = 0; i < count; i++) {
      const ox = (i - 1) * 28 + (rand() - 0.5) * 8;
      const oz = (rand() - 0.5) * 34;
      const w = 16 + rand() * 14;
      const d = 16 + rand() * 14;
      const h = blk.hMin + rand() * (blk.hMax - blk.hMin);
      const px = blk.x + ox;
      const pz = blk.z + oz;
      // AUDIT: a tower footprint may never intrude into road lanes.
      if (
        isOnRoadSurface(px - w / 2, pz - d / 2, 1) || isOnRoadSurface(px + w / 2, pz - d / 2, 1) ||
        isOnRoadSurface(px - w / 2, pz + d / 2, 1) || isOnRoadSurface(px + w / 2, pz + d / 2, 1) ||
        isOnRoadSurface(px, pz, Math.max(w, d) / 2)
      ) continue;

      const mat = blk.modern ? glassMat : najdiMat;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(px, h * 0.5, pz);
      mesh.castShadow = !isSoftwareGl && h < 50;
      mesh.receiveShadow = true;
      scene.add(mesh);

      // Rooftop mechanical crown / Najdi parapet
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.72, 2.2, d * 0.72),
        new THREE.MeshStandardMaterial({ color: blk.modern ? '#c89b3c' : '#c69f73', emissive: blk.modern ? '#6b4a08' : '#000000', emissiveIntensity: 0.4, metalness: blk.modern ? 0.9 : 0.05, roughness: 0.28 })
      );
      crown.position.set(px, h + 1.1, pz);
      scene.add(crown);

      // v30 realism: stone podium, entrance canopy and warm lobby glow so
      // towers meet the sidewalk like real buildings, not floating boxes.
      const podium = new THREE.Mesh(
        new THREE.BoxGeometry(w + 2.4, 3.2, d + 2.4),
        new THREE.MeshStandardMaterial({ color: blk.modern ? '#2b3442' : '#a9855e', roughness: 0.55, metalness: blk.modern ? 0.35 : 0.05 })
      );
      podium.position.set(px, 1.6, pz);
      podium.receiveShadow = true;
      scene.add(podium);
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(w * 0.55, 12), 0.35, 3.4),
        new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.3, metalness: 0.7, emissive: '#f5b921', emissiveIntensity: 0.18 })
      );
      canopy.position.set(px, 3.6, pz + d / 2 + 1.7);
      scene.add(canopy);
      const lobby = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(w * 0.5, 10), 2.9),
        new THREE.MeshStandardMaterial({ color: '#ffd98a', emissive: '#ffb84d', emissiveIntensity: 0.85, roughness: 0.2 })
      );
      lobby.position.set(px, 1.55, pz + d / 2 + 1.22);
      scene.add(lobby);

      // Lit window facades on all four sides
      const faces: Array<[number, number, number, number]> = [
        [px, pz + d * 0.5 + 0.06, 0, w], [px, pz - d * 0.5 - 0.06, Math.PI, w],
        [px + w * 0.5 + 0.06, pz, Math.PI / 2, d], [px - w * 0.5 - 0.06, pz, -Math.PI / 2, d],
      ];
      for (const [fx, fz, ry, fw] of faces) {
        const fp = new THREE.Mesh(winPlaneGeo, winFacadeMat);
        fp.position.set(fx, h * 0.52, fz);
        fp.rotation.y = ry;
        fp.scale.set(fw * 0.86, h * 0.88, 1);
        scene.add(fp);
      }
      // Rooftop AC units + water tank (Saudi rooftops)
      for (let a = 0; a < 2; a++) {
        const ac = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 2.2), acMat);
        ac.position.set(px + (rand() - 0.5) * w * 0.5, h + 0.7, pz + (rand() - 0.5) * d * 0.5);
        scene.add(ac);
      }
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.4, 10), acMat);
      tank.position.set(px + (rand() - 0.5) * w * 0.4, h + 1.2, pz + (rand() - 0.5) * d * 0.4);
      scene.add(tank);

      collidersBox.push({ minX: px - (w + 2.4) * 0.5, maxX: px + (w + 2.4) * 0.5, minZ: pz - (d + 2.4) * 0.5, maxZ: pz + (d + 2.4) * 0.5, maxY: h + 2, isBuilding: true });
    }
  }
}

function populatePalms(
  scene: THREE.Scene,
  collidersCircle: ColliderCircle[],
  isSoftwareGl: boolean
): void {
  const palmSpots: Array<{ x: number; z: number; s: number }> = [];

  // Line King Fahd Highway & Tahlia Street with iconic Riyadh date palms!
  for (let z = -860; z <= 860; z += 36) {
    if (Math.abs(z) < 28 || Math.abs(Math.abs(z) - 160) < 22 || Math.abs(Math.abs(z) - 340) < 38 || Math.abs(Math.abs(z) - 520) < 38) continue;
    palmSpots.push({ x: -20.5, z, s: 0.9 + (Math.abs(z) % 5) * 0.05 });
    palmSpots.push({ x: 20.5, z, s: 0.95 + (Math.abs(z) % 4) * 0.05 });
  }
  for (let x = -860; x <= 860; x += 42) {
    if (Math.abs(x) < 32 || Math.abs(Math.abs(x) - 160) < 22 || Math.abs(Math.abs(x) - 340) < 38 || Math.abs(Math.abs(x) - 520) < 38) continue;
    palmSpots.push({ x, z: -18.5, s: 0.92 });
    palmSpots.push({ x, z: 18.5, s: 0.98 });
  }
  // Park palm clusters
  for (const pk of PARKS) {
    palmSpots.push({ x: pk.x - pk.w * 0.3, z: pk.z - pk.d * 0.3, s: 1.1 });
    palmSpots.push({ x: pk.x + pk.w * 0.3, z: pk.z - pk.d * 0.3, s: 1.05 });
    palmSpots.push({ x: pk.x - pk.w * 0.3, z: pk.z + pk.d * 0.3, s: 1.15 });
    palmSpots.push({ x: pk.x + pk.w * 0.3, z: pk.z + pk.d * 0.3, s: 0.95 });
  }

  // AUDIT: no palm may sit in a road lane — drop any spot on asphalt.
  for (let i = palmSpots.length - 1; i >= 0; i--) {
    if (isOnRoadSurface(palmSpots[i].x, palmSpots[i].z, 1.4)) palmSpots.splice(i, 1);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 7.2, 7);
  trunkGeo.translate(0, 3.6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.92 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmSpots.length);
  trunks.castShadow = !isSoftwareGl;

  const crownGeo = new THREE.ConeGeometry(2.8, 2.2, 7);
  crownGeo.rotateX(Math.PI);
  crownGeo.translate(0, 7.6, 0);
  const crownMat = new THREE.MeshStandardMaterial({ color: '#2f6e34', roughness: 0.8 });
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, palmSpots.length);

  const upperGeo = new THREE.ConeGeometry(2.1, 1.8, 7);
  upperGeo.translate(0, 8.2, 0);
  const uppers = new THREE.InstancedMesh(upperGeo, new THREE.MeshStandardMaterial({ color: '#428740', roughness: 0.78 }), palmSpots.length);

  const dummy = new THREE.Object3D();
  const colorVar = new THREE.Color();

  palmSpots.forEach((p, idx) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, idx * 1.1, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    crowns.setMatrixAt(idx, dummy.matrix);
    uppers.setMatrixAt(idx, dummy.matrix);

    colorVar.setHSL(0.32 + ((idx % 5) - 2) * 0.015, 0.42, 0.32 + (idx % 3) * 0.04);
    crowns.setColorAt(idx, colorVar);

    collidersCircle.push({ x: p.x, z: p.z, r: 0.65, maxY: 7 });
  });

  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  uppers.computeBoundingSphere();
  scene.add(trunks, crowns, uppers);
}

function populateStreetlights(scene: THREE.Scene, bulbMat: THREE.MeshStandardMaterial): void {
  const lampPositions: Array<{ x: number; z: number; rotY: number }> = [];
  for (let z = -860; z <= 860; z += 48) {
    if (Math.abs(z) < 28 || Math.abs(Math.abs(z) - 340) < 38 || Math.abs(Math.abs(z) - 520) < 38) continue;
    lampPositions.push({ x: -18.5, z, rotY: 0 });
    lampPositions.push({ x: 18.5, z, rotY: Math.PI });
  }
  for (let x = -860; x <= 860; x += 56) {
    if (Math.abs(x) < 28 || Math.abs(Math.abs(x) - 340) < 38 || Math.abs(Math.abs(x) - 520) < 38) continue;
    lampPositions.push({ x, z: -16.2, rotY: -Math.PI / 2 });
    lampPositions.push({ x, z: 16.2, rotY: Math.PI / 2 });
  }

  for (let i = lampPositions.length - 1; i >= 0; i--) {
    if (isOnRoadSurface(lampPositions[i].x, lampPositions[i].z, 0.9)) lampPositions.splice(i, 1);
  }
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 8.2, 6);
  poleGeo.translate(0, 4.1, 0);
  const armGeo = new THREE.BoxGeometry(2.2, 0.12, 0.14);
  armGeo.translate(1.0, 8.15, 0);
  const bulbGeo = new THREE.BoxGeometry(0.65, 0.18, 0.35);
  bulbGeo.translate(1.85, 8.0, 0);

  const poleMat = new THREE.MeshStandardMaterial({ color: '#3a4250', metalness: 0.72, roughness: 0.38 });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);
  const arms = new THREE.InstancedMesh(armGeo, poleMat, lampPositions.length);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);

  const dummy = new THREE.Object3D();
  lampPositions.forEach((p, idx) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    poles.setMatrixAt(idx, dummy.matrix);
    arms.setMatrixAt(idx, dummy.matrix);
    bulbs.setMatrixAt(idx, dummy.matrix);
  });

  poles.computeBoundingSphere();
  arms.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  scene.add(poles, arms, bulbs);
}

/**
 * Saudi heritage landmarks in the empty corners and mid blocks:
 * جبل الفيل (Elephant Rock arch), العلا (AlUla sandstone mesas + Hegra
 * tomb facade), الدرعية (Diriyah Najdi mud-brick old town), a Najdi fort
 * oasis, and Najdi houses with white triangular crenellations filling
 * empty blocks. Low-poly shared geometry/materials + instanced trim and
 * palms for iPhone performance. All solid objects get colliders.
 */
function populateSaudiHeritage(
  scene: THREE.Scene,
  najdiMat: THREE.MeshStandardMaterial,
  collidersBox: ColliderBox[],
  collidersCircle: ColliderCircle[],
  isSoftwareGl: boolean
): void {
  const rockMat = new THREE.MeshStandardMaterial({ color: '#c08352', roughness: 0.96, flatShading: true });
  const rockMat2 = new THREE.MeshStandardMaterial({ color: '#a96f42', roughness: 0.97, flatShading: true });
  const rockMat3 = new THREE.MeshStandardMaterial({ color: '#d29a66', roughness: 0.95, flatShading: true });
  const mudMat = new THREE.MeshStandardMaterial({ color: '#b98a5e', roughness: 0.92 });
  const mudDarkMat = new THREE.MeshStandardMaterial({ color: '#9a7148', roughness: 0.94 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f5efe2', roughness: 0.8 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#241a10', roughness: 0.95 });
  const sandMat = new THREE.MeshStandardMaterial({ color: '#dcb27e', roughness: 0.97 });

  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const mesaGeo = new THREE.CylinderGeometry(0.72, 1, 1, 7);
  mesaGeo.translate(0, 0.5, 0);

  // Instanced white Najdi triangles + palms collected across all sites
  const triangleXforms: Array<{ x: number; y: number; z: number; s: number }> = [];
  const palmSpots: Array<{ x: number; z: number; s: number }> = [];

  const addRock = (x: number, z: number, sx: number, sy: number, sz: number, mat = rockMat, rotY = 0) => {
    const m = new THREE.Mesh(rockGeo, mat);
    m.position.set(x, sy * 0.55, z);
    m.scale.set(sx, sy, sz);
    m.rotation.y = rotY;
    m.castShadow = !isSoftwareGl;
    m.receiveShadow = true;
    scene.add(m);
    collidersCircle.push({ x, z, r: Math.max(sx, sz) * 0.82, maxY: sy * 1.6 });
    return m;
  };

  const addMesa = (x: number, z: number, r: number, h: number, mat = rockMat) => {
    const m = new THREE.Mesh(mesaGeo, mat);
    m.position.set(x, 0, z);
    m.scale.set(r, h, r * (0.8 + ((x * 7 + z * 13) % 10) / 25));
    m.rotation.y = (x + z) * 0.37;
    m.castShadow = !isSoftwareGl;
    m.receiveShadow = true;
    scene.add(m);
    // Flat cap rock
    const cap = new THREE.Mesh(rockGeo, rockMat3);
    cap.position.set(x, h + r * 0.08, z);
    cap.scale.set(r * 0.78, r * 0.22, r * 0.66);
    scene.add(cap);
    collidersCircle.push({ x, z, r: r * 0.92, maxY: h + 4 });
  };

  const addSign = (x: number, z: number, title: string, subtitle: string, rotY: number) => {
    const tex = createSignTexture(title, subtitle, '#3a2413', '#e8b45a');
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(17, 5.2, 0.5),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })
    );
    board.position.set(x, 6.4, z);
    board.rotation.y = rotY;
    const postMat = new THREE.MeshStandardMaterial({ color: '#4a3420', roughness: 0.85 });
    for (const off of [-6.5, 6.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 6.4, 7), postMat);
      post.position.set(x + Math.cos(rotY) * off, 3.2, z - Math.sin(rotY) * off);
      scene.add(post);
      collidersCircle.push({ x: post.position.x, z: post.position.z, r: 0.55, maxY: 7 });
    }
    scene.add(board);
  };

  const addSandDisc = (x: number, z: number, r: number) => {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 28), sandMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, 0.03, z);
    disc.receiveShadow = true;
    scene.add(disc);
  };

  /** Najdi mud-brick house: tapered walls, white triangle crenellations, tiny windows, wooden door. Axis-aligned (rotY 0 or PI/2 swaps w/d). */
  const addNajdiHouse = (x: number, z: number, w: number, d: number, h: number, swap = false) => {
    const W = swap ? d : w;
    const D = swap ? w : d;
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, h, D), Math.random() > 0.5 ? najdiMat : mudMat);
    body.position.set(x, h / 2, z);
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = true;
    scene.add(body);
    // Roof parapet
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 0.7, D + 0.5), mudDarkMat);
    parapet.position.set(x, h + 0.3, z);
    scene.add(parapet);
    // White triangles along both long roof edges
    const n = Math.max(3, Math.floor(W / 2.4));
    for (let i = 0; i < n; i++) {
      const tx = x - W / 2 + ((i + 0.5) / n) * W;
      triangleXforms.push({ x: tx, y: h + 1.05, z: z - D / 2 - 0.1, s: 1 });
      triangleXforms.push({ x: tx, y: h + 1.05, z: z + D / 2 + 0.1, s: 1 });
    }
    // Door + small windows on the south face
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.1, 0.24), darkMat);
    door.position.set(x, 1.55, z + D / 2 + 0.1);
    scene.add(door);
    const winGeo = new THREE.BoxGeometry(0.85, 1.15, 0.2);
    for (const off of [-W * 0.3, W * 0.3]) {
      const win = new THREE.Mesh(winGeo, darkMat);
      win.position.set(x + off, h * 0.68, z + D / 2 + 0.1);
      scene.add(win);
      const win2 = new THREE.Mesh(winGeo, darkMat);
      win2.position.set(x + off, h * 0.68, z - D / 2 - 0.1);
      scene.add(win2);
    }
    collidersBox.push({ minX: x - W / 2, maxX: x + W / 2, minZ: z - D / 2, maxZ: z + D / 2, maxY: h + 1.6, isBuilding: true });
  };

  const addWatchtower = (x: number, z: number, h: number) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.9, h, 4), mudMat);
    tower.position.set(x, h / 2, z);
    tower.rotation.y = Math.PI / 4;
    tower.castShadow = !isSoftwareGl;
    scene.add(tower);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.1, 6.4), mudDarkMat);
    crown.position.set(x, h + 0.5, z);
    scene.add(crown);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      triangleXforms.push({ x: x + Math.cos(a) * 2.9, y: h + 1.6, z: z + Math.sin(a) * 2.9, s: 1.5 });
    }
    collidersCircle.push({ x, z, r: 4.1, maxY: h + 2.4 });
  };

  // ============ 1) جبل الفيل — Elephant Rock (NW corner) ============
  {
    const cx = -432;
    const cz = -432;
    addSandDisc(cx, cz, 78);
    // Body: two massive rock pillars + top slab forming the arch opening
    addRock(cx - 17, cz, 15, 21, 17, rockMat, 0.4);
    addRock(cx + 18, cz - 2, 14, 19, 16, rockMat2, 1.1);
    const slab = new THREE.Mesh(rockGeo, rockMat3);
    slab.position.set(cx, 27, cz - 1);
    slab.scale.set(34, 11, 18);
    slab.rotation.y = 0.15;
    slab.castShadow = !isSoftwareGl;
    scene.add(slab);
    // Head bump on top
    addRock(cx - 22, cz - 4, 10, 9, 11, rockMat3, 0.8).position.y = 33;
    // Trunk: curved tube sweeping down from the head to the ground
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx - 27, 30, cz + 6),
      new THREE.Vector3(cx - 36, 21, cz + 11),
      new THREE.Vector3(cx - 39, 11, cz + 14),
      new THREE.Vector3(cx - 37, 2.5, cz + 17),
    ]);
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 14, 3.4, 7), rockMat2);
    trunk.castShadow = !isSoftwareGl;
    scene.add(trunk);
    collidersCircle.push({ x: cx - 38, z: cz + 13, r: 4.2, maxY: 22 });
    collidersCircle.push({ x: cx - 34, z: cz + 9, r: 4.2, maxY: 28 });
    // Scattered AlUla boulders around it
    addRock(cx + 42, cz + 26, 8, 7, 9, rockMat2, 2.0);
    addRock(cx - 44, cz - 30, 9, 8, 8, rockMat, 0.7);
    addRock(cx + 30, cz - 38, 7, 10, 7, rockMat3, 1.6);
    addMesa(cx + 55, cz - 18, 13, 30, rockMat2);
    addSign(cx + 34, cz + 44, 'جبل الفيل', 'ELEPHANT ROCK · ALULA', Math.PI / 4);
    palmSpots.push({ x: cx + 26, z: cz + 34, s: 1.05 }, { x: cx - 30, z: cz + 36, s: 0.95 });
  }

  // ============ 2) العلا — AlUla mesas + Hegra facade (NE corner) ============
  {
    const cx = 432;
    const cz = -432;
    addSandDisc(cx, cz, 80);
    addMesa(cx - 42, cz - 30, 17, 38, rockMat);
    addMesa(cx + 40, cz - 36, 15, 32, rockMat2);
    addMesa(cx + 48, cz + 22, 12, 24, rockMat3);
    addMesa(cx - 50, cz + 28, 11, 20, rockMat2);
    addRock(cx - 18, cz + 44, 8, 7, 9, rockMat3, 1.3);
    addRock(cx + 24, cz + 46, 6, 5, 7, rockMat, 0.5);
    // Hegra tomb facade carved into a cliff block
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(46, 27, 15), rockMat2);
    cliff.position.set(cx, 13.5, cz - 6);
    cliff.castShadow = !isSoftwareGl;
    cliff.receiveShadow = true;
    scene.add(cliff);
    collidersBox.push({ minX: cx - 23, maxX: cx + 23, minZ: cz - 13.5, maxZ: cz + 1.5, maxY: 28, isBuilding: true });
    const faceZ = cz + 1.7;
    // Stepped pediment (Hegra crow-step motif)
    for (let i = 0; i < 4; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(30 - i * 6.5, 2.1, 1.1), rockMat3);
      step.position.set(cx, 21.5 + i * 2.1, faceZ);
      scene.add(step);
    }
    // Doorway + frame columns
    const doorway = new THREE.Mesh(new THREE.BoxGeometry(5.4, 11, 0.8), darkMat);
    doorway.position.set(cx, 5.5, faceZ);
    scene.add(doorway);
    for (const off of [-5.2, 5.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(2.1, 15, 1.1), rockMat3);
      col.position.set(cx + off, 7.5, faceZ);
      scene.add(col);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(13.5, 2.2, 1.1), rockMat3);
    lintel.position.set(cx, 16.2, faceZ);
    scene.add(lintel);
    addSign(cx - 34, cz + 44, 'العلا', 'ALULA · HEGRA', -Math.PI / 4);
    palmSpots.push(
      { x: cx - 28, z: cz + 30, s: 1.1 },
      { x: cx + 30, z: cz + 34, s: 1.0 },
      { x: cx, z: cz + 40, s: 0.92 }
    );
  }

  // ============ 3) الدرعية — Diriyah mud-brick old town (SW corner) ============
  {
    const cx = -432;
    const cz = 432;
    addSandDisc(cx, cz, 78);
    const houses: Array<[number, number, number, number, number, boolean]> = [
      [-34, -30, 20, 15, 11, false], [-6, -34, 17, 14, 9, false], [24, -30, 19, 15, 12, false],
      [-38, -2, 16, 18, 10, true], [-8, -4, 21, 15, 13, false], [26, 0, 16, 17, 9, true],
      [-30, 28, 19, 14, 10, false], [2, 30, 17, 15, 12, false], [32, 28, 18, 14, 9, false],
      [-52, 14, 14, 12, 8, false], [52, -14, 14, 12, 8, true],
    ];
    for (const [ox, oz, w, d, h, swap] of houses) addNajdiHouse(cx + ox, cz + oz, w, d, h, swap);
    addWatchtower(cx - 50, cz - 44, 19);
    addWatchtower(cx + 50, cz + 44, 17);
    addSign(cx + 36, cz - 50, 'الدرعية', 'DIRIYAH · AT-TURAIF', Math.PI * 0.78);
    palmSpots.push(
      { x: cx - 18, z: cz + 14, s: 1.05 }, { x: cx + 14, z: cz - 16, s: 0.95 },
      { x: cx + 44, z: cz + 16, s: 1.1 }, { x: cx - 46, z: cz - 16, s: 1.0 }
    );
  }

  // ============ 4) قصر نجد — Najdi fort + palm oasis (SE corner) ============
  {
    const cx = 432;
    const cz = 432;
    addSandDisc(cx, cz, 78);
    // Fort: four walls with a gate gap on the north side + corner towers
    const wallH = 12;
    const half = 30;
    const walls: Array<[number, number, number, number]> = [
      [cx - 17, cz - half, 26, 3.4], [cx + 17, cz - half, 26, 3.4], // north (gate in middle)
      [cx, cz + half, 63, 3.4], // south
      [cx - half, cz, 3.4, 63], [cx + half, cz, 3.4, 63], // west/east
    ];
    for (const [wx, wz, ww, wd] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, wd), mudMat);
      wall.position.set(wx, wallH / 2, wz);
      wall.castShadow = !isSoftwareGl;
      wall.receiveShadow = true;
      scene.add(wall);
      collidersBox.push({ minX: wx - ww / 2, maxX: wx + ww / 2, minZ: wz - wd / 2, maxZ: wz + wd / 2, maxY: wallH + 1, isBuilding: true });
      const n = Math.max(3, Math.floor(Math.max(ww, wd) / 3));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5;
        triangleXforms.push({
          x: wx + (ww > wd ? t * ww : 0),
          y: wallH + 0.75,
          z: wz + (wd > ww ? t * wd : 0),
          s: 1.25,
        });
      }
    }
    for (const [ox, oz] of [[-half, -half], [half, -half], [-half, half], [half, half]] as const) {
      addWatchtower(cx + ox, cz + oz, 17);
    }
    // Palace house inside + oasis palms
    addNajdiHouse(cx, cz + 8, 26, 18, 14, false);
    addNajdiHouse(cx - 17, cz - 14, 14, 11, 9, false);
    addNajdiHouse(cx + 17, cz - 14, 14, 11, 10, false);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      palmSpots.push({ x: cx + Math.cos(a) * 48, z: cz + Math.sin(a) * 48, s: 0.95 + (i % 3) * 0.09 });
    }
    addSign(cx - 40, cz - 48, 'قصر نجد', 'واحة نجدية', -Math.PI * 0.78);
  }

  // ============ 5) Najdi houses filling empty mid blocks ============
  // West-mid block (-250,-85), between KAFD and Boulevard
  addNajdiHouse(-292, -92, 22, 16, 12, false);
  addNajdiHouse(-252, -100, 19, 15, 10, false);
  addNajdiHouse(-214, -90, 20, 16, 13, true);
  addNajdiHouse(-272, -58, 17, 13, 9, false);
  addNajdiHouse(-232, -56, 18, 14, 11, false);
  addWatchtower(-196, -118, 16);
  palmSpots.push({ x: -252, z: -76, s: 1.05 }, { x: -216, z: -66, s: 0.95 }, { x: -290, z: -64, s: 1.0 });

  // East-mid block (82,86) edges, around Faisaliah Gardens park
  addNajdiHouse(46, 92, 18, 15, 11, true);
  addNajdiHouse(46, 130, 19, 14, 9, false);
  addNajdiHouse(130, 132, 20, 15, 12, false);
  palmSpots.push({ x: 64, z: 116, s: 1.0 }, { x: 112, z: 70, s: 0.95 });

  // Inner blocks beside Kingdom Centre / Al Faisaliah
  addNajdiHouse(-118, -68, 19, 15, 12, false);
  addNajdiHouse(-118, -110, 18, 14, 10, false);
  addNajdiHouse(124, -68, 19, 15, 11, false);
  addNajdiHouse(124, -110, 18, 14, 13, false);
  palmSpots.push({ x: -96, z: -88, s: 1.0 }, { x: 102, z: -88, s: 1.05 });

  // Desert rocks scattered along the outer edges (between ring road and corners)
  const edgeRocks: Array<[number, number, number]> = [
    [-452, -215, 7], [-448, 215, 8], [452, -215, 7], [448, 215, 9],
    [-215, -452, 8], [215, -448, 7], [-215, 452, 9], [215, 448, 7],
    [-455, 60, 6], [455, -70, 6], [60, -455, 7], [-70, 455, 6],
    [-610, 300, 8], [610, -300, 8], [300, 610, 7], [-300, -610, 7],
  ];
  edgeRocks.forEach(([x, z, s], i) => addRock(x, z, s, s * 0.85, s * 0.9, i % 2 ? rockMat2 : rockMat, i * 0.9));

  // ---- Instanced white triangles (Najdi crenellations) ----
  if (triangleXforms.length) {
    const triGeo = new THREE.ConeGeometry(0.85, 1.5, 4);
    const tris = new THREE.InstancedMesh(triGeo, whiteMat, triangleXforms.length);
    const dummy = new THREE.Object3D();
    triangleXforms.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, Math.PI / 4, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      tris.setMatrixAt(i, dummy.matrix);
    });
    tris.computeBoundingSphere();
    scene.add(tris);
  }

  for (let i = palmSpots.length - 1; i >= 0; i--) {
    if (isOnRoadSurface(palmSpots[i].x, palmSpots[i].z, 1.4)) palmSpots.splice(i, 1);
  }
  // ---- Instanced oasis palms ----
  if (palmSpots.length) {
    // AUDIT: no palm may sit in a road lane — drop any spot on asphalt.
  for (let i = palmSpots.length - 1; i >= 0; i--) {
    if (isOnRoadSurface(palmSpots[i].x, palmSpots[i].z, 1.4)) palmSpots.splice(i, 1);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 7.2, 7);
    trunkGeo.translate(0, 3.6, 0);
    const trunks = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.92 }),
      palmSpots.length
    );
    trunks.castShadow = !isSoftwareGl;
    const crownGeo = new THREE.ConeGeometry(2.8, 2.2, 7);
    crownGeo.rotateX(Math.PI);
    crownGeo.translate(0, 7.6, 0);
    const crowns = new THREE.InstancedMesh(
      crownGeo,
      new THREE.MeshStandardMaterial({ color: '#2f6e34', roughness: 0.8 }),
      palmSpots.length
    );
    const dummy = new THREE.Object3D();
    palmSpots.forEach((p, i) => {
      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, i * 1.3, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);
      collidersCircle.push({ x: p.x, z: p.z, r: 0.65, maxY: 7 });
    });
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    scene.add(trunks, crowns);
  }
}

/**
 * «واو» districts filling the empty blocks: extra glass towers with gold
 * crowns, وادي حنيفة river park, سوق شعبي market stalls, حديقة الملك
 * عبدالله fountain park, and a بوليفارد ferris wheel. Shared materials,
 * road-audit on every footprint, colliders on solids.
 */
function populateWowDistricts(
  scene: THREE.Scene,
  glassMat: THREE.MeshStandardMaterial,
  najdiMat: THREE.MeshStandardMaterial,
  grassMat: THREE.MeshStandardMaterial,
  collidersBox: ColliderBox[],
  collidersCircle: ColliderCircle[],
  isSoftwareGl: boolean
): void {
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const M = (color: string, rough = 0.8, emissive = '', ei = 0) => {
    const k = `${color}|${rough}|${emissive}|${ei}`;
    let m = cache.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: rough, ...(emissive ? { emissive, emissiveIntensity: ei } : {}) });
      cache.set(k, m);
    }
    return m;
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, collide = false) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = !isSoftwareGl && h > 3;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (collide) collidersBox.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, maxY: y + h / 2, isBuilding: true });
    return mesh;
  };
  const sign = (title: string, sub: string, bg: string, accent: string, x: number, y: number, z: number, ry = 0) => {
    const tex = createSignTexture(title, sub, bg, accent);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 3.4),
      new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.6, side: THREE.DoubleSide, roughness: 0.4 })
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    scene.add(mesh);
  };
  const tree = (x: number, z: number, s = 1) => {
    if (isOnRoadSurface(x, z, 1.2)) return;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * s, 0.36 * s, 2.8 * s, 7), M('#6b4632', 0.9));
    trunk.position.set(x, 1.4 * s, z);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(2.0 * s, 10, 8), M('#1e7a3c', 0.9));
    crown.position.set(x, 4.1 * s, z);
    crown.castShadow = !isSoftwareGl;
    scene.add(trunk, crown);
    collidersCircle.push({ x, z, r: 0.55 * s, maxY: 6 * s });
  };
  const clearOfRoads = (x: number, z: number, hw: number, hd: number) =>
    !isOnRoadSurface(x - hw, z - hd, 1) && !isOnRoadSurface(x + hw, z - hd, 1) &&
    !isOnRoadSurface(x - hw, z + hd, 1) && !isOnRoadSurface(x + hw, z + hd, 1);

  // ---- أبراج: extra tower clusters in the empty mid blocks ----
  const towerBlocks: Array<[number, number]> = [
    [250, -85], [250, 85], [-250, -85], [-250, 85],
    [85, -250], [-85, 250],
  ];
  let seed = 777;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (const [bx, bz] of towerBlocks) {
    for (let i = 0; i < 3; i++) {
      const px = bx + (i - 1) * 34 + (rand() - 0.5) * 8;
      const pz = bz + (rand() - 0.5) * 36;
      const w = 18 + rand() * 10;
      const d = 18 + rand() * 10;
      const h = 52 + rand() * 58;
      if (!clearOfRoads(px, pz, w / 2, d / 2)) continue;
      box(w, h, d, glassMat, px, h / 2, pz, true);
      box(w * 0.66, 3.2, d * 0.66, M('#c89b3c', 0.3, '#7a5210', 0.5), px, h + 1.6, pz);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.9, 10, 8),
        M('#ff4444', 0.4, '#ff2222', 2.2)
      );
      beacon.position.set(px, h + 4.1, pz);
      scene.add(beacon);
      // Podium + entrance canopy + planters at street level
      box(w + 7, 4.5, d + 7, najdiMat, px, 2.25, pz, true);
      box(9, 0.4, 4.5, M('#c89b3c', 0.35, '#7a5210', 0.4), px, 4.9, pz + d / 2 + 4.6);
    }
    tree(bx - 44, bz - 30, 1.1); tree(bx + 44, bz + 30, 1.1);
    tree(bx - 44, bz + 30, 0.95); tree(bx + 44, bz - 30, 0.95);
  }

  // ---- وادي حنيفة: river park west ----
  {
    const cx = -612, cz = -85;
    const park = new THREE.Mesh(new THREE.BoxGeometry(120, 0.14, 120), grassMat);
    park.position.set(cx, 0.02, cz);
    park.receiveShadow = true;
    scene.add(park);
    const river = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.22, 118),
      M('#1d7fd1', 0.15, '#0b4f86', 0.5)
    );
    river.position.set(cx, 0.16, cz);
    scene.add(river);
    for (const sx of [-11, 11]) box(5, 0.3, 118, M('#e7d3a1', 0.95), cx + sx, 0.12, cz);
    // Arched footbridge over the river
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      box(4.6, 0.5, 3.4, M('#8a5a33', 0.8), cx - 13 + t * 26, 0.7 + Math.sin(t * Math.PI) * 2.4, cz, i === 0 || i === 6);
    }
    for (let i = 0; i < 12; i++) {
      tree(cx - 34 - (i % 3) * 14, cz - 48 + i * 8.5, 1 + (i % 3) * 0.15);
      tree(cx + 34 + (i % 3) * 14, cz - 48 + i * 8.5, 1 + ((i + 1) % 3) * 0.15);
    }
    sign('وادي حنيفة 🌴', 'نهر · نخيل · تمشية', '#052e22', '#4ade80', cx, 6.5, cz - 58);
    box(0.5, 6, 0.5, M('#7c4a2d', 0.85), cx - 7, 3, cz - 58, true);
    box(0.5, 6, 0.5, M('#7c4a2d', 0.85), cx + 7, 3, cz - 58, true);
  }

  // ---- سوق شعبي: market stalls with colorful awnings ----
  {
    const cx = 250, cz = 250;
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(118, 0.14, 118), M('#cbb590', 0.9));
    plaza.position.set(cx, 0.02, cz);
    plaza.receiveShadow = true;
    scene.add(plaza);
    const awnings = ['#b91c1c', '#0f766e', '#b45309', '#1d4ed8', '#7c2d12', '#065f46'];
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 5; i++) {
        const x = cx - 44 + i * 22;
        const z = cz - 34 + row * 34;
        box(11, 3.4, 8, najdiMat, x, 1.7, z, true); // stall body
        const awn = box(12.5, 0.35, 10, M(awnings[(row * 5 + i) % awnings.length], 0.85), x, 4.1, z);
        awn.rotation.x = 0.16;
        for (let gIdx = 0; gIdx < 6; gIdx++) {
          box(1.1, 0.8, 1.1, M(awnings[(gIdx + i) % awnings.length], 0.8), x - 4 + gIdx * 1.6, 3.85, z - 4.6);
        }
      }
    }
    sign('سوق شعبي 🧺', 'تمور · بخور · هدايا', '#3b2410', '#facc15', cx, 7.5, cz - 56);
    box(0.5, 7, 0.5, M('#7c4a2d', 0.85), cx - 7.5, 3.5, cz - 56, true);
    box(0.5, 7, 0.5, M('#7c4a2d', 0.85), cx + 7.5, 3.5, cz - 56, true);
    tree(cx - 52, cz + 48, 1.15); tree(cx + 52, cz + 48, 1.15);
  }

  // ---- حديقة الملك عبدالله: fountain park ----
  {
    const cx = -85, cz = -85;
    const park = new THREE.Mesh(new THREE.BoxGeometry(118, 0.14, 118), grassMat);
    park.position.set(cx, 0.02, cz);
    park.receiveShadow = true;
    scene.add(park);
    box(118, 0.16, 5, M('#d8c3a5', 0.85), cx, 0.13, cz);
    box(5, 0.16, 118, M('#d8c3a5', 0.85), cx, 0.13, cz);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(13, 14, 1.6, 24), M('#9aa3ad', 0.6));
    basin.position.set(cx, 0.8, cz);
    scene.add(basin);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 0.4, 24), M('#1d7fd1', 0.15, '#0b4f86', 0.6));
    water.position.set(cx, 1.65, cz);
    scene.add(water);
    const jet = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9, 12), M('#bae6fd', 0.2, '#38bdf8', 0.9));
    jet.position.set(cx, 6, cz);
    scene.add(jet);
    collidersCircle.push({ x: cx, z: cz, r: 14, maxY: 3 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      tree(cx + Math.cos(a) * 42, cz + Math.sin(a) * 42, 1.05);
      const bench = box(3.4, 0.5, 1.1, M('#8a5a33', 0.85), cx + Math.cos(a) * 20, 0.55, cz + Math.sin(a) * 20, true);
      bench.rotation.y = -a;
    }
    sign('حديقة الملك عبدالله 🌳', 'نافورة · خضرة · عائلات', '#052e22', '#4ade80', cx, 6.5, cz - 56);
    box(0.5, 6, 0.5, M('#7c4a2d', 0.85), cx - 7, 3, cz - 56, true);
    box(0.5, 6, 0.5, M('#7c4a2d', 0.85), cx + 7, 3, cz - 56, true);
  }

  // ---- بوليفارد: ferris wheel + arch ----
  {
    const cx = -430, cz = -85;
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(110, 0.14, 110), M('#2b3245', 0.85));
    plaza.position.set(cx, 0.02, cz);
    plaza.receiveShadow = true;
    scene.add(plaza);
    const wheel = new THREE.Group();
    wheel.position.set(cx, 26, cz);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(22, 0.55, 8, 40), M('#e8b85c', 0.35, '#7a5210', 0.7));
    wheel.add(rim);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 22, 6), M('#cbd5e1', 0.5));
      spoke.position.set(Math.cos(a) * 11, Math.sin(a) * 11, 0);
      spoke.rotation.z = a - Math.PI / 2;
      wheel.add(spoke);
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 3.2, 3.2),
        M(['#ef4444', '#3b82f6', '#22c55e', '#f59e0b'][i % 4], 0.5, '#ffffff', 0.25)
      );
      cabin.position.set(Math.cos(a) * 22, Math.sin(a) * 22, 0);
      wheel.add(cabin);
    }
    scene.add(wheel);
    for (const sx of [-9, 9]) {
      const leg = box(1.2, 27, 1.2, M('#3a4250', 0.5), cx + sx, 13.5, cz, true);
      leg.rotation.z = sx > 0 ? 0.32 : -0.32;
    }
    sign('بوليفارد وورلد 🎡', 'عجلة · ألعاب · مطاعم', '#1e1b4b', '#a78bfa', cx, 8, cz - 52);
    box(0.6, 8, 0.6, M('#3a4250', 0.5), cx - 7.5, 4, cz - 52, true);
    box(0.6, 8, 0.6, M('#3a4250', 0.5), cx + 7.5, 4, cz - 52, true);
    for (let i = 0; i < 8; i++) tree(cx - 46 + i * 13, cz + 46, 0.95);
  }

  // ---- Street life: planters + benches along Tahlia sidewalks ----
  for (let x = -300; x <= 300; x += 30) {
    if (Math.abs(x) < 26 || Math.abs(Math.abs(x) - 160) < 24) continue;
    for (const sz of [-17.8, 17.8]) {
      box(3.6, 0.9, 1.4, M('#7a4a2b', 0.85), x, 0.45, sz, true);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(1.15, 9, 7), M('#1e7a3c', 0.9));
      bush.position.set(x, 1.35, sz);
      bush.scale.set(1.5, 0.75, 0.7);
      scene.add(bush);
    }
  }

  // ---- Directional Saudi Highway Signage & Parking P-Markers ----
  const poleMat = M('#475569', 0.45);
  const addRoadSign = (title: string, sub: string, x: number, z: number, rotY = 0, bg = '#065f46', accent = '#f8fafc') => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8), poleMat);
    pole.position.y = 3.1;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.9), poleMat);
    arm.position.set(0, 5.4, 0.35);
    g.add(arm);
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 172);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 72);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 34px Arial';
    ctx.fillText(sub, 256, 134);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 2.7, 0.22),
      [
        poleMat, poleMat, poleMat, poleMat,
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.22, roughness: 0.45 }),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.22, roughness: 0.45 }),
      ]
    );
    board.position.set(0, 5.5, 0.55);
    g.add(board);
    scene.add(g);
    collidersCircle.push({ x, z, r: 0.45, maxY: 7 });
  };

  addRoadSign('طريق الملك فهد ↑', 'ساحة كافد · برج المملكة', 19.8, 36, 0);
  addRoadSign('شارع التحلية ← →', 'البوليفارد · حي العليا', -20.2, -38, 0);
  addRoadSign('المطار الدولي ✈️ ←', 'رحلات دبي · جدة · الكويت', -19.8, -196, Math.PI / 2, '#0c4a6e', '#bae6fd');
  addRoadSign('حي البحيرة 🏡 →', 'المنازل والفلل · البحيرة', 180, 322, 0, '#14532d', '#bbf7d0');
  addRoadSign('دوار الدرعية ↻', 'الدائري الجنوبي · الكورنيش', 24, 304, 0);
  addRoadSign('ساحة كافد ↻', 'حي المال والأعمال', -24, -304, Math.PI);
  addRoadSign('المستشفى 🏥 / الشرطة 🚓', 'الخدمات والطوارئ', 142, 19.8, -Math.PI / 2, '#1e3a8a', '#93c5fd');

  // Clear blue P signs marking every main parking lot entrance
  for (const lot of PARKING_LOTS) {
    const px = lot.x + lot.w / 2 - 2.2;
    const pz = lot.z - lot.d / 2 - 1.2;
    const pGroup = new THREE.Group();
    pGroup.position.set(px, 0, pz);
    const pPole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.8, 8), poleMat);
    pPole.position.y = 1.9;
    const pc = document.createElement('canvas');
    pc.width = 128;
    pc.height = 128;
    const pctx = pc.getContext('2d')!;
    pctx.fillStyle = '#1d4ed8';
    pctx.fillRect(0, 0, 128, 128);
    pctx.strokeStyle = '#ffffff';
    pctx.lineWidth = 10;
    pctx.strokeRect(8, 8, 112, 112);
    pctx.fillStyle = '#ffffff';
    pctx.font = 'bold 82px Arial';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.fillText('P', 64, 68);
    const pTex = new THREE.CanvasTexture(pc);
    pTex.colorSpace = THREE.SRGBColorSpace;
    const pBoard = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.5, 0.14),
      [
        poleMat, poleMat, poleMat, poleMat,
        new THREE.MeshStandardMaterial({ map: pTex, emissive: '#38bdf8', emissiveMap: pTex, emissiveIntensity: 0.25 }),
        new THREE.MeshStandardMaterial({ map: pTex, emissive: '#38bdf8', emissiveMap: pTex, emissiveIntensity: 0.25 }),
      ]
    );
    pBoard.position.y = 3.9;
    pGroup.add(pPole, pBoard);
    scene.add(pGroup);
    collidersCircle.push({ x: px, z: pz, r: 0.3, maxY: 5 });
  }
}
