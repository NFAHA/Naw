import * as THREE from 'three';
import { CityId } from './types';

export interface CityColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  isBuilding?: boolean;
  vehicleOnly?: boolean;
}

export interface CityMeta {
  id: CityId;
  name: string;
  emoji: string;
  airportName: string;
  tagline: string;
  accent: string;
  centerX: number;
  centerZ: number;
  halfSize: number;
  gateX: number;
  gateZ: number;
  arrivalX: number;
  arrivalZ: number;
  arrivalYaw: number;
  runwayY: number;
  runwayZ: number;
  runwayStartX: number;
  runwayEndX: number;
  jetColor: string;
  parkedCars: Array<{ vehicleId: string; x: number; z: number; yaw: number; color?: string }>;
}

export const CITIES: Record<CityId, CityMeta> = {
  riyadh: {
    id: 'riyadh',
    name: 'الرياض',
    emoji: '🏙️',
    airportName: 'مطار الرياض',
    tagline: 'بيتك في حي البحيرة · طريق الملك فهد · الأبراج المالية',
    accent: '#facc15',
    centerX: 0,
    centerZ: 0,
    halfSize: 720,
    gateX: -625,
    gateZ: -592,
    arrivalX: -625,
    arrivalZ: -586,
    arrivalYaw: 0,
    runwayY: 2.2,
    runwayZ: -615,
    runwayStartX: -700,
    runwayEndX: -540,
    jetColor: '#0e7490',
    parkedCars: [], // Riyadh uses SPAWN_CARS in worldData.ts
  },
  jeddah: {
    id: 'jeddah',
    name: 'جدة',
    emoji: '🌊',
    airportName: 'مطار الملك عبدالعزيز',
    tagline: 'كورنيش البحر الأحمر · نافورة الملك فهد · البلد · برج جدة',
    accent: '#38bdf8',
    centerX: 2400,
    centerZ: 0,
    halfSize: 220,
    gateX: 2400,
    gateZ: 126,
    arrivalX: 2400,
    arrivalZ: 118,
    arrivalYaw: Math.PI,
    runwayY: 2.2,
    runwayZ: 156,
    runwayStartX: 2310,
    runwayEndX: 2490,
    jetColor: '#0e7490',
    parkedCars: [
      { vehicleId: 'dune_cruiser', x: 2382, z: 110, yaw: Math.PI, color: '#334155' },
      { vehicleId: 'goliath_g', x: 2390, z: 110, yaw: Math.PI, color: '#1b2029' },
      { vehicleId: 'azraq_w16', x: 2410, z: 110, yaw: Math.PI, color: '#1447c8' },
      { vehicleId: 'datsun_pickup', x: 2418, z: 110, yaw: Math.PI, color: '#b31d25' },
      { vehicleId: 'saqr_verde', x: 2382, z: -20, yaw: 0, color: '#57c40e' },
    ],
  },
  dubai: {
    id: 'dubai',
    name: 'دبي',
    emoji: '🌆',
    airportName: 'مطار دبي الدولي',
    tagline: 'برج المستقبل · المارينا · أبراج الزجاج · النافورة الراقصة',
    accent: '#a78bfa',
    centerX: -2400,
    centerZ: 0,
    halfSize: 220,
    gateX: -2400,
    gateZ: 126,
    arrivalX: -2400,
    arrivalZ: 118,
    arrivalYaw: Math.PI,
    runwayY: 2.2,
    runwayZ: 156,
    runwayStartX: -2490,
    runwayEndX: -2310,
    jetColor: '#b31d25',
    parkedCars: [
      { vehicleId: 'azraq_w16', x: -2418, z: 110, yaw: Math.PI, color: '#1447c8' },
      { vehicleId: 'saqr_verde', x: -2410, z: 110, yaw: Math.PI, color: '#57c40e' },
      { vehicleId: 'german_luxury', x: -2390, z: 110, yaw: Math.PI, color: '#15181e' },
      { vehicleId: 'falcon_gt', x: -2382, z: 110, yaw: Math.PI, color: '#9aa1a9' },
      { vehicleId: 'sovereign', x: -2390, z: -30, yaw: 0, color: '#15181e' },
    ],
  },
};

