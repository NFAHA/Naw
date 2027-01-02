import * as THREE from 'three';
import { CityId } from './types';
import { buildVehicleModel, VehicleVisual } from './vehicles';
import { getVehicleSpec } from './vehicleSpecs';

export interface CityColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  isBuilding?: boolean;
  vehicleOnly?: boolean;
}

export type CityShopCategory =
  | 'bank'
  | 'grocery'
  | 'cafe'
  | 'restaurant'
  | 'pharmacy'
  | 'showroom'
  | 'boutique'
  | 'barber'
  | 'gas';

export interface CityShopTrigger {
  id: string;
  city: 'jeddah' | 'dubai' | 'kuwait';
  name: string;
  category: CityShopCategory;
  x: number; // world interior center X
  z: number; // world interior center Z
  radius: number;
  promptLabel: string;
  sublabel: string;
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
    halfSize: 900,
    // Riyadh airport main entrance gatehouse & terminal parking plaza (south of terminal)
    gateX: -625,
    gateZ: -559,
    arrivalX: -625,
    arrivalZ: -547,
    arrivalYaw: Math.PI,
    runwayY: 2.35,
    runwayZ: -615,
    runwayStartX: -700,
    runwayEndX: -545,
    jetColor: '#0e7490',
    parkedCars: [],
  },
  jeddah: {
    id: 'jeddah',
    name: 'جدة',
    emoji: '🌊',
    airportName: 'مطار الملك عبدالعزيز',
    tagline: 'كورنيش البحر الأحمر · نافورة الملك فهد · رد سي مول · البلد',
    accent: '#38bdf8',
    centerX: 2400,
    centerZ: 0,
    halfSize: 300,
    gateX: 2400,
    gateZ: 158,
    arrivalX: 2400,
    arrivalZ: 146,
    arrivalYaw: Math.PI,
    runwayY: 2.35,
    runwayZ: 222,
    runwayStartX: 2280,
    runwayEndX: 2520,
    jetColor: '#0e7490',
    parkedCars: [
      { vehicleId: 'dune_cruiser', x: 2382, z: 138, yaw: Math.PI, color: '#334155' },
      { vehicleId: 'goliath_g', x: 2390, z: 138, yaw: Math.PI, color: '#1b2029' },
      { vehicleId: 'azraq_w16', x: 2410, z: 138, yaw: Math.PI, color: '#1447c8' },
      { vehicleId: 'datsun_pickup', x: 2418, z: 138, yaw: Math.PI, color: '#b31d25' },
      { vehicleId: 'saqr_verde', x: 2384, z: -20, yaw: 0, color: '#57c40e' },
      { vehicleId: 'riyadh_sedan', x: 2418, z: 22, yaw: Math.PI / 2, color: '#7f1d1d' },
    ],
  },
  dubai: {
    id: 'dubai',
    name: 'دبي',
    emoji: '🌆',
    airportName: 'مطار دبي الدولي',
    tagline: 'دبي مول · برج المستقبل · النافورة الراقصة · المارينا',
    accent: '#a78bfa',
    centerX: -2400,
    centerZ: 0,
    halfSize: 300,
    gateX: -2400,
    gateZ: 158,
    arrivalX: -2400,
    arrivalZ: 146,
    arrivalYaw: Math.PI,
    runwayY: 2.35,
    runwayZ: 222,
    runwayStartX: -2520,
    runwayEndX: -2280,
    jetColor: '#b31d25',
    parkedCars: [
      { vehicleId: 'azraq_w16', x: -2418, z: 138, yaw: Math.PI, color: '#1447c8' },
      { vehicleId: 'saqr_verde', x: -2410, z: 138, yaw: Math.PI, color: '#57c40e' },
      { vehicleId: 'german_luxury', x: -2390, z: 138, yaw: Math.PI, color: '#15181e' },
      { vehicleId: 'falcon_gt', x: -2382, z: 138, yaw: Math.PI, color: '#9aa1a9' },
      { vehicleId: 'sovereign', x: -2384, z: -30, yaw: 0, color: '#15181e' },
      { vehicleId: 'german_sport', x: -2416, z: 20, yaw: -Math.PI / 2, color: '#1d4ed8' },
    ],
  },
  kuwait: {
    id: 'kuwait',
    name: 'الكويت',
    emoji: '🇰🇼',
    airportName: 'مطار الكويت الدولي',
    tagline: 'أبراج الكويت · الأفنيوز مول · برج الحمراء · سوق المباركية',
    accent: '#34d399',
    centerX: 0,
    centerZ: 2400,
    halfSize: 300,
    gateX: 0,
    gateZ: 2558,
    arrivalX: 0,
    arrivalZ: 2546,
    arrivalYaw: Math.PI,
    runwayY: 2.35,
    runwayZ: 2622,
    runwayStartX: -120,
    runwayEndX: 120,
    jetColor: '#047857',
    parkedCars: [
      { vehicleId: 'patrol_titan', x: -18, z: 2538, yaw: Math.PI, color: '#6c737f' },
      { vehicleId: 'dune_cruiser', x: -10, z: 2538, yaw: Math.PI, color: '#334155' },
      { vehicleId: 'german_luxury', x: 10, z: 2538, yaw: Math.PI, color: '#15181e' },
      { vehicleId: 'datsun_pickup', x: 18, z: 2538, yaw: Math.PI, color: '#b31d25' },
      { vehicleId: 'sovereign', x: -14, z: 2370, yaw: 0, color: '#15181e' },
      { vehicleId: 'goliath_g', x: 16, z: 2425, yaw: Math.PI / 2, color: '#1b2029' },
    ],
  },
};

export const CITY_ORDER: CityId[] = ['riyadh', 'jeddah', 'dubai', 'kuwait'];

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
  ctx.font = 'bold 42px Arial';
  ctx.fillText(title, 256, 58);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 22px Arial';
  ctx.fillText(subtitle, 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Unmistakable modern widebody passenger airliner (facing +X).
 */
export function buildAirliner(accentColor = '#0e7490'): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.22, metalness: 0.35 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.3 });
  const trimMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.28, metalness: 0.35 });
  const wingMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.32, metalness: 0.55 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.35, metalness: 0.8 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55, metalness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.1,
    metalness: 0.9,
    emissive: '#38bdf8',
    emissiveIntensity: 0.28,
  });
  const warmWinMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fde68a',
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });

  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -15.5),
    new THREE.Vector2(0.45, -13.8),
    new THREE.Vector2(1.25, -10.5),
    new THREE.Vector2(1.85, -7.0),
    new THREE.Vector2(1.9, 6.8),
    new THREE.Vector2(1.72, 9.6),
    new THREE.Vector2(1.28, 11.8),
    new THREE.Vector2(0.68, 13.3),
    new THREE.Vector2(0.01, 14.0),
  ];
  const fuseGeo = new THREE.LatheGeometry(profile, 22);
  fuseGeo.rotateZ(-Math.PI / 2);
  const fuse = new THREE.Mesh(fuseGeo, bodyMat);
  fuse.castShadow = true;
  g.add(fuse);

  const belly = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.75, 4.1), bellyMat);
  belly.position.set(-0.2, -1.55, 0);
  g.add(belly);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.42, 3.84), trimMat);
  stripe.position.set(-0.4, 0.08, 0);
  g.add(stripe);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 2.35), glassMat);
  cockpit.position.set(11.1, 0.88, 0);
  cockpit.rotation.z = -0.34;
  g.add(cockpit);

  for (let i = -8; i <= 8; i++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 3.86), warmWinMat);
    win.position.set(i * 0.92, 0.56, 0);
    g.add(win);
  }

  const buildWingSide = (side: -1 | 1) => {
    const shape = new THREE.Shape();
    shape.moveTo(3.2, 0);
    shape.lineTo(-2.6, 0);
    shape.lineTo(-5.8, side * 14.5);
    shape.lineTo(-4.1, side * 14.8);
    shape.closePath();
    const wGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    wGeo.rotateX(Math.PI / 2);
    const wMesh = new THREE.Mesh(wGeo, wingMat);
    wMesh.position.set(0.4, -0.75, 0);
    wMesh.rotation.x = side * -0.055;
    g.add(wMesh);

    const wl = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.1, 0.16), trimMat);
    wl.position.set(-4.6, 0.95, side * 14.6);
    wl.rotation.z = 0.25;
    wl.rotation.x = side * 0.18;
    g.add(wl);

    const nav = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshBasicMaterial({ color: side === 1 ? '#22c55e' : '#ef4444' })
    );
    nav.position.set(-4.1, 0.2, side * 14.8);
    g.add(nav);

    const engGroup = new THREE.Group();
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.84, 3.8, 16), bodyMat);
    nacelle.rotation.z = Math.PI / 2;
    const intakeLip = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.12, 8, 18), metalMat);
    intakeLip.rotation.y = Math.PI / 2;
    intakeLip.position.x = 1.9;
    const fanDisk = new THREE.Mesh(new THREE.CircleGeometry(0.84, 14), darkMat);
    fanDisk.rotation.y = Math.PI / 2;
    fanDisk.position.x = 1.75;
    const exhaust = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.3, 12), metalMat);
    exhaust.rotation.z = -Math.PI / 2;
    exhaust.position.x = -2.1;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 0.28), metalMat);
    pylon.position.set(-0.2, 0.95, 0);
    engGroup.add(nacelle, intakeLip, fanDisk, exhaust, pylon);
    engGroup.position.set(1.9, -1.65, side * 5.6);
    g.add(engGroup);

    const hShape = new THREE.Shape();
    hShape.moveTo(1.6, 0);
    hShape.lineTo(-1.8, 0);
    hShape.lineTo(-3.4, side * 5.2);
    hShape.lineTo(-2.1, side * 5.4);
    hShape.closePath();
    const hGeo = new THREE.ExtrudeGeometry(hShape, { depth: 0.2, bevelEnabled: false });
    hGeo.rotateX(Math.PI / 2);
    const hMesh = new THREE.Mesh(hGeo, wingMat);
    hMesh.position.set(-12.2, 0.65, 0);
    g.add(hMesh);
  };
  buildWingSide(-1);
  buildWingSide(1);

  const finShape = new THREE.Shape();
  finShape.moveTo(2.4, 0);
  finShape.lineTo(-2.5, 0);
  finShape.lineTo(-4.8, 6.2);
  finShape.lineTo(-2.6, 6.2);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04 });
  finGeo.translate(0, 0, -0.14);
  const fin = new THREE.Mesh(finGeo, trimMat);
  fin.position.set(-11.4, 1.1, 0);
  g.add(fin);

  const wheelMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });
  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12);
  wheelGeo.rotateX(Math.PI / 2);
  const addGear = (gx: number, gz: number) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.6, 8), metalMat);
    strut.position.set(gx, -1.65, gz);
    const w1 = new THREE.Mesh(wheelGeo, wheelMat);
    w1.position.set(gx, -2.25, gz - 0.24);
    const w2 = new THREE.Mesh(wheelGeo, wheelMat);
    w2.position.set(gx, -2.25, gz + 0.24);
    g.add(strut, w1, w2);
  };
  addGear(9.8, 0);
  addGear(-1.2, -2.2);
  addGear(-1.2, 2.2);

  const noseLamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
  noseLamp.position.set(13.85, -0.3, 0);
  const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  tailBeacon.position.set(-15.5, 0.4, 0);
  g.add(noseLamp, tailBeacon);

  return g;
}

