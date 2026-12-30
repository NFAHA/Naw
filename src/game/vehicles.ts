import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VehicleSpec } from './types';

export interface VehicleVisual {
  root: THREE.Group;
  bodyMaterials: THREE.MeshPhysicalMaterial[];
  wheelPivots: THREE.Group[]; // front-left, front-right (steering)
  wheelMeshes: THREE.Object3D[]; // all 4 (spinning)
  headlightMat: THREE.MeshStandardMaterial;
  headlightCones: THREE.Mesh[];
  brakeLightMat: THREE.MeshStandardMaterial;
  policeLightRed?: THREE.MeshStandardMaterial;
  policeLightBlue?: THREE.MeshStandardMaterial;
  driverSeatPos: THREE.Vector3;
  driverScale: number;
  setColor: (hex: string) => void;
  setDamage: (level: number) => void; // 0..1
  setLights: (headlightsOn: boolean, braking: boolean, nightFactor: number) => void;
  updateWheels: (steerAngle: number, spinAngle: number) => void;
  updateSpecial: (elapsed: number) => void;
}

export function buildVehicleModel(
  spec: VehicleSpec,
  paintHex: string,
  contactShadowTex: THREE.Texture,
  isSimplified = false,
  plateTex?: THREE.Texture
): VehicleVisual {
  const root = new THREE.Group();
  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const isLow = spec.category === 'supercar' || spec.category === 'sports_car' || spec.category === 'sports_coupe' || spec.category === 'coupe_911' || spec.category === 'wedge_verde' || spec.category === 'hyper_azraq';
  const isHeroTrio = spec.category === 'coupe_911' || spec.category === 'wedge_verde' || spec.category === 'hyper_azraq';
  const isSuv =
    spec.category === 'luxury_suv_box' ||
    spec.category === 'luxury_suv_sleek' ||
    spec.category === 'expedition_suv' ||
    spec.category === 'patrol_suv';
  const isPickup = spec.category === 'pickup';
  const wheelR = spec.category === 'truck' ? 0.52 : isLow ? 0.36 : isSuv || isPickup ? 0.46 : 0.39;
  const wheelW = isLow ? 0.3 : 0.28;
  const groundClearance = wheelR * 0.62;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintHex),
    metalness: 0.86,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const bodyMaterials: THREE.MeshPhysicalMaterial[] = [paintMat];

  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.secondaryColor ?? '#0d131f'),
    metalness: 0.72,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: '#141821',
    roughness: 0.45,
    metalness: 0.35,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    metalness: 0.96,
    roughness: 0.09,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0c192c',
    metalness: 0.42,
    roughness: 0.04,
    transparent: true,
    opacity: 0.78,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#14161c', roughness: 0.86, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: spec.category === 'supercar' || spec.category === 'hyper_azraq' || spec.category === 'wedge_verde' ? '#e5be67' : '#e2e8f0',
    metalness: 0.94,
    roughness: 0.14,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e0f2fe',
    emissiveIntensity: 0.85,
    roughness: 0.08,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: '#b91c1c',
    emissive: '#ff1e2d',
    emissiveIntensity: 0.72,
    roughness: 0.12,
  });

  // Soft contact shadow grounded under chassis
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 1.48, L * 1.28),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.035;
  root.add(shadowPlane);

  // Lower chassis body
  const lowerH = isLow ? H * 0.48 : isSuv || isPickup ? H * 0.46 : H * 0.44;
  const lowerY = groundClearance + lowerH * 0.5;
  const bodyGeo = new THREE.BoxGeometry(W, lowerH, L);
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.position.y = lowerY;
  bodyMesh.castShadow = !isSimplified;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // Sculpted real-car proportions (all cars, incl. traffic): sloped hood,
  // tapered nose/tail, wheel-arch trims and bumpers — no plain cubes.
  const hood = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, lowerH * 0.34, L * 0.3), paintMat);
  hood.position.set(0, lowerY + lowerH * 0.42, L * 0.33);
  hood.rotation.x = isLow ? 0.22 : 0.1;
  const trunkDeck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, lowerH * 0.3, L * 0.24), paintMat);
  trunkDeck.position.set(0, lowerY + lowerH * 0.44, -L * 0.36);
  trunkDeck.rotation.x = isLow ? -0.18 : -0.07;
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, lowerH * 0.42, 0.3), paintMat);
  frontBumper.position.set(0, groundClearance + lowerH * 0.3, L * 0.49);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, lowerH * 0.42, 0.3), paintMat);
  rearBumper.position.set(0, groundClearance + lowerH * 0.3, -L * 0.49);
  root.add(hood, trunkDeck, frontBumper, rearBumper);
  const archGeo = new THREE.TorusGeometry(wheelR * 1.18, 0.055, 6, 14, Math.PI);
  for (const sx of [-W * 0.5, W * 0.5]) {
    for (const az of [L * 0.31, -L * 0.31]) {
      const arch = new THREE.Mesh(archGeo, trimMat);
      arch.position.set(sx, wheelR, az);
      arch.rotation.y = Math.PI / 2;
      root.add(arch);
    }
  }

  // Lower front splitter / skid plate & rear diffuser
  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(W * 1.01, lowerH * 0.22, L * 1.02),
    trimMat
  );
  splitter.position.y = groundClearance + lowerH * 0.1;
  root.add(splitter);

  // Cabin / greenhouse tailored by category — OPEN hollow interior with roof panel, pillars & clear tinted glass!
  const cabinH = isLow ? H * 0.42 : isSuv || isPickup ? H * 0.44 : H * 0.43;
  const cabinW = isLow ? W * 0.84 : W * 0.88;
  let cabinL = isLow ? L * 0.46 : isSuv ? L * 0.66 : isPickup ? L * 0.42 : L * 0.54;
  let cabinZ = isLow ? -L * 0.04 : isSuv ? -L * 0.1 : isPickup ? L * 0.06 : -L * 0.06;
  if (spec.category === 'luxury_sedan') {
    cabinL = L * 0.52;
    cabinZ = -L * 0.08;
  }
  if (spec.category === 'family_sedan' || spec.category === 'police' || spec.category === 'taxi') {
    cabinL = L * 0.5;
    cabinZ = -L * 0.05;
  }
  if (spec.category === 'german_sport_sedan' || spec.category === 'german_luxury_sedan') {
    cabinL = L * 0.48;
    cabinZ = -L * 0.07;
  }
  if (spec.category === 'truck') {
    cabinL = L * 0.3;
    cabinZ = L * 0.3;
  }

  const beltY = lowerY + lowerH * 0.5;
  const roofY = beltY + cabinH;
  const roofMat = spec.secondaryColor && spec.category !== 'taxi' && spec.category !== 'police' ? secondaryMat : paintMat;

  // Solid sleek roof panel
  const roofThickness = 0.08;
  const roofMesh = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW * 0.96, roofThickness, cabinL * 0.86),
    roofMat
  );
  roofMesh.position.set(0, roofY - roofThickness * 0.5, cabinZ);
  roofMesh.castShadow = !isSimplified;
  root.add(roofMesh);

  // Structural A/B/C pillars framing the windows cleanly
  const pillarGeo = new THREE.BoxGeometry(0.085, cabinH, 0.11);
  for (const sx of [-cabinW * 0.45, cabinW * 0.45]) {
    for (const pz of [-cabinL * 0.39, 0.02, cabinL * 0.39]) {
      const p = new THREE.Mesh(pillarGeo, roofMat);
      p.position.set(sx, beltY + cabinH * 0.48, cabinZ + pz);
      if (pz > 0.2) p.rotation.x = isLow ? -0.45 : -0.22;
      else if (pz < -0.2) p.rotation.x = isLow ? 0.42 : 0.16;
      root.add(p);
    }
  }

  // Visible dark-leather cabin interior: floor well, dash, steering wheel, console & twin bucket seats!
  if (!isSimplified) {
  const interiorMat = new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.85, metalness: 0.05 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: spec.category === 'luxury_sedan' ? '#3d281f' : '#252932', roughness: 0.65 });
  const dash = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.88, cabinH * 0.36, 0.48), interiorMat);
  dash.position.set(0, beltY + cabinH * 0.14, cabinZ + cabinL * 0.29);
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, cabinH * 0.28, cabinL * 0.62), interiorMat);
  consoleBox.position.set(0, beltY + cabinH * 0.08, cabinZ);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 12), trimMat);
  wheelRim.position.set(-cabinW * 0.24, beltY + cabinH * 0.3, cabinZ + cabinL * 0.17);
  wheelRim.rotation.x = -0.5;
  root.add(dash, consoleBox, wheelRim);

  for (const sx of [-cabinW * 0.24, cabinW * 0.24]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, cabinH * 0.62, 0.14), leatherMat);
    seatBack.position.set(sx, beltY + cabinH * 0.24, cabinZ - 0.14);
    seatBack.rotation.x = -0.18;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.12), leatherMat);
    headrest.position.set(sx, beltY + cabinH * 0.6, cabinZ - 0.2);
    root.add(seatBack, headrest);
  }
  }

  // Transparent recessed glass wrap (front, rear, sides) so driver & leather seats are clearly visible inside!
  const cabinGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#1b2d45',
    metalness: 0.18,
    roughness: 0.06,
    transparent: true,
    opacity: 0.38,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const glassMesh = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW * 0.94, cabinH * 0.88, cabinL * 0.84),
    cabinGlassMat
  );
  glassMesh.position.set(0, beltY + cabinH * 0.46, cabinZ);
  root.add(glassMesh);

  // Sloped windshield & rear window glass panels
  const ws = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.88, cabinH * 0.92, 0.06), glassMat);
  ws.position.set(0, beltY + cabinH * 0.46, cabinZ + cabinL * 0.46);
  ws.rotation.x = isLow ? -0.9 : -0.46;
  root.add(ws);

  const rw = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.88, cabinH * 0.9, 0.06), glassMat);
  rw.position.set(0, beltY + cabinH * 0.46, cabinZ - cabinL * 0.46);
  rw.rotation.x = isLow ? 0.95 : 0.44;
  root.add(rw);

  // Subtle metallic lower rocker skirt trim on both flanks for sharper proportions
  for (const sx of [-W * 0.505, W * 0.505]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, L * 0.56), chromeMat);
    skirt.position.set(sx, groundClearance + 0.1, 0);
    root.add(skirt);
  }

  // Door handles, door seams & side character line (less blocky flanks)
  for (const sx of [-W * 0.508, W * 0.508]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, L * 0.62), chromeMat);
    line.position.set(sx, beltY - lowerH * 0.18, -L * 0.02);
    root.add(line);
    for (const hz of isSimplified ? [] : [cabinZ + cabinL * 0.22, cabinZ - cabinL * 0.24]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.3), chromeMat);
      handle.position.set(sx, beltY - 0.09, hz);
      root.add(handle);
    }
    for (const sz of isSimplified ? [] : [cabinZ + cabinL * 0.42, cabinZ - 0.02, cabinZ - cabinL * 0.44]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.02, lowerH * 0.72, 0.035), trimMat);
      seam.position.set(sx, lowerY, sz);
      root.add(seam);
    }
  }

  // Category-specific signature design details!
  if (spec.category === 'family_sedan') {
    // Camry-style family sedan (original, no badges): wide mesh grille,
    // slim LED brow, chrome window line, ducktail, twin exhausts.
    const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.72, lowerH * 0.5, 0.14), trimMat);
    grille.position.set(0, groundClearance + lowerH * 0.42, L * 0.505);
    root.add(grille);
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(W * 0.68, 0.035, 0.16), chromeMat);
      slat.position.set(0, groundClearance + lowerH * (0.26 + i * 0.12), L * 0.506);
      root.add(slat);
    }
    for (const sx of [-W * 0.36, W * 0.36]) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(W * 0.3, 0.07, 0.12), headlightMat);
      brow.position.set(sx, beltY - 0.1, L * 0.505);
      brow.rotation.z = Math.sign(sx) * -0.16;
      root.add(brow);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(W * 0.32, 0.09, 0.1), brakeLightMat);
      tail.position.set(sx, lowerY + lowerH * 0.36, -L * 0.505);
      root.add(tail);
    }
    const duck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.08, 0.3), paintMat);
    duck.position.set(0, beltY + 0.1, -L * 0.46);
    duck.rotation.x = 0.28;
    root.add(duck);
  } else if (spec.category === 'patrol_suv') {
    // Nissan-Patrol-style big SUV (original, no badges): bold chrome
    // V-frame grille, skid plate, roof rails, side steps.
    for (const sx of [-W * 0.3, W * 0.3]) {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, lowerH * 0.62, 0.14), chromeMat);
      vBar.position.set(sx, lowerY + 0.06, L * 0.505);
      vBar.rotation.z = Math.sign(sx) * 0.5;
      root.add(vBar);
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, L * 0.5), trimMat);
      step.position.set(Math.sign(sx) * W * 0.54, groundClearance + 0.02, 0);
      root.add(step);
    }
    const grilleIn = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, lowerH * 0.52, 0.12), trimMat);
    grilleIn.position.set(0, lowerY + 0.06, L * 0.5);
    const skid = new THREE.Mesh(new THREE.BoxGeometry(W * 0.7, 0.16, 0.34), chromeMat);
    skid.position.set(0, groundClearance + 0.06, L * 0.48);
    skid.rotation.x = 0.35;
    root.add(grilleIn, skid);
  } else if (spec.category === 'luxury_sedan') {
    // Upright stately Parthenon-inspired chrome grille & gold hood ornament
    const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.48, lowerH * 0.68, 0.16), chromeMat);
    grille.position.set(0, lowerY + 0.02, L * 0.505);
    root.add(grille);
    for (let i = -3; i <= 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, lowerH * 0.64, 0.19), trimMat);
      bar.position.set(i * 0.12, lowerY + 0.02, L * 0.506);
      root.add(bar);
    }
    const hoodStrip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.72, 0.04, L * 0.34), secondaryMat);
    hoodStrip.position.set(0, lowerY + lowerH * 0.51, L * 0.28);
    root.add(hoodStrip);
    const ornament = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), rimMat);
    ornament.position.set(0, lowerY + lowerH * 0.58, L * 0.47);
    root.add(ornament);
  } else if (spec.category === 'supercar') {
    // Wedge aero nose, rear carbon GT wing, quad exhaust, aggressive side intakes
    const nose = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, lowerH * 0.48, 0.55), paintMat);
    nose.position.set(0, lowerY - lowerH * 0.14, L * 0.46);
    nose.rotation.x = 0.25;
    root.add(nose);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 0.08, 0.46), trimMat);
    wing.position.set(0, lowerY + lowerH * 0.72, -L * 0.44);
    root.add(wing);
    for (const sx of [-W * 0.32, W * 0.32]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.24), trimMat);
      strut.position.set(sx, lowerY + lowerH * 0.5, -L * 0.44);
      root.add(strut);
    }
    // Exhaust diffuser tips
    for (const ex of [-0.36, -0.18, 0.18, 0.36]) {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8), chromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(ex, groundClearance + 0.14, -L * 0.51);
      root.add(tip);
    }
  } else if (spec.category === 'sports_car' || spec.category === 'sports_coupe') {
    // Sleek sculpted ducktail spoiler & wide chrome grille intake
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.12, 0.28), trimMat);
    lip.position.set(0, lowerY + lowerH * 0.54, -L * 0.46);
    lip.rotation.x = 0.3;
    root.add(lip);
    const intake = new THREE.Mesh(new THREE.BoxGeometry(W * 0.6, lowerH * 0.32, 0.14), trimMat);
    intake.position.set(0, groundClearance + 0.22, L * 0.502);
    root.add(intake);
  } else if (isHeroTrio) {
    // Hero trio modelled from Le's reference (original style, no logos/badges)
    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.x = rx;
      m.rotation.z = rz;
      root.add(m);
      return m;
    };
    const disc = (r: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.09, 20), mat);
      m.rotation.x = Math.PI / 2;
      m.position.set(x, y, z);
      root.add(m);
      return m;
    };
    const lightBar = (y: number) => box(W * 0.88, 0.09, 0.08, brakeLightMat, 0, y, -L * 0.505);
    if (spec.category === 'coupe_911') {
      // Round headlights on raised front fenders, full-width rear light bar
      for (const sx of [-W * 0.36, W * 0.36]) {
        box(0.42, 0.16, L * 0.3, paintMat, sx, beltY - 0.02, L * 0.34);
        disc(0.19, trimMat, sx, beltY + 0.04, L * 0.5);
        disc(0.145, headlightMat, sx, beltY + 0.04, L * 0.515);
        box(W * 0.3, lowerH * 0.34, 0.12, trimMat, sx * 0.92, groundClearance + 0.2, L * 0.502);
        disc(0.075, chromeMat, sx * 0.72, groundClearance + 0.16, -L * 0.51);
      }
      box(W * 0.34, lowerH * 0.3, 0.12, trimMat, 0, groundClearance + 0.18, L * 0.502);
      lightBar(lowerY + lowerH * 0.34);
      const deck = box(W * 0.86, 0.09, L * 0.24, paintMat, 0, beltY + 0.06, -L * 0.38, 0.22);
      deck.castShadow = !isSimplified;
      box(W * 0.8, 0.07, 0.3, trimMat, 0, beltY + 0.14, -L * 0.47, 0.35);
    } else if (spec.category === 'wedge_verde') {
      // Sharp wedge nose, Y-shaped lights, angular intakes, hex exhaust
      const nose = box(W * 0.96, lowerH * 0.5, 0.7, paintMat, 0, lowerY - lowerH * 0.16, L * 0.44, 0.32);
      nose.castShadow = !isSimplified;
      for (const sx of [-W * 0.34, W * 0.34]) {
        const sgn = Math.sign(sx);
        box(0.34, 0.07, 0.1, headlightMat, sx, beltY - 0.06, L * 0.5, 0, sgn * 0.55);
        box(0.26, 0.07, 0.1, headlightMat, sx - sgn * 0.1, beltY - 0.16, L * 0.5, 0, -sgn * 0.7);
        box(W * 0.32, lowerH * 0.42, 0.14, trimMat, sx, groundClearance + 0.22, L * 0.5, 0, sgn * 0.18);
        box(0.34, 0.08, 0.1, brakeLightMat, sx, lowerY + lowerH * 0.3, -L * 0.505, 0, -sgn * 0.5);
        box(0.26, 0.08, 0.1, brakeLightMat, sx - sgn * 0.12, lowerY + lowerH * 0.18, -L * 0.505, 0, sgn * 0.65);
        box(0.06, lowerH * 0.5, L * 0.2, trimMat, sgn * W * 0.505, lowerY, -L * 0.24, 0, 0);
      }
      box(W * 0.4, lowerH * 0.3, 0.12, trimMat, 0, groundClearance + 0.16, L * 0.5);
      for (let i = 0; i < 4; i++) box(W * 0.6, 0.05, 0.16, trimMat, 0, beltY + 0.1 - i * 0.02, -L * (0.3 + i * 0.045), 0.3);
      const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 6), trimMat);
      hex.rotation.x = Math.PI / 2;
      hex.position.set(0, groundClearance + 0.24, -L * 0.51);
      root.add(hex);
      box(W * 0.92, 0.1, 0.34, trimMat, 0, beltY + 0.12, -L * 0.46, 0.18);
    } else {
      // Horseshoe grille, triple round lamps, C-line flank, full-width rear light
      const shoe = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.065, 10, 24, Math.PI), chromeMat);
      shoe.position.set(0, groundClearance + 0.52, L * 0.505);
      root.add(shoe);
      for (const sx of [-0.3, 0.3]) box(0.11, 0.5, 0.08, chromeMat, sx, groundClearance + 0.27, L * 0.505);
      const grilleIn = disc(0.29, trimMat, 0, groundClearance + 0.42, L * 0.5);
      grilleIn.scale.y = 1.25;
      for (const sx of [-W * 0.34, W * 0.34]) {
        for (let i = -1; i <= 1; i++) disc(0.07, headlightMat, sx + i * 0.17, beltY - 0.08, L * 0.505);
        box(W * 0.3, lowerH * 0.36, 0.12, trimMat, sx, groundClearance + 0.2, L * 0.5);
        const cline = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.035, 8, 28, Math.PI * 1.25), chromeMat);
        cline.rotation.y = Math.PI / 2;
        cline.rotation.x = 0.5;
        cline.position.set(Math.sign(sx) * W * 0.51, lowerY + lowerH * 0.32, -L * 0.16);
        root.add(cline);
      }
      box(W * 0.9, lowerH * 0.62, 0.1, trimMat, 0, lowerY, -L * 0.5);
      lightBar(lowerY + lowerH * 0.36);
      box(0.07, 0.34, L * 0.3, paintMat, 0, beltY + 0.16, -L * 0.34);
      for (const ex of [-0.14, 0.14]) disc(0.07, chromeMat, ex, groundClearance + 0.18, -L * 0.515);
    }
  } else if (spec.category === 'luxury_suv_box') {
    // Spare tire mounted on tailgate + roof rack + bold side exhaust
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 16), trimMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, lowerY + lowerH * 0.24, -L * 0.53);
    root.add(spare);
    const bullBar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.42, 0.2), chromeMat);
    bullBar.position.set(0, lowerY + 0.08, L * 0.52);
    root.add(bullBar);
  } else if (isSuv) {
    // Roof rails & side steps
    for (const sx of [-cabinW * 0.42, cabinW * 0.42]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, cabinL * 0.82), chromeMat);
      rail.position.set(sx, roofY + 0.04, cabinZ);
      root.add(rail);
    }
    const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, lowerH * 0.46, 0.14), chromeMat);
    grille.position.set(0, lowerY + 0.08, L * 0.505);
    root.add(grille);
  } else if (isPickup) {
    // Open crew cargo bed walls
    const bedZ = -L * 0.28;
    const bedH = lowerH * 0.4;
    for (const sx of [-W * 0.46, W * 0.46]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.16, bedH, L * 0.4), paintMat);
      wall.position.set(sx, lowerY + lowerH * 0.5 + bedH * 0.45, bedZ);
      root.add(wall);
    }
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.1, L * 0.4), trimMat);
    bedFloor.position.set(0, lowerY + lowerH * 0.52, bedZ);
    root.add(bedFloor);
    if (spec.id === 'datsun_pickup') {
      // Classic Datsun (ددسن) styling: chrome bumpers, slatted grille, twin round lamps & retro stripe
      const fBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 1.03, 0.16, 0.16), chromeMat);
      fBumper.position.set(0, groundClearance + 0.16, L * 0.515);
      const rBumper = fBumper.clone();
      rBumper.position.z = -L * 0.515;
      const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.72, lowerH * 0.34, 0.12), trimMat);
      grille.position.set(0, lowerY + 0.04, L * 0.505);
      root.add(fBumper, rBumper, grille);
      for (let i = -3; i <= 3; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, lowerH * 0.3, 0.14), chromeMat);
        bar.position.set(i * W * 0.09, lowerY + 0.04, L * 0.508);
        root.add(bar);
      }
      for (const sx of [-W * 0.34, W * 0.34]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), headlightMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(sx, lowerY + 0.06, L * 0.512);
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 6, 14), chromeMat);
        bezel.position.set(sx, lowerY + 0.06, L * 0.516);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, L * 0.9), secondaryMat);
        stripe.position.set(Math.sign(sx) * W * 0.505, lowerY + 0.08, -0.02);
        const woodRail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, L * 0.38), new THREE.MeshStandardMaterial({ color: '#8a5a33', roughness: 0.78 }));
        woodRail.position.set(Math.sign(sx) * W * 0.46, lowerY + lowerH * 0.5 + bedH * 0.96, bedZ);
        root.add(lamp, bezel, stripe, woodRail);
      }
    }
  } else if (spec.category === 'german_sport_sedan') {
    // BMW-style sport sedan (original, no badges): twin kidney grilles,
    // angel-eye rings, chrome window kink, quad exhausts.
    for (const sx of [-W * 0.17, W * 0.17]) {
      const kidney = new THREE.Mesh(new THREE.BoxGeometry(W * 0.27, lowerH * 0.52, 0.14), chromeMat);
      kidney.position.set(sx, lowerY + lowerH * 0.08, L * 0.505);
      const kidneyIn = new THREE.Mesh(new THREE.BoxGeometry(W * 0.21, lowerH * 0.44, 0.16), trimMat);
      kidneyIn.position.set(sx, lowerY + lowerH * 0.08, L * 0.506);
      root.add(kidney, kidneyIn);
    }
    for (const sx of [-W * 0.37, W * 0.37]) {
      for (const off of [-0.11, 0.11]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.028, 8, 18), headlightMat);
        ring.position.set(sx + off, beltY - 0.12, L * 0.51);
        root.add(ring);
      }
      const kink = new THREE.Mesh(new THREE.BoxGeometry(0.04, cabinH * 0.7, 0.3), chromeMat);
      kink.position.set(Math.sign(sx) * cabinW * 0.47, beltY + cabinH * 0.42, cabinZ - cabinL * 0.42);
      kink.rotation.x = 0.4;
      root.add(kink);
      for (const off of [-0.13, 0.13]) {
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 10), chromeMat);
        tip.rotation.x = Math.PI / 2;
        tip.position.set(sx + off, groundClearance + 0.15, -L * 0.51);
        root.add(tip);
      }
    }
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.09, 0.3), trimMat);
    lip.position.set(0, beltY + 0.08, -L * 0.46);
    lip.rotation.x = 0.3;
    root.add(lip);
  } else if (spec.category === 'german_luxury_sedan') {
    // Mercedes-style luxury sedan (original, no badges): wide slatted
    // grille, LED light strip, chrome trim, long elegant hood.
    const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, lowerH * 0.58, 0.15), trimMat);
    grille.position.set(0, lowerY + lowerH * 0.05, L * 0.505);
    root.add(grille);
    for (let i = -4; i <= 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, lowerH * 0.54, 0.17), chromeMat);
      slat.position.set(i * W * 0.062, lowerY + lowerH * 0.05, L * 0.506);
      root.add(slat);
    }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.06, 0.1), headlightMat);
    strip.position.set(0, beltY - 0.04, L * 0.505);
    root.add(strip);
    for (const sx of [-W * 0.38, W * 0.38]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(W * 0.26, 0.13, 0.12), headlightMat);
      lamp.position.set(sx, beltY - 0.14, L * 0.505);
      lamp.rotation.z = Math.sign(sx) * -0.12;
      root.add(lamp);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(W * 0.3, 0.1, 0.1), brakeLightMat);
      tail.position.set(sx, lowerY + lowerH * 0.38, -L * 0.505);
      root.add(tail);
      const winTrim = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, cabinL * 0.92), chromeMat);
      winTrim.position.set(Math.sign(sx) * cabinW * 0.48, beltY + 0.03, cabinZ);
      root.add(winTrim);
    }
  } else if (spec.category === 'truck') {
    // Box truck (شاحنة): tall cab, ribbed cargo box, side guards,
    // mudflaps, big mirrors, rear light clusters.
    const cargoMat = new THREE.MeshStandardMaterial({ color: '#eef1f4', roughness: 0.5, metalness: 0.25 });
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, H * 0.62, L * 0.58), cargoMat);
    cargo.position.set(0, H * 0.62, -L * 0.19);
    cargo.castShadow = !isSimplified;
    root.add(cargo);
    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(W * 1.0, 0.07, 0.08), secondaryMat);
      rib.position.set(0, H * (0.38 + i * 0.1), -L * 0.19);
      root.add(rib);
    }
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(W * 1.0, H * 0.12, L * 0.58), secondaryMat);
    stripe.position.set(0, H * 0.42, -L * 0.19);
    root.add(stripe);
    const cabFront = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, H * 0.34, 0.24), paintMat);
    cabFront.position.set(0, H * 0.34, L * 0.48);
    root.add(cabFront);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, H * 0.16, 0.14), trimMat);
    grille.position.set(0, H * 0.3, L * 0.51);
    root.add(grille);
    for (const sx of [-W * 0.52, W * 0.52]) {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, L * 0.44), chromeMat);
      guard.position.set(sx, groundClearance + 0.28, -L * 0.12);
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.4), trimMat);
      flap.position.set(sx * 0.92, 0.32, -L * 0.42);
      const bigMirror = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.24), trimMat);
      bigMirror.position.set(sx * 1.04, H * 0.72, L * 0.42);
      root.add(guard, flap, bigMirror);
    }
    for (const sx of [-W * 0.38, W * 0.38]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.1), brakeLightMat);
      tl.position.set(sx, groundClearance + 0.3, -L * 0.505);
      root.add(tl);
    }
  } else if (spec.category === 'taxi') {
    // Glowing Riyadh Taxi roof sign
    const taxiSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.22, 0.34),
      new THREE.MeshStandardMaterial({
        color: '#ffd86b',
        emissive: '#f5b041',
        emissiveIntensity: 0.9,
      })
    );
    taxiSign.position.set(0, roofY + 0.11, cabinZ + 0.2);
    root.add(taxiSign);
    // Gold/white stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(W * 1.01, 0.14, L * 0.96), secondaryMat);
    stripe.position.set(0, lowerY + 0.06, 0);
    root.add(stripe);
  }

  let policeLightRed: THREE.MeshStandardMaterial | undefined;
  let policeLightBlue: THREE.MeshStandardMaterial | undefined;
  if (spec.category === 'police') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 0.34), trimMat);
    bar.position.set(0, roofY + 0.07, cabinZ + 0.15);
    root.add(bar);
    policeLightRed = new THREE.MeshStandardMaterial({
      color: '#ff2b2b',
      emissive: '#ff1e1e',
      emissiveIntensity: 1.5,
    });
    policeLightBlue = new THREE.MeshStandardMaterial({
      color: '#1f8bff',
      emissive: '#1e7eff',
      emissiveIntensity: 1.5,
    });
    const rMesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.3), policeLightRed);
    rMesh.position.set(-0.34, roofY + 0.1, cabinZ + 0.15);
    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.3), policeLightBlue);
    bMesh.position.set(0.34, roofY + 0.1, cabinZ + 0.15);
    root.add(rMesh, bMesh);

    const pushBar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.66, lowerH * 0.55, 0.14), trimMat);
    pushBar.position.set(0, groundClearance + lowerH * 0.42, L * 0.54);
    root.add(pushBar);
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(W * 1.015, lowerH * 0.85, L * 0.42), secondaryMat);
    doorPanel.position.set(0, lowerY, 0);
    root.add(doorPanel);
    // «شرطة» door lettering both sides + rear, Saudi patrol green/white
    const pc = document.createElement('canvas'); pc.width = 512; pc.height = 160;
    const pg = pc.getContext('2d')!;
    pg.fillStyle = '#0a4f38'; pg.fillRect(0, 0, 512, 160);
    pg.fillStyle = '#f8fafc'; pg.fillRect(0, 118, 512, 14);
    pg.font = 'bold 92px Arial'; pg.textAlign = 'center'; pg.textBaseline = 'middle';
    pg.fillStyle = '#ffffff'; pg.fillText('شرطة', 256, 62);
    const ptex = new THREE.CanvasTexture(pc); ptex.colorSpace = THREE.SRGBColorSpace; ptex.anisotropy = 4;
    const pmat = new THREE.MeshStandardMaterial({ map: ptex, emissive: '#ffffff', emissiveMap: ptex, emissiveIntensity: 0.35, roughness: 0.4 });
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.52, lowerH * 0.72), pmat);
      side.position.set(sx * (W / 2 + 0.035), lowerY, 0);
      side.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      root.add(side);
    }
    const rear = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.8, lowerH * 0.55), pmat);
    rear.position.set(0, lowerY + 0.05, -L / 2 - 0.035);
    rear.rotation.y = Math.PI;
    root.add(rear);
  }

  // Headlights & glowing vertical rounded-rect LED ring tail lights!
  const hlGeo = new THREE.BoxGeometry(W * 0.22, 0.16, 0.12);
  const tlOuterGeo = new THREE.BoxGeometry(0.24, 0.42, 0.1);
  const tlInnerGeo = new THREE.BoxGeometry(0.11, 0.28, 0.12);
  const tlCoreMat = new THREE.MeshStandardMaterial({ color: '#1b0709', roughness: 0.2, metalness: 0.4 });
  const exhaustTipGeo = new THREE.BoxGeometry(0.32, 0.12, 0.16);
  const exhaustHoleGeo = new THREE.BoxGeometry(0.24, 0.07, 0.18);
  const exhaustHoleMat = new THREE.MeshBasicMaterial({ color: '#06070a' });
  const headlightCones: THREE.Mesh[] = [];
  const coneGeo = new THREE.ConeGeometry(1.55, 9, 14, 1, true);
  coneGeo.rotateX(-Math.PI / 2);
  // Fading beam: bright at the lamp, dissolving down the road (no white blob)
  const coneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color('#ffe9bd') } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uOpacity; uniform vec3 uColor; varying vec2 vUv;
      void main(){ float fade = pow(vUv.y, 1.8); gl_FragColor = vec4(uColor, uOpacity * fade); }`,
  });

  for (const sx of [-W * 0.34, W * 0.34]) {
    if (!isHeroTrio) {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(sx, lowerY + lowerH * 0.12, L * 0.502);
    root.add(hl);

    // Signature vertical LED ring tail light (bright glowing red outer frame + dark ruby core)
    const tlRing = new THREE.Mesh(tlOuterGeo, brakeLightMat);
    tlRing.position.set(sx * 1.12, lowerY + lowerH * 0.12, -L * 0.502);
    const tlCore = new THREE.Mesh(tlInnerGeo, tlCoreMat);
    tlCore.position.set(sx * 1.12, lowerY + lowerH * 0.12, -L * 0.505);
    root.add(tlRing, tlCore);

    // Dual chrome rectangular exhaust tips on rear bumper
    if (spec.category !== 'supercar') {
      const tip = new THREE.Mesh(exhaustTipGeo, chromeMat);
      tip.position.set(sx * 0.92, groundClearance + 0.15, -L * 0.502);
      const hole = new THREE.Mesh(exhaustHoleGeo, exhaustHoleMat);
      hole.position.set(sx * 0.92, groundClearance + 0.15, -L * 0.506);
      root.add(tip, hole);
    }
    }

    if (!isSimplified) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(sx, lowerY - 0.22, L * 0.5 + 4.4);
      cone.rotation.x = 0.045; // beam tips down onto the road
      root.add(cone);
      headlightCones.push(cone);
    }
  }

  // Side mirrors
  for (const sx of [-W * 0.52, W * 0.52]) {
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.22), paintMat);
    mir.position.set(sx, lowerY + lowerH * 0.55, cabinZ + cabinL * 0.34);
    root.add(mir);
  }

  // 4 Articulated Wheels (front pair steers, all 4 spin!)
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.66, wheelR * 0.66, wheelW + 0.03, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(wheelW + 0.05, wheelR * 1.15, 0.08);

  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Object3D[] = [];
  const axleOffsets = [
    { x: -W * 0.48, z: L * 0.31, front: true },
    { x: W * 0.48, z: L * 0.31, front: true },
    { x: -W * 0.48, z: -L * 0.31, front: false },
    { x: W * 0.48, z: -L * 0.31, front: false },
  ];

  for (const ax of axleOffsets) {
    const pivot = new THREE.Group();
    pivot.position.set(ax.x, wheelR, ax.z);
    const wheelSpinGroup = new THREE.Group();

    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = !isSimplified;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const sp1 = new THREE.Mesh(spokeGeo, trimMat);
    const sp2 = new THREE.Mesh(spokeGeo, trimMat);
    sp2.rotation.x = Math.PI / 2;

    wheelSpinGroup.add(tire, rim, sp1, sp2);
    pivot.add(wheelSpinGroup);
    root.add(pivot);

    if (ax.front) wheelPivots.push(pivot);
    wheelMeshes.push(wheelSpinGroup);
  }

  // Riyadh license plates (front & rear)
  const plateMat = plateTex
    ? new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35 })
    : new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.4 });
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.2, 0.06), plateMat);
  frontPlate.position.set(0, groundClearance + 0.19, L * 0.506);
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.2, 0.06), plateMat);
  rearPlate.position.set(0, groundClearance + 0.28, -L * 0.506);
  root.add(frontPlate, rearPlate);

  // --- Crash damage visuals: dark dents + hood smoke, shown by setDamage ---
  const dentMat = new THREE.MeshStandardMaterial({ color: '#1a1c20', roughness: 0.95, metalness: 0.1 });
  const dents: THREE.Mesh[] = [];
  const dentSpots: Array<[number, number, number, number, number]> = [
    // x, y, z, scaleX, rotY — front corners, sides, rear
    [-W * 0.36, 0.62, L * 0.5, 1.0, 0],
    [W * 0.36, 0.62, L * 0.5, 0.85, 0],
    [-W * 0.52, 0.66, L * 0.12, 1.15, Math.PI / 2],
    [W * 0.52, 0.66, -L * 0.1, 1.0, Math.PI / 2],
    [W * 0.3, 0.64, -L * 0.5, 0.9, 0],
  ];
  for (const [dx, dy, dz, ds, ry] of isSimplified ? [] : dentSpots) {
    const dent = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), dentMat);
    dent.position.set(dx, dy, dz);
    dent.scale.set(ds, 0.75, 0.32);
    dent.rotation.y = ry;
    dent.visible = false;
    root.add(dent);
    dents.push(dent);
  }
  const smokeCanvas = document.createElement('canvas');
  smokeCanvas.width = 64; smokeCanvas.height = 64;
  const sctx = smokeCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(70,72,78,0.75)');
  grad.addColorStop(1, 'rgba(70,72,78,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 64, 64);
  const smokeTex = new THREE.CanvasTexture(smokeCanvas);
  const smokePuffs: THREE.Sprite[] = [];
  for (let i = 0; i < (isSimplified ? 0 : 7); i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false }));
    sp.position.set(0, H * 0.72, L * 0.36);
    sp.scale.setScalar(0.7);
    sp.visible = false;
    root.add(sp);
    smokePuffs.push(sp);
  }
  let damageLevel = 0;
  const basePaint = new THREE.Color(paintHex);

  // Calibrated driver seat & scale so top of spiky hair NEVER clips above the roof on any vehicle!
  // Seated rig local top of hair ≈ (-0.82 + 2.16) * driverScale = 1.34 * driverScale.
  const driverScale = THREE.MathUtils.clamp((cabinH * 0.78) / 0.84, 0.32, 0.48);
  const driverSeatPos = new THREE.Vector3(-cabinW * 0.24, roofY - 0.16 - 1.34 * driverScale, cabinZ + 0.06);

  if (isSimplified) {
    // Traffic cars: merge static parts by material (~10 draw calls/car
    // instead of ~45) so detailed models stay smooth on iPhone.
    root.updateMatrixWorld(true);
    const wheelSet = new Set<THREE.Object3D>(wheelMeshes);
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const removable: THREE.Object3D[] = [];
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o === shadowPlane) return;
      let n: THREE.Object3D | null = o;
      while (n && n !== root) { if (wheelSet.has(n)) return; n = n.parent; }
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const arr = byMat.get(o.material as THREE.Material) ?? [];
      arr.push(g);
      byMat.set(o.material as THREE.Material, arr);
      removable.push(o);
    });
    for (const o of removable) o.parent?.remove(o);
    for (const [mat, geos] of byMat) {
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (!merged) { for (const g of geos) root.add(new THREE.Mesh(g, mat)); continue; }
      const m = new THREE.Mesh(merged, mat);
      m.receiveShadow = true;
      root.add(m);
    }
    for (const wg of wheelMeshes) {
      const parts = [...wg.children].filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
      const byM = new Map<THREE.Material, THREE.BufferGeometry[]>();
      for (const part of parts) {
        const arr = byM.get(part.material as THREE.Material) ?? [];
        arr.push(part.geometry.clone());
        byM.set(part.material as THREE.Material, arr);
        wg.remove(part);
      }
      for (const [mat, geos] of byM) {
        const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
        if (merged) wg.add(new THREE.Mesh(merged, mat));
      }
    }
  }

  return {
    root,
    bodyMaterials,
    wheelPivots,
    wheelMeshes,
    headlightMat,
    headlightCones,
    brakeLightMat,
    policeLightRed,
    policeLightBlue,
    driverSeatPos,
    driverScale,
    setColor: (hex: string) => {
      basePaint.set(hex);
      paintMat.color.copy(basePaint).multiplyScalar(1 - damageLevel * 0.35);
    },
    setDamage: (level: number) => {
      damageLevel = THREE.MathUtils.clamp(level, 0, 1);
      paintMat.color.copy(basePaint).multiplyScalar(1 - damageLevel * 0.35);
      paintMat.roughness = 0.2 + damageLevel * 0.55;
      paintMat.clearcoat = 1 - damageLevel * 0.8;
      dents.forEach((d, i) => { d.visible = damageLevel > 0.12 + i * 0.16; });
      for (const sp of smokePuffs) sp.visible = damageLevel > 0.45;
    },
    setLights: (headlightsOn: boolean, braking: boolean, nightFactor: number) => {
      const hlOn = headlightsOn || nightFactor > 0.35;
      headlightMat.emissiveIntensity = hlOn ? 1.7 : 0.15;
      brakeLightMat.emissiveIntensity = braking ? 3.2 : hlOn ? 1.1 : 0.2;
      const coneOpacity = hlOn ? Math.max(0.012, nightFactor * 0.045) : 0;
      for (const c of headlightCones) {
        ((c.material as THREE.ShaderMaterial).uniforms.uOpacity as { value: number }).value = coneOpacity;
        c.visible = coneOpacity > 0.01;
      }
    },
    updateWheels: (steerAngle: number, spinAngle: number) => {
      for (const p of wheelPivots) p.rotation.y = steerAngle;
      for (const w of wheelMeshes) w.rotation.x = spinAngle;
    },
    updateSpecial: (elapsed: number) => {
      if (damageLevel > 0.45) {
        smokePuffs.forEach((sp, i) => {
          const t = (elapsed * 0.55 + i / smokePuffs.length) % 1;
          sp.position.set(Math.sin(elapsed * 2 + i * 2.1) * 0.22, H * 0.72 + t * 1.9, L * 0.36 - t * 0.5);
          sp.scale.setScalar(0.6 + t * 1.7);
          (sp.material as THREE.SpriteMaterial).opacity = (1 - t) * 0.55 * damageLevel;
        });
      }
      if (policeLightRed && policeLightBlue) {
        const flash = Math.sin(elapsed * 14) > 0;
        policeLightRed.emissiveIntensity = flash ? 3.5 : 0.2;
        policeLightBlue.emissiveIntensity = flash ? 0.2 : 3.5;
      }
    },
  };
}