export const CITY_ORDER: CityId[] = ['riyadh', 'jeddah', 'dubai'];

function createCitySign(title: string, subtitle: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px Arial';
  ctx.fillText(title, 256, 58);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 24px Arial';
  ctx.fillText(subtitle, 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Detailed 3D passenger jet for parked airport scenes & the live takeoff/landing cinematic! */
export function buildFlightJet(accentColor = '#0e7490'): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.25, metalness: 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.32, metalness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.85, emissive: '#38bdf8', emissiveIntensity: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.6 });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });

  // Fuselage facing +X
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.55, 24, 16), bodyMat);
  fuselage.rotation.z = Math.PI / 2;
  g.add(fuselage);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 12), bodyMat);
  nose.scale.set(1.8, 1, 1);
  nose.position.x = 12;
  g.add(nose);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 2.3), glassMat);
  cockpit.position.set(11.6, 0.9, 0);
  cockpit.rotation.z = -0.25;
  g.add(cockpit);

  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.55, 6, 14), bodyMat);
  tailCone.rotation.z = -Math.PI / 2;
  tailCone.position.x = -15;
  g.add(tailCone);

  // Side livery stripe + cabin windows
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(22, 0.55, 3.46), trimMat);
  stripe.position.set(0, -0.1, 0);
  g.add(stripe);
  for (let i = -8; i <= 8; i++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.48, 3.5), glassMat);
    win.position.set(i * 1.15, 0.55, 0);
    g.add(win);
  }

  // Swept main wings
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.32, 13), bodyMat);
    wing.position.set(0.5, -0.5, side * 7.2);
    wing.rotation.y = side * -0.28;
    g.add(wing);
    const wingTip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 0.24), trimMat);
    wingTip.position.set(-1.3, 0.35, side * 13.4);
    g.add(wingTip);
    // Engine nacelle + afterburner glow ring
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.9, 4.4, 14), darkMat);
    eng.rotation.z = Math.PI / 2;
    eng.position.set(1.8, -1.5, side * 5.2);
    g.add(eng);
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshBasicMaterial({ color: side === 1 ? '#22c55e' : '#ef4444' }));
    nav.position.set(-1.2, 1.25, side * 13.5);
    g.add(nav);
    // Rear horizontal stabilizer
    const hstab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 5.2), bodyMat);
    hstab.position.set(-13.8, 0.4, side * 3.1);
    hstab.rotation.y = side * -0.35;
    g.add(hstab);
  }

  // Tall vertical tail fin
  const vfin = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.8, 0.35), trimMat);
  vfin.position.set(-13.2, 3.2, 0);
  vfin.rotation.z = 0.28;
  g.add(vfin);

  // Nose landing light
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), glowMat);
  lamp.position.set(14.5, -0.5, 0);
  g.add(lamp);

  return g;
}

export interface OtherCitiesSystem {
  groups: Record<'jeddah' | 'dubai', THREE.Group>;
  colliders: Record<'jeddah' | 'dubai', CityColliderBox[]>;
  update: (elapsed: number, activeCity: CityId) => void;
  getDistrict: (city: CityId, x: number, z: number) => string | null;
}