export const buildFlightJet = buildAirliner;

/** Reusable grand Airport Entrance Gatehouse + Shaded Parking Lot */
export function buildAirportEntranceComplex(
  parent: THREE.Group,
  cols: CityColliderBox[],
  offsetX: number,
  offsetZ: number,
  centerZ: number,
  airportTitle: string,
  accent: string,
  isSoftwareGl: boolean,
  dir: 1 | -1 = -1
): void {
  const M = (c: string, r = 0.55, m = 0.15, e?: string, ei = 0) =>
    new THREE.MeshStandardMaterial({
      color: c,
      roughness: r,
      metalness: m,
      ...(e ? { emissive: e, emissiveIntensity: ei } : {}),
    });

  const addBox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, collide = false) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = !isSoftwareGl && h > 2.5;
    parent.add(mesh);
    if (collide) {
      cols.push({
        minX: offsetX + x - w / 2,
        maxX: offsetX + x + w / 2,
        minZ: offsetZ + z - d / 2,
        maxZ: offsetZ + z + d / 2,
        maxY: y + h / 2,
        isBuilding: true,
      });
    }
    return mesh;
  };

  const lot = new THREE.Mesh(new THREE.PlaneGeometry(78, 38), M('#1d222b', 0.9));
  lot.rotation.x = -Math.PI / 2;
  lot.position.set(0, 0.05, centerZ + dir * 26);
  lot.receiveShadow = true;
  parent.add(lot);

  const lineMat = M('#f8fafc', 0.5, 0, '#f8fafc', 0.25);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const bx = side * (16 + i * 5.6);
      addBox(0.24, 0.05, 8.5, lineMat, bx, 0.09, centerZ + dir * 28);
    }
    addBox(22, 0.45, 9.5, M('#cbd5e1', 0.35, 0.6), side * 24.5, 4.6, centerZ + dir * 28);
    addBox(21, 0.25, 8.2, M('#0f172a', 0.25, 0.7), side * 24.5, 4.9, centerZ + dir * 28);
    for (const px of [15.5, 33.5]) {
      addBox(0.55, 4.6, 0.55, M('#475569', 0.5, 0.6), side * px, 2.3, centerZ + dir * 28, true);
    }
    const pTex = createCitySign('مواقف المطار 🅿️', 'مواقف السيارات · دخول مجاني', '#0f172a', '#facc15');
    const pSign = new THREE.Mesh(
      new THREE.PlaneGeometry(9.5, 2.5),
      new THREE.MeshStandardMaterial({ map: pTex, emissive: '#ffffff', emissiveMap: pTex, emissiveIntensity: 0.55, side: THREE.DoubleSide })
    );
    pSign.position.set(side * 24.5, 6.2, centerZ + dir * 23.2);
    pSign.rotation.y = dir === -1 ? Math.PI : 0;
    parent.add(pSign);
  }

  const gateZ = centerZ + dir * 8;
  const colMat = M('#e2e8f0', 0.3, 0.4);
  addBox(3.4, 9.5, 3.4, colMat, -13, 4.75, gateZ, true);
  addBox(3.4, 9.5, 3.4, colMat, 13, 4.75, gateZ, true);
  addBox(32, 2.6, 5.2, M('#0c1b33', 0.3, 0.45, accent, 0.22), 0, 9.6, gateZ);
  addBox(32.8, 0.45, 5.6, M(accent, 0.25, 0.5, accent, 0.85), 0, 10.95, gateZ);
  for (const side of [-1, 1]) {
    const booth = addBox(2.2, 2.8, 2.4, M('#334155', 0.4, 0.5), side * 9.5, 1.4, gateZ, true);
    void booth;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.2, 0.2), M('#ef4444', 0.4));
    arm.position.set(side * 5.8, 3.2, gateZ);
    arm.rotation.z = side * -0.55;
    parent.add(arm);
  }
  const gTex = createCitySign(`بوابة ${airportTitle} ✈️`, 'المدخل الرئيسي · صالة المغادرة والبوابات', '#082f49', accent);
  const gSign = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 5.2),
    new THREE.MeshStandardMaterial({ map: gTex, emissive: '#ffffff', emissiveMap: gTex, emissiveIntensity: 0.72, side: THREE.DoubleSide })
  );
  gSign.position.set(0, 9.6, gateZ - 2.7);
  gSign.rotation.y = Math.PI;
  parent.add(gSign);
  const gSignBack = gSign.clone();
  gSignBack.position.z = gateZ + 2.7;
  gSignBack.rotation.y = 0;
  parent.add(gSignBack);

  const bolMat = M(accent, 0.25, 0.3, accent, 1.1);
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 1.25, 8), bolMat);
      b.position.set(side * 8.2, 0.62, gateZ + dir * (5 + i * 4.5));
      parent.add(b);
    }
  }

  for (let cx = -6; cx <= 6; cx += 2.4) {
    addBox(1.2, 0.05, 3.8, lineMat, cx, 0.09, gateZ + dir * 14);
  }
}

export interface OtherCitiesSystem {
  groups: Record<'jeddah' | 'dubai' | 'kuwait', THREE.Group>;
  colliders: Record<'jeddah' | 'dubai' | 'kuwait', CityColliderBox[]>;
  shopTriggers: Record<'jeddah' | 'dubai' | 'kuwait', CityShopTrigger[]>;
  update: (elapsed: number, activeCity: CityId, nightFactor?: number, playerX?: number, playerZ?: number) => void;
  getTrafficColliders: (city: CityId) => Array<{ x: number; z: number; yaw: number; hl: number; hw: number }>;
  getNpcPositions: () => Array<{ x: number; z: number }>;
  getDistrict: (city: CityId, x: number, z: number) => string | null;
}

const SHOP_ACTIONS: Record<CityShopCategory, { prompt: string; sub: string }> = {
  bank: { prompt: 'اسحب فلوس 💵', sub: '+1,000 عملة · خدمات مصرفية' },
  grocery: { prompt: 'اشترِ أكل ومشروبات 🛒', sub: 'طاقة كاملة وحيوية' },
  cafe: { prompt: 'اطلب قهوة مختصة ☕', sub: 'جلسة مميزة على الواجهة' },
  restaurant: { prompt: 'اطلب وجبة ساخنة 🍽️', sub: 'تعافٍ كامل + تجربة المطعم' },
  pharmacy: { prompt: 'خذ علاج ودواء 💊', sub: 'استعادة صحة كاملة مجاناً' },
  showroom: { prompt: 'افتح معرض السيارات 🏎️', sub: 'استعرض واشترِ وعدّل سياراتك' },
  boutique: { prompt: 'تسوّق وغيّر لبسك 👕', sub: 'افتح متجر الملابس والشخصية' },
  barber: { prompt: 'قص شعر وشكل جديد 💈', sub: 'افتح تعديل الشخصية' },
  gas: { prompt: 'عبّي بنزين وصلّح السيارة ⛽', sub: 'تعبئة + صيانة فورية' },
};