export function buildOtherCities(scene: THREE.Scene, isSoftwareGl: boolean): OtherCitiesSystem {
  const groups: Record<'jeddah' | 'dubai', THREE.Group> = {
    jeddah: new THREE.Group(),
    dubai: new THREE.Group(),
  };
  const colliders: Record<'jeddah' | 'dubai', CityColliderBox[]> = {
    jeddah: [],
    dubai: [],
  };
  const animators: Array<(elapsed: number) => void> = [];

  const M = (c: string, r = 0.55, m = 0.1, e?: string, ei = 0) =>
    new THREE.MeshStandardMaterial({
      color: c,
      roughness: r,
      metalness: m,
      ...(e ? { emissive: e, emissiveIntensity: ei } : {}),
    });

  const makeGateBeacon = (parent: THREE.Group, x: number, z: number, color: string) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(5.8, 0.4, 10, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.35, z);
    parent.add(ring);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 2.2, 34, 14, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })
    );
    pillar.position.set(x, 17, z);
    parent.add(pillar);
    animators.push((t) => {
      const s = 0.92 + Math.sin(t * 3.8) * 0.1;
      ring.scale.set(s, s, 1);
    });
  };

  const addPalm = (parent: THREE.Group, x: number, z: number, s = 1) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * s, 0.38 * s, 6.2 * s, 7), M('#785233', 0.9));
    trunk.position.set(x, 3.1 * s, z);
    parent.add(trunk);
    const leafMat = M('#15803d', 0.85);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.55 * s, 0.14 * s, 3.2 * s), leafMat);
      leaf.position.set(x + Math.cos(a) * 1.3 * s, 6.1 * s, z + Math.sin(a) * 1.3 * s);
      leaf.rotation.y = -a + Math.PI / 2;
      leaf.rotation.x = 0.25;
      parent.add(leaf);
    }
  };

  const addYacht = (parent: THREE.Group, x: number, z: number, rot: number, accent: string) => {
    const y = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, 14), M('#f8fafc', 0.25, 0.2));
    hull.position.y = 0.5;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 6.5), M('#e2e8f0', 0.3, 0.2));
    cabin.position.set(0, 1.8, -0.5);
    const win = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.65, 5.2), M('#0ea5e9', 0.1, 0.8, '#38bdf8', 0.35));
    win.position.set(0, 1.9, -0.3);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.35, 13.8), M(accent, 0.3, 0.3));
    stripe.position.y = 0.85;
    y.add(hull, cabin, win, stripe);
    y.position.set(x, 0.2, z);
    y.rotation.y = rot;
    parent.add(y);
    animators.push((t) => {
      y.position.y = 0.15 + Math.sin(t * 1.4 + z * 0.1) * 0.22;
      y.rotation.z = Math.sin(t * 1.1 + x * 0.1) * 0.03;
    });
  };

  // Helper to build a city with local coords around (0, 0) while registering world-space colliders
  const setupCity = (id: 'jeddah' | 'dubai') => {
    const meta = CITIES[id];
    const g = groups[id];
    g.position.set(meta.centerX, 0, meta.centerZ);
    g.visible = false;
    const cols = colliders[id];

    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, collide = false) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      mesh.castShadow = !isSoftwareGl && h > 4;
      g.add(mesh);
      if (collide) {
        cols.push({
          minX: meta.centerX + x - w / 2,
          maxX: meta.centerX + x + w / 2,
          minZ: meta.centerZ + z - d / 2,
          maxZ: meta.centerZ + z + d / 2,
          maxY: y + h / 2,
          isBuilding: true,
        });
      }
      return mesh;
    };

    const addSign = (title: string, sub: string, bg: string, fg: string, w: number, x: number, y: number, z: number, rotY = 0) => {
      const tex = createCitySign(title, sub, bg, fg);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, w * 0.25),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.7, side: THREE.DoubleSide })
      );
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      g.add(mesh);
    };

    // Base ground & roads
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(540, 540),
      M(id === 'jeddah' ? '#d9c49e' : '#2b303a', 0.92)
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    g.add(ground);

    // Main north-south avenue & cross streets (asphalt)
    const asphalt = M('#1f242c', 0.88);
    const stripeMat = M('#f8fafc', 0.6, 0, '#f8fafc', 0.25);
    const yellowMat = M('#facc15', 0.5, 0, '#facc15', 0.25);
    const addRoad = (w: number, d: number, x: number, z: number, vertical: boolean) => {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), asphalt);
      r.rotation.x = -Math.PI / 2;
      r.position.set(x, 0.04, z);
      r.receiveShadow = true;
      g.add(r);
      const steps = Math.floor((vertical ? d : w) / 14);
      for (let i = -steps / 2; i <= steps / 2; i++) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(vertical ? 0.35 : 5, vertical ? 5 : 0.35), stripeMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(vertical ? x : x + i * 14, 0.06, vertical ? z + i * 14 : z);
        g.add(dash);
      }
    };

    addRoad(34, 380, -8, -10, true); // main boulevard
    addRoad(280, 28, 10, -10, false); // central cross
    addRoad(260, 28, 10, 100, false); // airport boulevard
    addRoad(240, 26, 20, -110, false); // north skyline boulevard

    // Shared airport strip at south side (z = 156)
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(200, 26), M('#181c23', 0.9));
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(0, 0.06, 156);
    runway.receiveShadow = true;
    g.add(runway);
    for (let x = -88; x <= 88; x += 16) box(8, 0.06, 0.7, stripeMat, x, 0.09, 156);
    for (const zz of [144.5, 167.5]) box(200, 0.06, 0.6, yellowMat, 0, 0.09, zz);

    // Terminal building + tower + parked jet + glowing boarding gate
    const termColor = id === 'jeddah' ? '#0e7490' : '#4c1d95';
    box(86, 14, 22, M('#e2e8f0', 0.35, 0.3), 0, 7, 184, true);
    box(92, 2.2, 26, M(termColor, 0.3, 0.4, id === 'jeddah' ? '#0284c7' : '#7c3aed', 0.25), 0, 15, 184);
    addSign(
      `${meta.airportName} ✈️`,
      'بوابة الرحلات · اضغط تفاعل للسفر إلى مدينة أخرى',
      id === 'jeddah' ? '#082f49' : '#2e1065',
      meta.accent,
      46,
      0,
      11.5,
      172.6,
      Math.PI
    );
    box(6, 30, 6, M('#cbd5e1', 0.4, 0.3), 58, 15, 178, true);
    box(11, 5, 11, M(termColor, 0.25, 0.5), 58, 32, 178);
    const parkedJet = buildFlightJet(meta.jetColor);
    parkedJet.position.set(-48, 2.2, 134);
    parkedJet.rotation.y = 0.2;
    g.add(parkedJet);
    makeGateBeacon(g, 0, 126, meta.accent);
    addSign(
      'بوابة الصعود للطيارة ✈️',
      'ارجع للرياض أو سافر لمدينة ثانية',
      id === 'jeddah' ? '#0c4a6e' : '#3b0764',
      '#facc15',
      18,
      0,
      5.2,
      132,
      Math.PI
    );

    if (id === 'jeddah') {
      // ===== Red Sea coast (البحر الأحمر) =====
      const seaMat = M('#0284c7', 0.15, 0.45, '#0369a1', 0.3);
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(170, 480), seaMat);
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(-148, -0.1, 0);
      g.add(sea);
      // Stone Corniche boardwalk & seawall
      box(18, 0.6, 390, M('#e7dcc8', 0.78), -52, 0.3, -10);
      box(1.6, 1.4, 390, M('#cbd5e1', 0.6), -61, 0.7, -10, true);
      for (let z = -170; z <= 105; z += 24) {
        addPalm(g, -46, z, 1.15);
        addPalm(g, 16, z, 1.05);
      }
      // King Fahd's Fountain (نافورة الملك فهد) shooting high out of the Red Sea!
      const fBase = new THREE.Mesh(new THREE.CylinderGeometry(8, 12, 2.2, 20), M('#e2e8f0', 0.4));
      fBase.position.set(-112, 0.9, -15);
      g.add(fBase);
      const fJet = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 3.8, 76, 16),
        new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.78 })
      );
      fJet.position.set(-112, 38, -15);
      g.add(fJet);
      const fTop = new THREE.Mesh(
        new THREE.SphereGeometry(7.5, 14, 12),
        new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.45 })
      );
      fTop.position.set(-112, 76, -15);
      g.add(fTop);
      animators.push((t) => {
        const p = 0.9 + Math.sin(t * 2.5) * 0.12;
        fJet.scale.set(1, p, 1);
        fJet.position.y = 38 * p;
        fTop.position.y = 76 * p;
        fTop.scale.setScalar(0.9 + Math.sin(t * 3.1) * 0.18);
      });
      addYacht(g, -82, -62, 0.12, '#0284c7');
      addYacht(g, -88, 36, -0.18, '#b31d25');
      addSign('كورنيش جدة 🌊', 'نافورة الملك فهد · البحر الأحمر', '#082f49', '#38bdf8', 24, -42, 7, -10, Math.PI / 2);

      // Historic Al-Balad coral-stone houses with wooden mashrabiya balconies
      const baladColors = ['#f3e5cc', '#ebd4b0', '#e6c9a2', '#f7ebd8'];
      const woodMat = M('#7c4a2d', 0.8);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const bx = 54 + c * 28;
          const bz = 14 + r * 26;
          const bh = 18 + ((r + c) % 3) * 5;
          box(18, bh, 18, M(baladColors[(r + c) % baladColors.length], 0.88), bx, bh / 2, bz, true);
          box(5.5, 4.5, 2.2, woodMat, bx - 9.2, bh * 0.52, bz);
          box(5.5, 4.5, 2.2, woodMat, bx, bh * 0.52, bz - 9.2);
          box(19, 1.2, 19, M('#b45309', 0.8), bx, bh + 0.6, bz);
        }
      }
      addSign('جدة التاريخية — البلد', 'البيوت التراثية والرواشين', '#451a03', '#facc15', 22, 42, 11, 2, Math.PI);

      // Soaring Jeddah Tower glass mega-spire
      const glassBlue = M('#1e3a5f', 0.14, 0.88, '#38bdf8', 0.2);
      const tX = 95, tZ = -105;
      box(34, 45, 34, glassBlue, tX, 22.5, tZ, true);
      box(26, 42, 26, glassBlue, tX, 66, tZ);
      box(18, 38, 18, glassBlue, tX, 106, tZ);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(9, 44, 6), M('#cbd5e1', 0.2, 0.9, '#38bdf8', 0.25));
      spire.position.set(tX, 147, tZ);
      g.add(spire);
      addSign('برج جدة', 'أيقونة ساحل البحر الأحمر', '#082f49', '#38bdf8', 24, tX, 18, tZ + 18, 0);
    } else {
      // ===== Dubai: Marina canal + Burj-style Mega Tower + Futuristic Skyline =====
      const marina = new THREE.Mesh(
        new THREE.PlaneGeometry(115, 380),
        M('#0369a1', 0.12, 0.55, '#0284c7', 0.35)
      );
      marina.rotation.x = -Math.PI / 2;
      marina.position.set(-120, -0.1, -15);
      g.add(marina);
      // Marina promenade & arched footbridge
      box(16, 0.6, 380, M('#334155', 0.6), -54, 0.3, -15);
      box(48, 1.2, 10, M('#e2e8f0', 0.35, 0.4, '#a78bfa', 0.3), -100, 4.5, -15);
      addYacht(g, -95, -75, 0.08, '#a78bfa');
      addYacht(g, -108, 38, -0.12, '#facc15');
      for (let z = -165; z <= 100; z += 26) {
        addPalm(g, -46, z, 1.15);
        addPalm(g, 16, z, 1.05);
      }

      // Soaring Burj-style stepped mega-tower (برج المستقبل)
      const towerMat = M('#94a3b8', 0.1, 0.92, '#38bdf8', 0.22);
      const bandMat = M('#c4b5fd', 0.2, 0.5, '#a78bfa', 0.95);
      const bx = 76, bz = -45;
      const tiers: Array<[number, number]> = [
        [44, 28],
        [35, 28],
        [27, 28],
        [20, 28],
        [13, 28],
        [7, 28],
      ];
      let curY = 0;
      tiers.forEach(([w, h], i) => {
        box(w, h, w, towerMat, bx, curY + h / 2, bz, i === 0);
        box(w + 0.5, 0.85, w + 0.5, bandMat, bx, curY + h - 1, bz);
        curY += h;
      });
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.8, 38, 8), M('#f8fafc', 0.15, 0.95, '#e0e7ff', 0.5));
      spire.position.set(bx, curY + 19, bz);
      g.add(spire);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 10), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
      beacon.position.set(bx, curY + 38.5, bz);
      g.add(beacon);
      animators.push((t) => {
        beacon.visible = Math.sin(t * 5) > 0;
      });

      // Dancing Fountain Plaza in front of the tower
      const pool = new THREE.Mesh(new THREE.CircleGeometry(18, 28), M('#0284c7', 0.1, 0.6, '#38bdf8', 0.45));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(34, 0.08, -45);
      g.add(pool);
      const jets: THREE.Mesh[] = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const j = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 1.3, 18, 10),
          new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.72 })
        );
        j.position.set(34 + Math.cos(a) * 8, 9, -45 + Math.sin(a) * 8);
        g.add(j);
        jets.push(j);
      }
      animators.push((t) => {
        jets.forEach((j, i) => {
          const s = 0.55 + Math.abs(Math.sin(t * 2.2 + i * 0.9)) * 0.95;
          j.scale.set(1, s, 1);
          j.position.y = 9 * s;
        });
      });

      // Sleek surrounding neon skyline skyscrapers
      const skySpots: Array<[number, number, number, string]> = [
        [72, 34, 62, '#1e3a8a'],
        [116, 20, 74, '#312e81'],
        [68, -138, 82, '#0f766e'],
        [118, -125, 68, '#4c1d95'],
        [128, -50, 92, '#1e293b'],
      ];
      skySpots.forEach(([sx, sz, sh, sc]) => {
        box(24, sh, 24, M(sc, 0.18, 0.85, sc, 0.25), sx, sh / 2, sz, true);
        box(24.6, 1.1, 24.6, bandMat, sx, sh - 2, sz);
      });
      addSign('دبي مارينا 🌆', 'برج المستقبل · النافورة الراقصة', '#2e1065', '#c4b5fd', 24, 34, 9, -22, 0);
    }

    scene.add(g);
  };

  setupCity('jeddah');
  setupCity('dubai');

  return {
    groups,
    colliders,
    update: (elapsed: number, activeCity: CityId) => {
      groups.jeddah.visible = activeCity === 'jeddah';
      groups.dubai.visible = activeCity === 'dubai';
      if (activeCity !== 'riyadh') {
        for (const fn of animators) fn(elapsed);
      }
    },
    getDistrict: (city: CityId, x: number, z: number) => {
      if (city === 'jeddah') {
        const lx = x - CITIES.jeddah.centerX;
        const lz = z - CITIES.jeddah.centerZ;
        if (lz > 110) return 'مطار الملك عبدالعزيز ✈️';
        if (lx < -32) return 'كورنيش البحر الأحمر 🌊';
        if (lx > 32 && lz > -5) return 'جدة التاريخية — البلد';
        if (lx > 55 && lz < -50) return 'برج جدة';
        return 'جدة 🌊';
      }
      if (city === 'dubai') {
        const lx = x - CITIES.dubai.centerX;
        const lz = z - CITIES.dubai.centerZ;
        if (lz > 110) return 'مطار دبي الدولي ✈️';
        if (lx < -35) return 'دبي مارينا 🌊';
        if (lx > 40 && lz < -10) return 'برج المستقبل — داون تاون';
        return 'دبي 🌆';
      }
      return null;
    },
  };
}