export function buildOtherCities(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  contactShadowTex?: THREE.Texture,
  plateTex?: THREE.Texture
): OtherCitiesSystem {
  const groups: Record<'jeddah' | 'dubai' | 'kuwait', THREE.Group> = {
    jeddah: new THREE.Group(),
    dubai: new THREE.Group(),
    kuwait: new THREE.Group(),
  };
  const colliders: Record<'jeddah' | 'dubai' | 'kuwait', CityColliderBox[]> = {
    jeddah: [],
    dubai: [],
    kuwait: [],
  };
  const shopTriggers: Record<'jeddah' | 'dubai' | 'kuwait', CityShopTrigger[]> = {
    jeddah: [],
    dubai: [],
    kuwait: [],
  };
  const animators: Record<'jeddah' | 'dubai' | 'kuwait', Array<(elapsed: number, night: number, px: number, pz: number) => void>> = {
    jeddah: [],
    dubai: [],
    kuwait: [],
  };
  const trafficCars: Record<'jeddah' | 'dubai' | 'kuwait', Array<{
    visual: VehicleVisual;
    dir: 1 | -1;
    hl: number;
    hw: number;
    ox: number;
    oz: number;
  }>> = {
    jeddah: [],
    dubai: [],
    kuwait: [],
  };

  const npcRoots: THREE.Group[] = [];
  const _npcScratch = new THREE.Vector3();
  const fallbackShadow = contactShadowTex ?? new THREE.CanvasTexture(document.createElement('canvas'));

  const M = (c: string, r = 0.5, m = 0.12, e?: string, ei = 0) =>
    new THREE.MeshStandardMaterial({
      color: c,
      roughness: r,
      metalness: m,
      ...(e ? { emissive: e, emissiveIntensity: ei } : {}),
    });

  const addPalm = (parent: THREE.Group, x: number, z: number, s = 1) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.38 * s, 6.8 * s, 7), M('#785233', 0.9));
    trunk.position.set(x, 3.4 * s, z);
    parent.add(trunk);
    const leafMat = M('#16a34a', 0.8);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.58 * s, 0.14 * s, 3.5 * s), leafMat);
      leaf.position.set(x + Math.cos(a) * 1.45 * s, 6.6 * s, z + Math.sin(a) * 1.45 * s);
      leaf.rotation.y = -a + Math.PI / 2;
      leaf.rotation.x = 0.32;
      parent.add(leaf);
    }
  };

  const addBeachUmbrella = (parent: THREE.Group, x: number, z: number, color: string) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.1, 6), M('#cbd5e1', 0.4, 0.6));
    pole.position.set(x, 1.55, z);
    const top = new THREE.Mesh(new THREE.ConeGeometry(2.1, 0.65, 8), M(color, 0.65));
    top.position.set(x, 3.05, z);
    const lounger = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.25, 2.0), M('#f8fafc', 0.6));
    lounger.position.set(x + 0.95, 0.35, z);
    parent.add(pole, top, lounger);
  };

  const addStreetLamp = (parent: THREE.Group, x: number, z: number, accent = '#fde68a') => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 7.8, 6), M('#1e293b', 0.35, 0.78));
    pole.position.set(x, 3.9, z);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.15, 0.18), M('#334155', 0.35, 0.75));
    arm.position.set(x + (x < 0 ? 0.6 : -0.6), 7.6, z);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.45), M('#fef9c3', 0.1, 0, accent, 1.5));
    bulb.position.set(x + (x < 0 ? 1.1 : -1.1), 7.45, z);
    parent.add(pole, arm, bulb);
  };

  /** Working Red/Yellow/Green Traffic Signal gantry matching Riyadh! */
  const addTrafficLight = (parent: THREE.Group, anims: Array<(t: number, n: number, px: number, pz: number) => void>, z: number) => {
    const redMat = M('#450a0a', 0.2, 0.1, '#ef4444', 0.1);
    const yelMat = M('#451a03', 0.2, 0.1, '#facc15', 0.1);
    const grnMat = M('#052e16', 0.2, 0.1, '#22c55e', 1.8);
    const mastMat = M('#1e293b', 0.35, 0.8);
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 7.8, 8), mastMat);
      pole.position.set(side * 18.2, 3.9, z);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.28, 0.28), mastMat);
      beam.position.set(side * 14, 7.4, z);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.8, 0.7), M('#090d16', 0.4, 0.5));
      housing.position.set(side * 11, 7.2, z);
      const r = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), redMat);
      r.position.set(side * 11, 8.0, z + (side > 0 ? 0.34 : -0.34));
      const y = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), yelMat);
      y.position.set(side * 11, 7.2, z + (side > 0 ? 0.34 : -0.34));
      const gn = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), grnMat);
      gn.position.set(side * 11, 6.4, z + (side > 0 ? 0.34 : -0.34));
      parent.add(pole, beam, housing, r, y, gn);
    }
    anims.push((t) => {
      const phase = t % 18;
      redMat.emissiveIntensity = phase < 6 ? 2.4 : 0.08;
      yelMat.emissiveIntensity = phase >= 6 && phase < 8 ? 2.4 : 0.08;
      grnMat.emissiveIntensity = phase >= 8 ? 2.4 : 0.08;
    });
  };

  /** Animated walking pedestrian NPC strolling smoothly along sidewalks! */
  const addPedestrian = (
    parent: THREE.Group,
    anims: Array<(t: number, n: number, px: number, pz: number) => void>,
    x: number,
    zStart: number,
    zEnd: number,
    speed: number,
    phase: number,
    shirtHex: string,
    pantsHex: string
  ) => {
    const npc = new THREE.Group();
    const skinMat = M('#d6a374', 0.75);
    const shirtMat = M(shirtHex, 0.72);
    const pantsMat = M(pantsHex, 0.8);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), skinMat);
    head.position.y = 1.62;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.28), shirtMat);
    torso.position.y = 1.18;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 0.18), pantsMat);
    legL.position.set(-0.13, 0.44, 0);
    const legR = legL.clone();
    legR.position.x = 0.13;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.14), shirtMat);
    armL.position.set(-0.34, 1.14, 0);
    const armR = armL.clone();
    armR.position.x = 0.34;
    npc.add(head, torso, legL, legR, armL, armR);
    parent.add(npc);
    npcRoots.push(npc);
    const span = Math.max(10, Math.abs(zEnd - zStart));
    const minZ = Math.min(zStart, zEnd);
    anims.push((t) => {
      const cycle = ((t * speed + phase) % (span * 2));
      const goingForward = cycle < span;
      const z = goingForward ? minZ + cycle : minZ + span * 2 - cycle;
      npc.position.set(x, 0.08, z);
      npc.rotation.y = goingForward ? 0 : Math.PI;
      const swing = Math.sin(t * speed * 3.8 + phase) * 0.48;
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      armL.rotation.x = -swing * 0.8;
      armR.rotation.x = swing * 0.8;
    });
  };

  const addYacht = (parent: THREE.Group, anims: Array<(t: number, n: number, px: number, pz: number) => void>, x: number, z: number, rot: number, accent: string) => {
    const y = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.5, 15.2), M('#f8fafc', 0.2, 0.28));
    hull.position.y = 0.55;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.7, 7.2), M('#e2e8f0', 0.25, 0.25));
    cabin.position.set(0, 1.9, -0.4);
    const win = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.65, 5.6), M('#0ea5e9', 0.08, 0.88, '#38bdf8', 0.48));
    win.position.set(0, 2.0, -0.2);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.35, 14.8), M(accent, 0.25, 0.35));
    stripe.position.y = 0.9;
    y.add(hull, cabin, win, stripe);
    y.position.set(x, 0.25, z);
    y.rotation.y = rot;
    parent.add(y);
    anims.push((t) => {
      y.position.y = 0.2 + Math.sin(t * 1.4 + z * 0.08) * 0.24;
      y.rotation.z = Math.sin(t * 1.1 + x * 0.1) * 0.035;
    });
  };

  /**
   * OPEN WALK-IN ENTERABLE SHOP with real hollow room, tiled floor, glowing ceiling light,
   * category-specific furniture (ATM/counter/shelves/espresso/turntable/barber chairs),
   * and live CityShopTrigger!
   */
  const addEnterableShop = (
    parent: THREE.Group,
    cols: CityColliderBox[],
    triggers: CityShopTrigger[],
    city: 'jeddah' | 'dubai' | 'kuwait',
    ox: number,
    oz: number,
    x: number,
    z: number,
    rotY: number,
    w: number,
    h: number,
    d: number,
    wall: string,
    accent: string,
    title: string,
    sub: string,
    category: CityShopCategory,
    shopId: string
  ) => {
    const sg = new THREE.Group();
    sg.position.set(x, 0, z);
    sg.rotation.y = rotY;
    const wallT = 0.8;
    const wallMat = M(wall, 0.42, 0.18);
    const floorMat = M('#e2e8f0', 0.3, 0.12);
    const accentMat = M(accent, 0.28, 0.35, accent, 0.55);

    if (category === 'gas') {
      // Drive-through shaded fuel station canopy + glowing pumps
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), accentMat);
      roof.position.set(0, 6.2, 0);
      sg.add(roof);
      for (const px of [-w * 0.38, w * 0.38]) {
        for (const pz of [-d * 0.32, d * 0.32]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.85, 6.2, 0.85), M('#e2e8f0', 0.4, 0.4));
          col.position.set(px, 3.1, pz);
          sg.add(col);
        }
      }
      for (const px of [-4.5, 4.5]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 1.0), M('#f8fafc', 0.3, 0.2));
        pump.position.set(px, 1.15, 0);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 1.05), M('#0f172a', 0.1, 0.5, accent, 0.7));
        screen.position.set(px, 1.65, 0);
        sg.add(pump, screen);
      }
      const tex = createCitySign(title, sub, '#0b1526', accent);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(w * 0.9, 14), 2.8),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.78, side: THREE.DoubleSide })
      );
      sign.position.set(0, 6.2, d / 2 + 0.15);
      sg.add(sign);
    } else {
      // Hollow walk-in room: tiled floor, back wall, left wall, right wall, open glass front!
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, d - 0.4), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0.08;
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), wallMat);
      back.position.set(0, h / 2, -d / 2 + wallT / 2);
      back.castShadow = !isSoftwareGl;
      const left = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), wallMat);
      left.position.set(-w / 2 + wallT / 2, h / 2, 0);
      left.castShadow = !isSoftwareGl;
      const right = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), wallMat);
      right.position.set(w / 2 - wallT / 2, h / 2, 0);
      right.castShadow = !isSoftwareGl;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.85, d + 0.4), wallMat);
      roof.position.set(0, h - 0.3, 0);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.55, d + 0.7), accentMat);
      trim.position.set(0, h + 0.3, 0);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.45, 2.8), accentMat);
      awning.position.set(0, 5.2, d / 2 + 1.2);
      const ceilLamp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.25, d * 0.42), M('#ffffff', 0.1, 0, '#fef9c3', 1.6));
      ceilLamp.position.set(0, h - 0.85, 0);
      // Open doorway side glass panels (leaving wide 7m walk-in entrance open!)
      const sideW = Math.max(1.5, (w - 8.2) / 2);
      const glassMat = M('#0c1e33', 0.08, 0.85, '#38bdf8', 0.28);
      glassMat.transparent = true;
      glassMat.opacity = 0.52;
      const gL = new THREE.Mesh(new THREE.BoxGeometry(sideW, 4.8, 0.18), glassMat);
      gL.position.set(-w / 2 + sideW / 2 + 0.2, 2.4, d / 2 - 0.1);
      const gR = new THREE.Mesh(new THREE.BoxGeometry(sideW, 4.8, 0.18), glassMat);
      gR.position.set(w / 2 - sideW / 2 - 0.2, 2.4, d / 2 - 0.1);

      const tex = createCitySign(title, sub, '#0b1526', accent);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(w * 0.92, 15), 3.3),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.82, side: THREE.DoubleSide })
      );
      sign.position.set(0, h - 1.5, d / 2 + 0.28);

      // Furnished Interior Props by Category!
      const counter = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 1.3, 1.6), M(category === 'bank' ? '#f8fafc' : '#78350f', 0.35, 0.2));
      counter.position.set(0, 0.7, -d * 0.22);
      sg.add(floor, back, left, right, roof, trim, awning, ceilLamp, gL, gR, sign, counter);

      if (category === 'bank') {
        for (const ax of [-w * 0.28, w * 0.28]) {
          const atm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.85), M('#1e293b', 0.3, 0.6));
          atm.position.set(ax, 1.1, -d * 0.38);
          const scr = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 0.9), M('#22c55e', 0.1, 0, '#4ade80', 1.2));
          scr.position.set(ax, 1.45, -d * 0.38);
          sg.add(atm, scr);
        }
      } else if (category === 'grocery' || category === 'pharmacy' || category === 'boutique') {
        const shelfCols = category === 'pharmacy' ? ['#22c55e', '#f8fafc'] : category === 'boutique' ? ['#ec4899', '#38bdf8'] : ['#ef4444', '#facc15', '#22c55e'];
        for (let i = -1; i <= 1; i += 2) {
          const rack = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.6, d * 0.45), M(shelfCols[(i + 2) % shelfCols.length], 0.45));
          rack.position.set(i * (w * 0.28), 1.35, -0.5);
          sg.add(rack);
        }
      } else if (category === 'cafe' || category === 'restaurant') {
        for (const tx of [-w * 0.28, w * 0.28]) {
          const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.15, 12), M('#f8fafc', 0.3));
          tbl.position.set(tx, 0.95, 1.6);
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 0.95, 8), M('#1e293b', 0.4, 0.7));
          leg.position.set(tx, 0.48, 1.6);
          sg.add(tbl, leg);
        }
      } else if (category === 'showroom') {
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.35, 22), M('#0f172a', 0.2, 0.7, accent, 0.45));
        ped.position.set(0, 0.2, 0.5);
        sg.add(ped);
      } else if (category === 'barber') {
        for (const cx of [-2.8, 2.8]) {
          const chair = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 1.2), M('#dc2626', 0.45));
          chair.position.set(cx, 0.65, -d * 0.1);
          sg.add(chair);
        }
      }

      // Add colliders for BACK, LEFT, and RIGHT walls ONLY — keeping doorway & interior WIDE OPEN!
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const pushLocalBox = (lx: number, lz: number, bw: number, bd: number) => {
        const wx = ox + x + lx * cosR + lz * sinR;
        const wz = oz + z - lx * sinR + lz * cosR;
        const turned = Math.abs(sinR) > 0.7;
        const cw = turned ? bd : bw;
        const cd = turned ? bw : bd;
        cols.push({
          minX: wx - cw / 2,
          maxX: wx + cw / 2,
          minZ: wz - cd / 2,
          maxZ: wz + cd / 2,
          maxY: h,
          isBuilding: true,
        });
      };
      pushLocalBox(0, -d / 2 + wallT / 2, w, wallT);
      pushLocalBox(-w / 2 + wallT / 2, 0, wallT, d);
      pushLocalBox(w / 2 - wallT / 2, 0, wallT, d);
      // v30: vehicle-only full footprint — walk in on foot, never drive in.
      const turnedV = Math.abs(Math.sin(rotY)) > 0.7;
      const vhw = (turnedV ? d : w) / 2;
      const vhd = (turnedV ? w : d) / 2;
      cols.push({
        minX: ox + x - vhw, maxX: ox + x + vhw,
        minZ: oz + z - vhd, maxZ: oz + z + vhd,
        maxY: h, isBuilding: true, vehicleOnly: true,
      });
    }

    parent.add(sg);

    const action = SHOP_ACTIONS[category];
    triggers.push({
      id: shopId,
      city,
      name: title,
      category,
      x: ox + x,
      z: oz + z,
      radius: category === 'gas' ? 12 : Math.max(w, d) * 0.56,
      promptLabel: action.prompt,
      sublabel: `${title} · ${action.sub}`,
    });
  };

  /** REAL sculpted GTA-6–grade moving traffic cars using buildVehicleModel (simplified for smooth mobile FPS + solid collisions & yielding)! */
  const addRealTraffic = (
    cityId: 'jeddah' | 'dubai' | 'kuwait',
    ox: number,
    oz: number,
    parent: THREE.Group,
    anims: Array<(t: number, n: number, px: number, pz: number) => void>,
    laneX: number,
    dir: 1 | -1,
    fleet: Array<{ id: string; color: string }>,
    stopLightZ: number
  ) => {
    const visuals: Array<{
      visual: VehicleVisual;
      speed: number;
      z: number;
      spin: number;
      hl: number;
      hw: number;
    }> = [];
    const span = 420;
    fleet.forEach((item, idx) => {
      const spec = getVehicleSpec(item.id);
      const visual = buildVehicleModel(spec, item.color, fallbackShadow, true, plateTex);
      visual.root.rotation.y = dir === 1 ? 0 : Math.PI;
      const startZ = ((idx * (span / Math.max(1, fleet.length))) % span) - span / 2;
      visual.root.position.set(laneX, 0.04, startZ);
      parent.add(visual.root);
      const hl = spec.length / 2;
      const hw = spec.width / 2;
      visuals.push({ visual, speed: 14 + (idx % 3) * 3.0, z: startZ, spin: 0, hl, hw });
      trafficCars[cityId].push({ visual, dir, hl, hw, ox, oz });
    });

    let lastT = -1;
    anims.push((t, night, px, pz) => {
      const dt = lastT < 0 ? 0.016 : Math.min(0.05, Math.max(0, t - lastT));
      lastT = t;
      const isRed = (t % 18) < 6;
      const localPx = px - ox;
      const localPz = pz - oz;
      for (const v of visuals) {
        let blocked = false;
        // Stop cleanly for red light before the stop line
        if (isRed) {
          const distLight = (stopLightZ - v.z) * dir;
          if (distLight > 8 && distLight < 22) blocked = true;
        }
        // Yield cleanly to player (on foot or driving) directly ahead in the lane!
        const lat = Math.abs(localPx - laneX);
        if (lat < v.hw + 2.4) {
          const ahead = (localPz - v.z) * dir;
          if (ahead > 0 && ahead < v.hl + 10.5) blocked = true;
        }
        // Keep safe spacing behind the next car in the same lane
        for (const o of visuals) {
          if (o === v) continue;
          let gap = (o.z - v.z) * dir;
          if (gap < -span / 2) gap += span;
          if (gap > span / 2) gap -= span;
          if (gap > 0 && gap < v.hl + o.hl + 5.5) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          v.z += v.speed * dir * dt;
          if (v.z > span / 2) v.z -= span;
          if (v.z < -span / 2) v.z += span;
          v.spin += v.speed * dt * 2.2;
        }
        v.visual.root.position.set(laneX, 0.04, v.z);
        v.visual.setLights(night > 0.35, blocked, night);
        v.visual.updateWheels(0, v.spin);
      }
    });
  };

  const setupCity = (id: 'jeddah' | 'dubai' | 'kuwait') => {
    const meta = CITIES[id];
    const g = groups[id];
    g.position.set(meta.centerX, 0, meta.centerZ);
    g.visible = false;
    const cols = colliders[id];
    const trigs = shopTriggers[id];
    const anims = animators[id];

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
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.78, side: THREE.DoubleSide })
      );
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      g.add(mesh);
    };

    // Expansive bright sunlit coastal ground
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(760, 760),
      M(id === 'jeddah' ? '#e5d4b3' : id === 'kuwait' ? '#dfd0b2' : '#2c3442', 0.88)
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    g.add(ground);

    // Asphalt boulevard network + crisp sidewalks & curbs!
    const asphalt = M('#1b2029', 0.84);
    const sidewalkMat = M('#cbd5e1', 0.78);
    const stripeMat = M('#f8fafc', 0.55, 0, '#f8fafc', 0.2);
    const yellowMat = M('#facc15', 0.45, 0, '#facc15', 0.28);
    const addRoad = (w: number, d: number, x: number, z: number, vertical: boolean) => {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), asphalt);
      r.rotation.x = -Math.PI / 2;
      r.position.set(x, 0.04, z);
      r.receiveShadow = true;
      g.add(r);
      const steps = Math.floor((vertical ? d : w) / 14);
      for (let i = -steps / 2; i <= steps / 2; i++) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(vertical ? 0.35 : 5.5, vertical ? 5.5 : 0.35), stripeMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(vertical ? x : x + i * 14, 0.06, vertical ? z + i * 14 : z);
        g.add(dash);
      }
      // Sidewalks flanking the boulevard
      if (vertical) {
        box(7, 0.2, d, sidewalkMat, x - w / 2 - 3.5, 0.1, z);
        box(7, 0.2, d, sidewalkMat, x + w / 2 + 3.5, 0.1, z);
      }
    };

    addRoad(34, 440, 0, -45, true);
    addRoad(340, 28, 10, 100, false);
    addRoad(340, 28, 10, -15, false);
    addRoad(320, 26, 15, -135, false);

    // Streetlamps & cycling traffic signals
    for (let z = -205; z <= 105; z += 36) {
      addStreetLamp(g, -18.5, z, meta.accent);
      addStreetLamp(g, 18.5, z, meta.accent);
    }
    addTrafficLight(g, anims, 100);
    addTrafficLight(g, anims, -15);
    addTrafficLight(g, anims, -135);

    // Real sculpted GTA-6–grade cars cruising BOTH lanes (solid + yielding)!
    addRealTraffic(
      id,
      meta.centerX,
      meta.centerZ,
      g,
      anims,
      -8.0,
      1,
      [
        { id: 'azraq_w16', color: '#1447c8' },
        { id: 'saqr_verde', color: '#57c40e' },
        { id: 'goliath_g', color: '#181c24' },
        { id: 'german_sport', color: '#dc2626' },
        { id: 'dune_cruiser', color: '#f8fafc' },
        { id: 'datsun_pickup', color: '#b31d25' },
      ],
      -15
    );
    addRealTraffic(
      id,
      meta.centerX,
      meta.centerZ,
      g,
      anims,
      8.0,
      -1,
      [
        { id: 'sovereign', color: '#0f172a' },
        { id: 'falcon_gt', color: '#cbd5e1' },
        { id: 'patrol_titan', color: '#64748b' },
        { id: 'german_luxury', color: '#1e3a8a' },
        { id: 'riyadh_sedan', color: '#7f1d1d' },
        { id: 'range_luxe', color: '#065f46' },
      ],
      -15
    );

    // Bustling animated walking pedestrians strictly on sidewalks & waterfront (never crossing traffic lanes!)
    const pedColors: Array<[string, string]> = [
      ['#f8fafc', '#1e293b'],
      ['#38bdf8', '#0f172a'],
      ['#ef4444', '#334155'],
      ['#facc15', '#1f2937'],
      ['#10b981', '#0f172a'],
      ['#a78bfa', '#1e293b'],
    ];
    pedColors.forEach(([s, p], i) => {
      // Split spans cleanly between the cross-roads at z=-135, z=-15, and z=100!
      const bandMin = i % 2 === 0 ? 4 : -116;
      const bandMax = i % 2 === 0 ? 82 : -34;
      addPedestrian(g, anims, -20.5, bandMin, bandMax, 1.9 + (i % 3) * 0.35, i * 27, s, p);
      addPedestrian(g, anims, 20.5, bandMin, bandMax, 1.8 + (i % 2) * 0.4, i * 41 + 9, p, s);
      addPedestrian(g, anims, -54, bandMin, bandMax, 1.75 + (i % 3) * 0.3, i * 23, s, '#334155');
    });

    // Shared Airport Complex (Runway + Sleek Airliner + Terminal + Gatehouse + Parking!)
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(250, 28), M('#161a21', 0.9));
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(0, 0.06, 222);
    runway.receiveShadow = true;
    g.add(runway);
    for (let x = -112; x <= 112; x += 18) box(9, 0.06, 0.75, stripeMat, x, 0.09, 222);
    for (const zz of [209, 235]) box(250, 0.06, 0.65, yellowMat, 0, 0.09, zz);

    const termAccent = id === 'jeddah' ? '#0e7490' : id === 'dubai' ? '#4c1d95' : '#065f46';
    box(98, 15, 24, M('#e2e8f0', 0.3, 0.32), 0, 7.5, 184, true);
    box(104, 2.4, 28, M(termAccent, 0.25, 0.45, meta.accent, 0.22), 0, 16, 184);
    box(64, 9, 0.4, M('#0f172a', 0.1, 0.85, '#38bdf8', 0.28), 0, 5.2, 171.8);
    addSign(
      `${meta.airportName} ✈️`,
      'صالة المغادرة والوصول · بوابات الرحلات الدولية',
      id === 'jeddah' ? '#082f49' : id === 'dubai' ? '#2e1065' : '#022c22',
      meta.accent,
      46,
      0,
      12,
      171.5,
      Math.PI
    );
    box(6, 32, 6, M('#cbd5e1', 0.35, 0.35), 62, 16, 188, true);
    box(11.5, 5, 11.5, M(termAccent, 0.25, 0.5), 62, 34, 188);

    buildAirportEntranceComplex(g, cols, meta.centerX, meta.centerZ, 166, meta.airportName, meta.accent, isSoftwareGl);

    const jetParked = buildAirliner(meta.jetColor);
    jetParked.position.set(-58, 2.45, 200);
    jetParked.rotation.y = 0.08;
    g.add(jetParked);
    const jetLoop = buildAirliner(id === 'dubai' ? '#1447c8' : '#b31d25');
    g.add(jetLoop);
    // Ordered flight loop (v29.27): hold -> accelerating roll -> rotate ->
    // liftoff -> climb -> bank away -> approach (same direction) -> flare
    // -> touchdown -> decelerating rollout -> taxi clear. No head-on flip,
    // no constant speed, resets only far away / parked clear.
    anims.push((elapsed) => {
      const sm = (u: number) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
      const t = (elapsed % 56) / 56;
      if (t < 0.07) { jetLoop.position.set(-118, 2.35, 222); jetLoop.rotation.set(0, 0, 0); }
      else if (t < 0.24) { const u = (t - 0.07) / 0.17;
        jetLoop.position.set(-118 + u * u * 168, 2.35, 222);
        jetLoop.rotation.set(0, 0, sm((u - 0.82) / 0.18) * 0.10); }
      else if (t < 0.42) { const u = (t - 0.24) / 0.18;
        jetLoop.position.set(50 + u * 220, 2.35 + sm(u) * 84, 222 - sm(u) * 52);
        jetLoop.rotation.set(-sm(u) * 0.16, sm(u) * 0.28, 0.10 + sm(Math.min(1, u * 2)) * 0.10); }
      else if (t < 0.52) { jetLoop.position.set(420, 130, 60); jetLoop.rotation.set(0, 0.3, 0.12); }
      else if (t < 0.72) { const u = (t - 0.52) / 0.20;
        jetLoop.position.set(-330 + u * 238, 2.35 + (1 - sm(u)) * 66, 222);
        jetLoop.rotation.set(0, 0, 0.045 + (1 - u) * 0.03); }
      else if (t < 0.78) { const u = (t - 0.72) / 0.06;
        jetLoop.position.set(-92 + u * 36, 2.35 + (1 - sm(u)) * 2.2, 222);
        jetLoop.rotation.set(0, 0, 0.075 - sm(u) * 0.075); }
      else if (t < 0.92) { const u = (t - 0.78) / 0.14;
        jetLoop.position.set(-56 + (1 - (1 - u) * (1 - u)) * 150, 2.35, 222);
        jetLoop.rotation.set(0, 0, 0); }
      else { const u = sm((t - 0.92) / 0.08);
        jetLoop.position.set(94 + u * 24, 2.35, 222 - u * 18);
        jetLoop.rotation.set(0, u * 0.9, 0); }
    });

    // =========================================================================
    //  JEDDAH — البحر الأحمر + نافورة الملك فهد + رد سي مول + البلد + برج جدة
    // =========================================================================
    if (id === 'jeddah') {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(240, 680), M('#0284c7', 0.1, 0.55, '#0ea5e9', 0.28));
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(-195, -0.1, -10);
      g.add(sea);
      box(22, 0.4, 520, M('#f0dbb0', 0.9), -76, 0.2, -10);
      box(24, 0.65, 520, M('#e7dcc8', 0.72), -56, 0.32, -10);
      box(1.5, 1.5, 520, M('#cbd5e1', 0.55), -68.5, 0.75, -10, true);
      for (let z = -220; z <= 105; z += 24) {
        addPalm(g, -48, z, 1.25);
        addPalm(g, 22, z, 1.1);
      }
      for (let z = -150; z <= 60; z += 34) addBeachUmbrella(g, -78, z, z % 68 === 0 ? '#0ea5e9' : '#f43f5e');

      // King Fahd's Fountain
      const fBase = new THREE.Mesh(new THREE.CylinderGeometry(10, 15, 2.4, 22), M('#e2e8f0', 0.4));
      fBase.position.set(-132, 1.0, -15);
      g.add(fBase);
      const fCore = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 4.2, 92, 16),
        new THREE.MeshBasicMaterial({ color: '#f0f9ff', transparent: true, opacity: 0.85 })
      );
      const fMist = new THREE.Mesh(
        new THREE.SphereGeometry(10, 14, 12),
        new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.45 })
      );
      g.add(fCore, fMist);
      anims.push((t) => {
        const p = 0.9 + Math.sin(t * 2.4) * 0.12;
        fCore.scale.set(1, p, 1);
        fCore.position.set(-132, 46 * p, -15);
        fMist.position.set(-132, 92 * p, -15);
        fMist.scale.setScalar(0.88 + Math.sin(t * 3.1) * 0.18);
      });
      addYacht(g, anims, -96, -80, 0.15, '#0284c7');
      addYacht(g, anims, -108, 44, -0.2, '#b31d25');
      addSign('كورنيش جدة 🌊', 'نافورة الملك فهد · البحر الأحمر', '#082f49', '#38bdf8', 26, -42, 7.5, -15, Math.PI / 2);

      // Red Sea Mall
      box(78, 17, 46, M('#f1f5f9', 0.35, 0.25), 76, 8.5, 42, true);
      box(82, 2.2, 50, M('#0284c7', 0.28, 0.4, '#38bdf8', 0.35), 76, 17.8, 42);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(16, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        M('#38bdf8', 0.12, 0.85, '#0284c7', 0.35)
      );
      dome.position.set(76, 18.2, 42);
      g.add(dome);
      addSign('رد سي مول 🛍️', 'أكبر مولات جدة · مطاعم · سينما · ماركات', '#082f49', '#38bdf8', 38, 76, 13, 65.5, 0);

      // Al-Balad
      const baladColors = ['#f3e5cc', '#ebd4b0', '#e6c9a2'];
      const woodMat = M('#7c4a2d', 0.82);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          const bx = 56 + c * 28;
          const bz = -68 + r * 28;
          const bh = 18 + ((r + c) % 3) * 5;
          box(19, bh, 19, M(baladColors[(r + c) % 3], 0.88), bx, bh / 2, bz, true);
          box(5.8, 4.6, 2.3, woodMat, bx - 9.7, bh * 0.55, bz);
          box(5.8, 4.6, 2.3, woodMat, bx, bh * 0.55, bz + 9.7);
          box(20, 1.2, 20, M('#92400e', 0.8), bx, bh + 0.6, bz);
        }
      }
      addSign('جدة التاريخية — البلد', 'البيوت التراثية والرواشين وباب مكة', '#451a03', '#facc15', 28, 84, 13, -32, 0);

      // Jeddah Tower
      const jGlass = M('#1e3a5f', 0.12, 0.9, '#38bdf8', 0.28);
      box(38, 52, 38, jGlass, 108, 26, -165, true);
      box(28, 48, 28, jGlass, 108, 76, -165);
      box(18, 44, 18, jGlass, 108, 122, -165);
      const jSpire = new THREE.Mesh(new THREE.ConeGeometry(9.5, 52, 6), M('#cbd5e1', 0.18, 0.92, '#38bdf8', 0.25));
      jSpire.position.set(108, 170, -165);
      g.add(jSpire);
      addSign('برج جدة', 'أيقونة ساحل البحر الأحمر', '#082f49', '#38bdf8', 26, 108, 19, -145.5, 0);

      // 9 Enterable Walk-In Shops!
      addEnterableShop(g, cols, trigs, 'jeddah', meta.centerX, meta.centerZ, -34, 72, Math.PI / 2, 20, 11, 16, '#f8fafc', '#0284c7', 'بنك جدة 🏦', 'صراف · خدمات مصرفية', 'bank', 'jed_bank');
      addEnterableShop(g, cols, trigs, 'jeddah', meta.centerX, meta.centerZ, -34, 42, Math.PI / 2, 20, 9.5, 16, '#fef3c7', '#16a34a', 'سوبرماركت الكورنيش 🛒', 'بقالة · 24 ساعة', 'grocery', 'jed_grocery');
      addEnterableShop(g, cols, trigs, 'jeddah', meta.centerX, meta.centerZ, -34, 14, Math.PI / 2, 18, 9, 16, '#fde68a', '#b45309', 'كافيه البحر ☕', 'قهوة مختصة · إطلالة', 'cafe', 'jed_cafe');
      addEnterableShop(g, cols, trigs, 'jeddah', meta.centerX, meta.centerZ, -34, -46, Math.PI / 2, 20, 9.5, 16, '#f1f5f9', '#dc2626', 'مطعم الأسماك 🐟', 'مأكولات بحرية طازجة', 'restaurant', 'jed_food');
      addEnterableShop(g, cols, trigs, 'jeddah', meta.centerX, meta.centerZ, -34, -76, Math.PI / 2, 18, 9, 16, '#ecfdf5', '#10b981', 'صيدلية الشاطئ 💊', 'أدوية · رعاية كاملة', 'pharmacy', 'jed_pharm');
      addEnterableShop(g, cols, trigs, 'jeddah', meta.centerX, meta.centerZ, -34, -106, Math.PI / 2, 22, 10.5, 16, '#111827', '#38bdf8', 'معرض جدة للسيارات 🏎️', 'سوبركار · دفع رباعي', 'showroom', 'jed_showroom');
      addEnterableShop(g, cols, trigs, 'jeddah', meta.centerX, meta.centerZ, 34, 72, -Math.PI / 2, 18, 9.5, 16, '#fdf2f8', '#ec4899', 'بوتيك رد سي 👕', 'أزياء وملابس حديثة', 'boutique', 'jed_boutique');
      addEnterableShop(g, cols, trigs, 'jeddah', meta.centerX, meta.centerZ, 34, -104, -Math.PI / 2, 18, 8.8, 16, '#f1f5f9', '#f59e0b', 'حلاق الأندلس 💈', 'قصات وعناية', 'barber', 'jed_barber');
      addEnterableShop(g, cols, trigs, 'jeddah', meta.centerX, meta.centerZ, 68, 125, Math.PI, 26, 7, 16, '#0f172a', '#0ea5e9', 'محطة وقود جدة ⛽', 'وقود · صيانة سريعة', 'gas', 'jed_gas');
    }

    // =========================================================================
    //  DUBAI — دبي مول + برج المستقبل + النافورة الراقصة + المارينا
    // =========================================================================
    if (id === 'dubai') {
      const marina = new THREE.Mesh(new THREE.PlaneGeometry(160, 520), M('#0284c7', 0.1, 0.58, '#38bdf8', 0.3));
      marina.rotation.x = -Math.PI / 2;
      marina.position.set(-155, -0.1, -15);
      g.add(marina);
      box(22, 0.65, 520, M('#475569', 0.52), -66, 0.32, -15);
      box(78, 1.4, 12, M('#e2e8f0', 0.32, 0.45, '#a78bfa', 0.38), -118, 4.8, -15);
      addYacht(g, anims, -110, -90, 0.1, '#a78bfa');
      addYacht(g, anims, -126, 46, -0.15, '#facc15');
      for (let z = -220; z <= 105; z += 26) {
        addPalm(g, -54, z, 1.25);
        addPalm(g, 22, z, 1.15);
      }
      for (let z = -140; z <= 60; z += 36) addBeachUmbrella(g, -74, z, z % 72 === 0 ? '#a78bfa' : '#38bdf8');

      // Dubai Mall
      box(94, 20, 54, M('#f8fafc', 0.28, 0.3), 82, 10, 44, true);
      box(98, 2.5, 58, M('#1e1b4b', 0.22, 0.55, '#c4b5fd', 0.38), 82, 21, 44);
      addSign('دبي مول 🛍️', 'أكبر وجهات التسوق في العالم · ماركات · مطاعم', '#1e1b4b', '#facc15', 46, 82, 15.5, 71.6, 0);

      // Dancing Fountain
      const pool = new THREE.Mesh(new THREE.BoxGeometry(58, 0.4, 34), M('#0284c7', 0.1, 0.65, '#38bdf8', 0.48));
      pool.position.set(70, 0.15, -4);
      g.add(pool);
      const dJets: THREE.Mesh[] = [];
      for (let i = 0; i < 11; i++) {
        const j = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 1.25, 22, 10),
          new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.85 })
        );
        j.position.set(46 + i * 4.8, 11, -4);
        g.add(j);
        dJets.push(j);
      }
      anims.push((t) => {
        dJets.forEach((j, i) => {
          const s = 0.4 + Math.abs(Math.sin(t * 2.5 + i * 0.55)) * 1.15;
          j.scale.set(1, s, 1);
          j.position.y = 11 * s;
        });
      });

      // Burj-style Mega Tower
      const towerMat = M('#94a3b8', 0.1, 0.92, '#38bdf8', 0.25);
      const bandMat = M('#c4b5fd', 0.2, 0.5, '#a78bfa', 1.0);
      const bx = 86, bz = -72;
      let curY = 0;
      const tiers: Array<[number, number]> = [[48, 32], [38, 32], [29, 32], [21, 32], [14, 32], [8, 30]];
      tiers.forEach(([w, h], i) => {
        box(w, h, w, towerMat, bx, curY + h / 2, bz, i === 0);
        box(w + 0.6, 0.9, w + 0.6, bandMat, bx, curY + h - 1, bz);
        curY += h;
      });
      const spire = new THREE.Mesh(new THREE.ConeGeometry(3, 44, 8), M('#f8fafc', 0.12, 0.95, '#e0e7ff', 0.55));
      spire.position.set(bx, curY + 22, bz);
      g.add(spire);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 10), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
      beacon.position.set(bx, curY + 44.5, bz);
      g.add(beacon);
      anims.push((t) => { beacon.visible = Math.sin(t * 5) > 0; });

      const skySpots: Array<[number, number, number, string]> = [
        [72, -168, 92, '#1e3a8a'],
        [124, -160, 78, '#312e81'],
        [142, -60, 105, '#0f766e'],
        [148, 42, 74, '#4c1d95'],
      ];
      skySpots.forEach(([sx, sz, sh, sc]) => {
        box(26, sh, 26, M(sc, 0.16, 0.88, sc, 0.25), sx, sh / 2, sz, true);
        box(26.8, 1.2, 26.8, bandMat, sx, sh - 2, sz);
      });

      // 9 Enterable Walk-In Shops!
      addEnterableShop(g, cols, trigs, 'dubai', meta.centerX, meta.centerZ, -34, 72, Math.PI / 2, 20, 11, 16, '#1e293b', '#facc15', 'بنك دبي VIP 🏦', 'الخدمات البنكية', 'bank', 'dxb_bank');
      addEnterableShop(g, cols, trigs, 'dubai', meta.centerX, meta.centerZ, -34, 42, Math.PI / 2, 20, 9.5, 16, '#f8fafc', '#10b981', 'سوبرماركت المارينا 🛒', 'بقالة · 24 ساعة', 'grocery', 'dxb_grocery');
      addEnterableShop(g, cols, trigs, 'dubai', meta.centerX, meta.centerZ, -34, 14, Math.PI / 2, 18, 9.5, 16, '#0f172a', '#a78bfa', 'كافيه داون تاون ☕', 'إطلالة على النافورة', 'cafe', 'dxb_cafe');
      addEnterableShop(g, cols, trigs, 'dubai', meta.centerX, meta.centerZ, -34, -46, Math.PI / 2, 22, 10.5, 16, '#111827', '#38bdf8', 'معرض سوبركار دبي 🏎️', 'بوجاتي · لامبورغيني', 'showroom', 'dxb_dealer');
      addEnterableShop(g, cols, trigs, 'dubai', meta.centerX, meta.centerZ, -34, -76, Math.PI / 2, 20, 9.5, 16, '#1e293b', '#ef4444', 'مطعم البرج 🍽️', 'مطبخ عالمي فاخر', 'restaurant', 'dxb_food');
      addEnterableShop(g, cols, trigs, 'dubai', meta.centerX, meta.centerZ, -34, -106, Math.PI / 2, 18, 9, 16, '#ecfdf5', '#10b981', 'صيدلية دبي 💊', 'أدوية · رعاية كاملة', 'pharmacy', 'dxb_pharm');
      addEnterableShop(g, cols, trigs, 'dubai', meta.centerX, meta.centerZ, 34, 72, -Math.PI / 2, 18, 9.5, 16, '#1e1b4b', '#c4b5fd', 'بوتيك دبي مول 👕', 'أزياء فاخرة', 'boutique', 'dxb_boutique');
      addEnterableShop(g, cols, trigs, 'dubai', meta.centerX, meta.centerZ, 34, -104, -Math.PI / 2, 18, 8.8, 16, '#0f172a', '#facc15', 'حلاق جميرا 💈', 'قصات وعناية', 'barber', 'dxb_barber');
      addEnterableShop(g, cols, trigs, 'dubai', meta.centerX, meta.centerZ, 68, 125, Math.PI, 26, 7, 16, '#0f172a', '#a78bfa', 'محطة وقود دبي ⛽', 'وقود · صيانة سريعة', 'gas', 'dxb_gas');
    }

    // =========================================================================
    //  KUWAIT — أبراج الكويت + الخليج العربي + الأفنيوز مول + برج الحمراء + المباركية
    // =========================================================================
    if (id === 'kuwait') {
      const gulf = new THREE.Mesh(new THREE.PlaneGeometry(240, 680), M('#0284c7', 0.1, 0.55, '#0ea5e9', 0.28));
      gulf.rotation.x = -Math.PI / 2;
      gulf.position.set(-195, -0.1, -10);
      g.add(gulf);
      box(22, 0.4, 520, M('#f0dbb0', 0.9), -76, 0.2, -10);
      box(24, 0.65, 520, M('#e2d9c8', 0.72), -56, 0.32, -10);
      box(1.5, 1.5, 520, M('#cbd5e1', 0.55), -68.5, 0.75, -10, true);
      for (let z = -220; z <= 105; z += 25) {
        addPalm(g, -48, z, 1.25);
        addPalm(g, 22, z, 1.1);
      }
      for (let z = -150; z <= 60; z += 36) addBeachUmbrella(g, -78, z, z % 72 === 0 ? '#10b981' : '#facc15');
      addYacht(g, anims, -96, -85, 0.12, '#047857');
      addYacht(g, anims, -104, 48, -0.14, '#f8fafc');

      // ICONIC KUWAIT TOWERS (أبراج الكويت الثلاثة!)
      const concreteMat = M('#f1f5f9', 0.42, 0.22);
      const blueSphereMat = M('#0369a1', 0.15, 0.82, '#0ea5e9', 0.4);
      const goldBandMat = M('#eab308', 0.25, 0.78, '#facc15', 0.35);
      const ktBaseX = -102, ktBaseZ = -12;
      box(48, 2.2, 54, M('#e2d9c8', 0.7), ktBaseX, 1.1, ktBaseZ, true);
      const t1 = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 4.6, 128, 18), concreteMat);
      t1.position.set(ktBaseX + 6, 65, ktBaseZ - 6);
      const s1a = new THREE.Mesh(new THREE.SphereGeometry(11.5, 22, 18), blueSphereMat);
      s1a.position.set(ktBaseX + 6, 54, ktBaseZ - 6);
      const s1aRing = new THREE.Mesh(new THREE.TorusGeometry(11.6, 0.55, 8, 24), goldBandMat);
      s1aRing.rotation.x = Math.PI / 2;
      s1aRing.position.copy(s1a.position);
      const s1b = new THREE.Mesh(new THREE.SphereGeometry(7.2, 20, 16), blueSphereMat);
      s1b.position.set(ktBaseX + 6, 86, ktBaseZ - 6);
      const t2 = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 3.8, 92, 16), concreteMat);
      t2.position.set(ktBaseX - 10, 47, ktBaseZ + 12);
      const s2a = new THREE.Mesh(new THREE.SphereGeometry(9.6, 20, 16), blueSphereMat);
      s2a.position.set(ktBaseX - 10, 44, ktBaseZ + 12);
      const t3 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.4, 72, 14), concreteMat);
      t3.position.set(ktBaseX + 12, 37, ktBaseZ + 18);
      g.add(t1, s1a, s1aRing, s1b, t2, s2a, t3);
      addSign('أبراج الكويت 🇰🇼', 'معلم دولة الكويت الأيقوني · شارع الخليج', '#022c22', '#34d399', 30, -52, 8.5, ktBaseZ, Math.PI / 2);

      // The Avenues Mall
      box(98, 17, 46, M('#f1f5f9', 0.35, 0.25), 82, 8.5, 42, true);
      box(102, 2.2, 50, M('#047857', 0.28, 0.45, '#34d399', 0.35), 82, 17.8, 42);
      const skylight = new THREE.Mesh(new THREE.BoxGeometry(84, 1.5, 18), M('#bae6fd', 0.12, 0.8, '#38bdf8', 0.38));
      skylight.position.set(82, 19.2, 42);
      g.add(skylight);
      addSign('الأفنيوز مول 🛍️', 'أكبر مول في الكويت · مطاعم وكافيهات', '#022c22', '#34d399', 42, 82, 13, 65.5, 0);

      // Souq Al-Mubarakiya
      const souqMat = M('#e6c9a2', 0.88);
      const woodM = M('#7c4a2d', 0.8);
      for (let i = 0; i < 3; i++) {
        const sx = 54 + i * 28;
        box(22, 10, 26, souqMat, sx, 5, -52, true);
        box(23, 1.2, 27, woodM, sx, 10.6, -52);
      }
      addSign('سوق المباركية 🏮', 'السوق الشعبي التراثي · الكويت', '#451a03', '#facc15', 30, 82, 13.5, -38.5, 0);

      // Al Hamra Tower
      const hMat = M('#cbd5e1', 0.25, 0.72, '#34d399', 0.18);
      for (let i = 0; i < 5; i++) {
        const w = 32 - i * 4.2;
        const m = box(w, 26, w * 0.85, hMat, 104, 13 + i * 26, -158, i === 0);
        m.rotation.y = i * 0.16;
      }
      addSign('برج الحمراء', 'أطول أبراج الكويت', '#022c22', '#34d399', 24, 104, 18, -142, 0);

      // Gulf Corniche fountain plaza
      const kwPool = new THREE.Mesh(new THREE.BoxGeometry(28, 0.35, 16), M('#0284c7', 0.1, 0.65, '#34d399', 0.42));
      kwPool.position.set(-56, 0.25, 22);
      g.add(kwPool);
      const kwJets: THREE.Mesh[] = [];
      for (let i = 0; i < 5; i++) {
        const j = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.9, 14, 8),
          new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.82 })
        );
        j.position.set(-64 + i * 4, 7, 22);
        g.add(j);
        kwJets.push(j);
      }
      anims.push((t) => {
        kwJets.forEach((j, i) => {
          const s = 0.45 + Math.abs(Math.sin(t * 2.2 + i * 0.7)) * 0.95;
          j.scale.set(1, s, 1);
          j.position.y = 7 * s;
        });
      });

      const kwSky: Array<[number, number, number, string]> = [
        [142, -148, 86, '#065f46'],
        [148, -42, 74, '#0f766e'],
        [148, 52, 68, '#1e3a8a'],
        [62, -162, 62, '#047857'],
      ];
      const kwGlow = M('#34d399', 0.2, 0.5, '#34d399', 0.95);
      kwSky.forEach(([sx, sz, sh, sc]) => {
        box(24, sh, 24, M(sc, 0.18, 0.85, sc, 0.22), sx, sh / 2, sz, true);
        box(24.8, 1.1, 24.8, kwGlow, sx, sh - 2, sz);
      });

      // 9 Enterable Walk-In Shops!
      addEnterableShop(g, cols, trigs, 'kuwait', meta.centerX, meta.centerZ, -34, 72, Math.PI / 2, 20, 11, 16, '#f8fafc', '#047857', 'بنك الكويت 🏦', 'صراف · خدمات مصرفية', 'bank', 'kwi_bank');
      addEnterableShop(g, cols, trigs, 'kuwait', meta.centerX, meta.centerZ, -34, 42, Math.PI / 2, 20, 9.5, 16, '#ecfdf5', '#16a34a', 'جمعية الخليج 🛒', 'بقالة · تعاونية 24 ساعة', 'grocery', 'kwi_grocery');
      addEnterableShop(g, cols, trigs, 'kuwait', meta.centerX, meta.centerZ, -34, 14, Math.PI / 2, 18, 9, 16, '#fef3c7', '#b45309', 'كافيه السيف ☕', 'قهوة · إطلالة الأبراج', 'cafe', 'kwi_cafe');
      addEnterableShop(g, cols, trigs, 'kuwait', meta.centerX, meta.centerZ, -34, -46, Math.PI / 2, 20, 9.5, 16, '#f1f5f9', '#eab308', 'مطعم خليجي 🍽️', 'مأكولات كويتية أصيلة', 'restaurant', 'kwi_food');
      addEnterableShop(g, cols, trigs, 'kuwait', meta.centerX, meta.centerZ, -34, -76, Math.PI / 2, 18, 9, 16, '#ecfdf5', '#10b981', 'صيدلية المباركية 💊', 'أدوية · رعاية كاملة', 'pharmacy', 'kwi_pharm');
      addEnterableShop(g, cols, trigs, 'kuwait', meta.centerX, meta.centerZ, -34, -106, Math.PI / 2, 22, 10.5, 16, '#111827', '#34d399', 'معرض الكويت للسيارات 🏎️', 'سوبركار · دفع رباعي', 'showroom', 'kwi_showroom');
      addEnterableShop(g, cols, trigs, 'kuwait', meta.centerX, meta.centerZ, 34, 72, -Math.PI / 2, 18, 9.5, 16, '#f0fdf4', '#34d399', 'بوتيك الأفنيوز 👕', 'أزياء وملابس حديثة', 'boutique', 'kwi_boutique');
      addEnterableShop(g, cols, trigs, 'kuwait', meta.centerX, meta.centerZ, 34, -104, -Math.PI / 2, 18, 8.8, 16, '#f1f5f9', '#facc15', 'حلاق السالمية 💈', 'قصات وعناية', 'barber', 'kwi_barber');
      addEnterableShop(g, cols, trigs, 'kuwait', meta.centerX, meta.centerZ, 68, 125, Math.PI, 26, 7, 16, '#0f172a', '#10b981', 'محطة وقود الكويت ⛽', 'وقود · صيانة سريعة', 'gas', 'kwi_gas');
    }

    scene.add(g);
  };

  setupCity('jeddah');
  setupCity('dubai');
  setupCity('kuwait');

  return {
    groups,
    colliders,
    shopTriggers,
    update: (elapsed: number, activeCity: CityId, nightFactor = 0, playerX = 0, playerZ = 0) => {
      groups.jeddah.visible = activeCity === 'jeddah';
      groups.dubai.visible = activeCity === 'dubai';
      groups.kuwait.visible = activeCity === 'kuwait';
      if (activeCity !== 'riyadh') {
        for (const fn of animators[activeCity]) fn(elapsed, nightFactor, playerX, playerZ);
      }
    },
    getTrafficColliders: (city: CityId) => {
      if (city === 'riyadh') return [];
      return trafficCars[city].map((c) => ({
        x: c.ox + c.visual.root.position.x,
        z: c.oz + c.visual.root.position.z,
        yaw: c.dir === 1 ? 0 : Math.PI,
        hl: c.hl,
        hw: c.hw,
      }));
    },
    getNpcPositions: () => {
      const out: Array<{ x: number; z: number }> = [];
      for (const n of npcRoots) {
        if (n.parent?.visible === false) continue;
        n.getWorldPosition(_npcScratch);
        out.push({ x: _npcScratch.x, z: _npcScratch.z });
      }
      return out;
    },
    getDistrict: (city: CityId, x: number, z: number) => {
      if (city === 'jeddah') {
        const lx = x - CITIES.jeddah.centerX;
        const lz = z - CITIES.jeddah.centerZ;
        if (lz > 130) return 'مطار الملك عبدالعزيز ✈️';
        if (lx < -32) return 'كورنيش البحر الأحمر 🌊';
        if (lx > 32 && lz > 12) return 'رد سي مول 🛍️';
        if (lx > 32 && lz > -90) return 'جدة التاريخية — البلد';
        if (lx > 55 && lz <= -90) return 'برج جدة';
        return 'جدة 🌊';
      }
      if (city === 'dubai') {
        const lx = x - CITIES.dubai.centerX;
        const lz = z - CITIES.dubai.centerZ;
        if (lz > 130) return 'مطار دبي الدولي ✈️';
        if (lx < -35) return 'دبي مارينا 🌊';
        if (lx > 32 && lz > 12) return 'دبي مول 🛍️';
        if (lx > 32 && lz > -30) return 'نافورة دبي الراقصة';
        if (lx > 40 && lz <= -30) return 'برج المستقبل — داون تاون';
        return 'دبي 🌆';
      }
      if (city === 'kuwait') {
        const lx = x - CITIES.kuwait.centerX;
        const lz = z - CITIES.kuwait.centerZ;
        if (lz > 130) return 'مطار الكويت الدولي ✈️';
        if (lx < -32) return 'أبراج الكويت 🇰🇼';
        if (lx > 32 && lz > 12) return 'الأفنيوز مول 🛍️';
        if (lx > 32 && lz > -90) return 'سوق المباركية 🏮';
        if (lx > 50 && lz <= -90) return 'برج الحمراء';
        return 'الكويت 🇰🇼';
      }
      return null;
    },
  };
}
