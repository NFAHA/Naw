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
  updateSuspension?: (pitchRad: number, rollRad: number, heaveY: number) => void;
  setDoorsOpen?: (left01: number, right01: number) => void;
}

// =====================================================================
// CACHED PROCEDURAL PBR TEXTURES (zero external 404s, zero GC overhead)
// =====================================================================
interface AutoTextures {
  tireTread: THREE.CanvasTexture;
  brakeRotor: THREE.CanvasTexture;
  grilleMesh: THREE.CanvasTexture;
  cluster: THREE.CanvasTexture;
  infotainment: THREE.CanvasTexture;
}
let cachedTextures: AutoTextures | null = null;

function getAutoTextures(): AutoTextures {
  if (cachedTextures) return cachedTextures;

  // 1) Realistic grooved rubber tire tread texture
  const tc = document.createElement('canvas');
  tc.width = 256;
  tc.height = 128;
  const tg = tc.getContext('2d')!;
  tg.fillStyle = '#181a20';
  tg.fillRect(0, 0, 256, 128);
  tg.strokeStyle = '#0c0e12';
  tg.lineWidth = 4;
  for (let x = 0; x < 256; x += 16) {
    tg.beginPath();
    tg.moveTo(x, 0);
    tg.lineTo(x + 8, 52);
    tg.moveTo(x + 8, 76);
    tg.lineTo(x, 128);
    tg.stroke();
  }
  tg.fillStyle = '#0b0d11';
  tg.fillRect(0, 50, 256, 5);
  tg.fillRect(0, 73, 256, 5);
  tg.fillRect(0, 24, 256, 3);
  tg.fillRect(0, 101, 256, 3);
  const tireTread = new THREE.CanvasTexture(tc);
  tireTread.wrapS = THREE.RepeatWrapping;
  tireTread.wrapT = THREE.RepeatWrapping;
  tireTread.repeat.set(3, 1);
  tireTread.colorSpace = THREE.SRGBColorSpace;
  tireTread.anisotropy = 4;

  // 2) Cross-drilled brushed steel brake rotor texture
  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 256;
  const bg = bc.getContext('2d')!;
  bg.fillStyle = '#7e8692';
  bg.fillRect(0, 0, 256, 256);
  const cx = 128;
  const cy = 128;
  for (let r = 38; r <= 122; r += 4) {
    bg.strokeStyle = r % 8 === 0 ? 'rgba(220,228,238,0.4)' : 'rgba(65,70,80,0.35)';
    bg.lineWidth = 2;
    bg.beginPath();
    bg.arc(cx, cy, r, 0, Math.PI * 2);
    bg.stroke();
  }
  // Cross-drilled cooling holes
  bg.fillStyle = '#181b22';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (const rr of [68, 88, 108]) {
      const a2 = a + (rr - 68) * 0.008;
      bg.beginPath();
      bg.arc(cx + Math.cos(a2) * rr, cy + Math.sin(a2) * rr, 3.6, 0, Math.PI * 2);
      bg.fill();
    }
  }
  bg.fillStyle = '#313742';
  bg.beginPath();
  bg.arc(cx, cy, 38, 0, Math.PI * 2);
  bg.fill();
  const brakeRotor = new THREE.CanvasTexture(bc);
  brakeRotor.colorSpace = THREE.SRGBColorSpace;

  // 3) Deep metallic honeycomb front grille mesh
  const gc = document.createElement('canvas');
  gc.width = 128;
  gc.height = 128;
  const gg = gc.getContext('2d')!;
  gg.fillStyle = '#07090d';
  gg.fillRect(0, 0, 128, 128);
  gg.strokeStyle = '#2c3340';
  gg.lineWidth = 2.5;
  const s = 12;
  for (let row = -1; row < 12; row++) {
    for (let col = -1; col < 10; col++) {
      const ox = col * s * 1.5;
      const oy = row * s * Math.sqrt(3) + (col % 2 === 0 ? 0 : (s * Math.sqrt(3)) / 2);
      gg.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const px = ox + Math.cos(ang) * (s * 0.56);
        const py = oy + Math.sin(ang) * (s * 0.56);
        if (k === 0) gg.moveTo(px, py);
        else gg.lineTo(px, py);
      }
      gg.closePath();
      gg.stroke();
    }
  }
  const grilleMesh = new THREE.CanvasTexture(gc);
  grilleMesh.wrapS = THREE.RepeatWrapping;
  grilleMesh.wrapT = THREE.RepeatWrapping;
  grilleMesh.repeat.set(3, 1.5);
  grilleMesh.colorSpace = THREE.SRGBColorSpace;

  // 4) Glowing digital cockpit instrument cluster
  const cc = document.createElement('canvas');
  cc.width = 256;
  cc.height = 96;
  const cg = cc.getContext('2d')!;
  cg.fillStyle = '#040811';
  cg.fillRect(0, 0, 256, 96);
  const drawDial = (dx: number, color: string, fillFrac: number, label: string) => {
    cg.strokeStyle = '#1e293b';
    cg.lineWidth = 8;
    cg.beginPath();
    cg.arc(dx, 50, 32, Math.PI * 0.78, Math.PI * 2.22);
    cg.stroke();
    cg.strokeStyle = color;
    cg.beginPath();
    cg.arc(dx, 50, 32, Math.PI * 0.78, Math.PI * (0.78 + fillFrac * 1.44));
    cg.stroke();
    cg.fillStyle = '#f8fafc';
    cg.font = 'bold 16px monospace';
    cg.textAlign = 'center';
    cg.fillText(label, dx, 55);
  };
  drawDial(64, '#38bdf8', 0.65, 'RPM');
  drawDial(192, '#facc15', 0.42, 'KM/H');
  cg.fillStyle = '#22c55e';
  cg.fillRect(114, 24, 28, 12);
  cg.fillStyle = '#040811';
  cg.font = 'bold 10px monospace';
  cg.textAlign = 'center';
  cg.fillText('D', 128, 33);
  cg.fillStyle = '#94a3b8';
  cg.fillRect(108, 66, 40, 4);
  cg.fillStyle = '#38bdf8';
  cg.fillRect(108, 66, 28, 4);
  const cluster = new THREE.CanvasTexture(cc);
  cluster.colorSpace = THREE.SRGBColorSpace;

  // 5) Modern OLED center infotainment screen (nav map + glowing blue route)
  const ic = document.createElement('canvas');
  ic.width = 256;
  ic.height = 128;
  const ig = ic.getContext('2d')!;
  ig.fillStyle = '#081224';
  ig.fillRect(0, 0, 256, 128);
  // Subtle map grid lines
  ig.strokeStyle = '#1d3252';
  ig.lineWidth = 4;
  ig.beginPath();
  ig.moveTo(0, 38); ig.lineTo(256, 48);
  ig.moveTo(0, 86); ig.lineTo(256, 78);
  ig.moveTo(70, 0); ig.lineTo(62, 128);
  ig.moveTo(155, 0); ig.lineTo(165, 128);
  ig.stroke();
  // Active blue navigation line
  ig.strokeStyle = '#38bdf8';
  ig.lineWidth = 5;
  ig.beginPath();
  ig.moveTo(64, 124);
  ig.lineTo(68, 84);
  ig.lineTo(159, 80);
  ig.lineTo(163, 22);
  ig.stroke();
  // Arrow cursor
  ig.fillStyle = '#facc15';
  ig.beginPath();
  ig.arc(68, 84, 6, 0, Math.PI * 2);
  ig.fill();
  // Bottom media bar
  ig.fillStyle = 'rgba(2, 6, 14, 0.88)';
  ig.fillRect(0, 102, 256, 26);
  ig.fillStyle = '#e2e8f0';
  ig.font = 'bold 11px Arial';
  ig.textAlign = 'left';
  ig.fillText('● 102.5 FM  ·  22°C', 14, 119);
  const infotainment = new THREE.CanvasTexture(ic);
  infotainment.colorSpace = THREE.SRGBColorSpace;

  cachedTextures = { tireTread, brakeRotor, grilleMesh, cluster, infotainment };
  return cachedTextures;
}

// =====================================================================
// SILHOUETTE PROFILE TYPES & SCULPTED GEOMETRY HELPERS
// =====================================================================
interface BodyProfile {
  /** Lower body silhouette in 2D (x = local Z [-L/2..+L/2], y = height). */
  lowerPts: Array<[number, number]>;
  wsBaseZ: number;
  wsTopZ: number;
  rwBaseZ: number;
  rwTopZ: number;
  beltY: number;
  roofY: number;
  cabinWFactor: number;
  shoulderWidthFactor: number;
  noseY: number;
  tailY: number;
  archCutY: number;
}

/**
 * Extrude a 2D (z, y) side profile centered on X with smooth bevels,
 * mapping shape +X -> vehicle +Z (front) and shape +Y -> vehicle +Y (up).
 */
function extrudeSideShape(
  shape: THREE.Shape,
  width: number,
  bevelSize: number,
  bevelThickness: number,
  bevelSegments: number,
  curveSegments: number
): THREE.BufferGeometry {
  const innerDepth = Math.max(0.12, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments,
    steps: 2,
  });
  geo.translate(0, 0, -innerDepth / 2);
  geo.rotateY(-Math.PI / 2); // Shape +X -> Vehicle +Z
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpt lower body vertices in 3D so cars look organically curved from EVERY angle:
 * - Plan-view front & rear corner wrap-in (real curved bumpers, no boxy corners)
 * - Side tumblehome & mid-door barrel swell
 * - Muscular wheel-arch fender flares above front & rear axles
 * - Subtle sculpted door waist crease between the axles
 * - Gentle convex hood/trunk crown
 */
function sculptLowerBody(
  geo: THREE.BufferGeometry,
  L: number,
  W: number,
  beltY: number,
  groundClearance: number,
  rearAxleZ: number,
  frontAxleZ: number,
  archR: number,
  isLow: boolean,
  isBoxy: boolean
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const halfL = L * 0.5;
  const halfW = W * 0.5;
  const spanY = Math.max(0.25, beltY - groundClearance);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const zNorm = THREE.MathUtils.clamp(z / halfL, -1, 1); // -1 rear .. +1 front
    const yNorm = THREE.MathUtils.clamp((y - groundClearance) / spanY, 0, 1);
    const xAbs = Math.abs(x);
    const sideMask = THREE.MathUtils.clamp(xAbs / (halfW * 0.65), 0, 1);

    // 1) Plan-view bumper corner taper (real cars wrap smoothly inward at nose & tail)
    const endAmount = Math.max(0, Math.abs(zNorm) - (isBoxy ? 0.8 : 0.64)) / (isBoxy ? 0.2 : 0.36);
    const noseTaper = zNorm > 0
      ? (isLow ? 0.14 : isBoxy ? 0.04 : 0.095)
      : (isLow ? 0.09 : isBoxy ? 0.03 : 0.075);
    const planScale = 1 - endAmount * endAmount * noseTaper;
    x *= planScale;

    // Slight forward bow on center nose bumper / rear bumper
    if (Math.abs(zNorm) > 0.84) {
      const centerCurve = 1 - Math.min(1, (xAbs / halfW) ** 2);
      const bow = (Math.abs(zNorm) - 0.84) / 0.16;
      z += Math.sign(z) * centerCurve * bow * (isLow ? 0.09 : 0.055);
    }

    // 2) Authentic barrel-sided door curvature + upper tumblehome tuck-in
    const doorCrown = Math.sin(yNorm * Math.PI) * (isLow ? 0.045 : 0.032) * sideMask;
    const upperTuck = yNorm > 0.68 ? ((yNorm - 0.68) / 0.32) * (isLow ? 0.065 : isBoxy ? 0.025 : 0.048) * sideMask : 0;
    x += Math.sign(x) * (doorCrown - upperTuck);

    // 3) Muscular flared wheel-arch haunches above front & rear axles
    for (const az of [frontAxleZ, rearAxleZ]) {
      const dz = Math.abs(z - az);
      const flareSpan = archR * 1.45;
      if (dz < flareSpan && sideMask > 0.35) {
        const t = 1 - dz / flareSpan;
        const flareBell = Math.sin(t * Math.PI * 0.5);
        const yArch = Math.max(0, 1 - Math.abs(yNorm - 0.45) * 1.5);
        const flareAmt = flareBell * flareBell * yArch * (isLow ? 0.068 : isBoxy ? 0.048 : 0.042);
        x += Math.sign(x) * flareAmt * sideMask;
      }
    }

    // 4) Crisp subtle recessed side scallop between axles (catches sky/road reflection line)
    if (!isBoxy && z > rearAxleZ + archR * 0.85 && z < frontAxleZ - archR * 0.85 && sideMask > 0.72) {
      const midT = Math.sin(((z - (rearAxleZ + archR * 0.85)) / Math.max(0.4, frontAxleZ - rearAxleZ - archR * 1.7)) * Math.PI);
      const coveY = Math.max(0, 1 - Math.abs(yNorm - 0.38) * 3.2);
      x -= Math.sign(x) * midT * coveY * (isLow ? 0.055 : 0.026);
    }

    // 5) Gentle convex crown across top of hood & fenders so no flat table top
    if (yNorm > 0.84) {
      const centerFactor = 1 - Math.min(1, (xAbs / halfW) ** 2);
      y += centerFactor * (isLow ? 0.028 : 0.036) * ((yNorm - 0.84) / 0.16);
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/**
 * Sculpt greenhouse glass & roof cap with real inward automotive tumblehome
 * (roof narrower than beltline) and softly curved front/rear plan wrap.
 */
function sculptGreenhouse(
  geo: THREE.BufferGeometry,
  beltY: number,
  roofY: number,
  cabinW: number,
  tumblehomeAmount: number
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const hSpan = Math.max(0.25, roofY - beltY);
  const halfW = Math.max(0.2, cabinW * 0.5);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);

    const hT = THREE.MathUtils.clamp((y - beltY) / hSpan, 0, 1);
    // Smooth S-curve tumblehome tapering the greenhouse toward the roof
    const pinch = 1 - Math.pow(hT, 1.15) * tumblehomeAmount;
    x *= pinch;

    // Gentle dome across roof width so sunlight rolls softly over the top
    if (hT > 0.72) {
      const xFrac = Math.min(1, Math.abs(x) / halfW);
      y += (1 - xFrac * xFrac) * 0.035 * ((hT - 0.72) / 0.28);
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/** Smooth rounded automotive tire via LatheGeometry. */
function createTireGeometry(outerR: number, width: number, radialSegs: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const innerR = outerR * 0.67;
  const pts = [
    new THREE.Vector2(innerR, -hw * 0.94),
    new THREE.Vector2(outerR * 0.84, -hw),
    new THREE.Vector2(outerR * 0.955, -hw * 0.93),
    new THREE.Vector2(outerR, -hw * 0.74),
    new THREE.Vector2(outerR, hw * 0.74),
    new THREE.Vector2(outerR * 0.955, hw * 0.93),
    new THREE.Vector2(outerR * 0.84, hw),
    new THREE.Vector2(innerR, hw * 0.94),
    new THREE.Vector2(innerR, -hw * 0.94),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.rotateZ(Math.PI / 2); // Spin around local X axis
  geo.computeVertexNormals();
  return geo;
}

/** Lower body side silhouette with curved nose/tail & semicircular wheel arches. */
function buildLowerBodyShape(
  profile: BodyProfile,
  rearAxleZ: number,
  frontAxleZ: number,
  archR: number,
  bottomY: number,
  halfL: number
): THREE.Shape {
  const s = new THREE.Shape();
  const rBottom = Math.min(archR * 0.25, 0.08);
  const archCenterY = Math.max(bottomY + 0.04, profile.archCutY);
  const rearArchStart = rearAxleZ - archR;
  const frontArchStart = frontAxleZ - archR;
  const frontArchEnd = frontAxleZ + archR;

  s.moveTo(-halfL + 0.08, bottomY + rBottom);
  s.quadraticCurveTo(-halfL + 0.14, bottomY, Math.min(-halfL + 0.35, rearArchStart - 0.05), bottomY);
  s.lineTo(rearArchStart, bottomY);

  const archSteps = 16;
  for (let i = 0; i <= archSteps; i++) {
    const a = Math.PI - (i / archSteps) * Math.PI;
    s.lineTo(rearAxleZ + Math.cos(a) * archR, Math.max(bottomY, archCenterY + Math.sin(a) * archR));
  }

  s.lineTo(frontArchStart, bottomY);

  for (let i = 0; i <= archSteps; i++) {
    const a = Math.PI - (i / archSteps) * Math.PI;
    s.lineTo(frontAxleZ + Math.cos(a) * archR, Math.max(bottomY, archCenterY + Math.sin(a) * archR));
  }

  s.lineTo(Math.max(frontArchEnd + 0.08, halfL - 0.28), bottomY);
  s.quadraticCurveTo(halfL - 0.04, bottomY + 0.01, halfL, bottomY + 0.14);

  const pts = profile.lowerPts;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i === 0) s.lineTo(x, y);
    else {
      const [px, py] = pts[i - 1];
      s.quadraticCurveTo(px, py, (px + x) * 0.5, (py + y) * 0.5);
    }
  }
  const last = pts[pts.length - 1];
  s.lineTo(last[0], last[1]);
  s.closePath();
  return s;
}

function getProfileForSpec(spec: VehicleSpec, L: number, H: number, wheelR: number, groundClearance: number): BodyProfile {
  const halfL = L * 0.5;
  const cat = spec.category;

  if (cat === 'hyper_azraq') {
    const beltY = groundClearance + H * 0.44;
    const roofY = H * 0.96;
    return {
      lowerPts: [
        [halfL + 0.02, groundClearance + 0.28],
        [halfL - 0.18, groundClearance + H * 0.36],
        [halfL * 0.62, beltY + 0.02],
        [halfL * 0.3, beltY + 0.04],
        [-halfL * 0.2, beltY + 0.07],
        [-halfL * 0.62, beltY + 0.12],
        [-halfL + 0.18, beltY + 0.06],
        [-halfL, groundClearance + H * 0.42],
        [-halfL - 0.02, groundClearance + 0.18],
      ],
      wsBaseZ: halfL * 0.44,
      wsTopZ: halfL * 0.08,
      rwBaseZ: -halfL * 0.72,
      rwTopZ: -halfL * 0.26,
      beltY,
      roofY,
      cabinWFactor: 0.78,
      shoulderWidthFactor: 0.94,
      noseY: groundClearance + 0.28,
      tailY: beltY + 0.04,
      archCutY: wheelR * 0.96,
    };
  }

  if (cat === 'wedge_verde' || cat === 'supercar') {
    const beltY = groundClearance + H * 0.42;
    const roofY = H * 0.95;
    return {
      lowerPts: [
        [halfL + 0.04, groundClearance + 0.2],
        [halfL - 0.28, groundClearance + H * 0.32],
        [halfL * 0.56, beltY - 0.02],
        [halfL * 0.25, beltY + 0.02],
        [-halfL * 0.18, beltY + 0.06],
        [-halfL * 0.68, beltY + 0.11],
        [-halfL + 0.08, beltY + 0.08],
        [-halfL - 0.01, groundClearance + H * 0.4],
        [-halfL - 0.02, groundClearance + 0.16],
      ],
      wsBaseZ: halfL * 0.52,
      wsTopZ: halfL * 0.04,
      rwBaseZ: -halfL * 0.74,
      rwTopZ: -halfL * 0.28,
      beltY,
      roofY,
      cabinWFactor: 0.77,
      shoulderWidthFactor: 0.95,
      noseY: groundClearance + 0.2,
      tailY: beltY + 0.06,
      archCutY: wheelR * 0.95,
    };
  }

  if (cat === 'coupe_911' || cat === 'sports_car' || cat === 'sports_coupe') {
    const beltY = groundClearance + H * 0.46;
    const roofY = H * 0.97;
    return {
      lowerPts: [
        [halfL, groundClearance + 0.28],
        [halfL - 0.16, groundClearance + H * 0.4],
        [halfL * 0.58, beltY + 0.03],
        [halfL * 0.32, beltY + 0.01],
        [-halfL * 0.18, beltY + 0.05],
        [-halfL * 0.62, beltY + 0.09],
        [-halfL + 0.14, beltY + 0.04],
        [-halfL, groundClearance + H * 0.38],
        [-halfL, groundClearance + 0.16],
      ],
      wsBaseZ: halfL * 0.36,
      wsTopZ: -halfL * 0.02,
      rwBaseZ: -halfL * 0.78,
      rwTopZ: -halfL * 0.28,
      beltY,
      roofY,
      cabinWFactor: 0.81,
      shoulderWidthFactor: 0.94,
      noseY: groundClearance + 0.28,
      tailY: beltY + 0.04,
      archCutY: wheelR * 0.97,
    };
  }

  if (cat === 'family_mpv') {
    const beltY = groundClearance + H * 0.43;
    const roofY = H * 0.98;
    return {
      lowerPts: [
        [halfL, groundClearance + 0.3],
        [halfL - 0.06, beltY - 0.03],
        [halfL * 0.62, beltY + 0.02],
        [-halfL * 0.9, beltY + 0.02],
        [-halfL, beltY - 0.03],
        [-halfL, groundClearance + 0.2],
      ],
      wsBaseZ: halfL * 0.64,
      wsTopZ: halfL * 0.24,
      rwBaseZ: -halfL * 0.95,
      rwTopZ: -halfL * 0.84,
      beltY,
      roofY,
      cabinWFactor: 0.9,
      shoulderWidthFactor: 0.97,
      noseY: groundClearance + 0.3,
      tailY: beltY - 0.02,
      archCutY: wheelR * 0.96,
    };
  }

  if (cat === 'luxury_suv_box') {
    const beltY = groundClearance + H * 0.48;
    const roofY = H * 0.98;
    return {
      lowerPts: [
        [halfL, groundClearance + 0.34],
        [halfL - 0.05, beltY - 0.02],
        [halfL * 0.4, beltY + 0.02],
        [-halfL * 0.92, beltY + 0.02],
        [-halfL, beltY - 0.02],
        [-halfL, groundClearance + 0.22],
      ],
      wsBaseZ: halfL * 0.38,
      wsTopZ: halfL * 0.24,
      rwBaseZ: -halfL * 0.94,
      rwTopZ: -halfL * 0.88,
      beltY,
      roofY,
      cabinWFactor: 0.89,
      shoulderWidthFactor: 0.97,
      noseY: groundClearance + 0.34,
      tailY: beltY - 0.02,
      archCutY: wheelR * 0.98,
    };
  }

  if (cat === 'luxury_suv_sleek' || cat === 'expedition_suv' || cat === 'patrol_suv') {
    const beltY = groundClearance + H * 0.46;
    const roofY = H * 0.97;
    return {
      lowerPts: [
        [halfL, groundClearance + 0.32],
        [halfL - 0.1, beltY - 0.06],
        [halfL * 0.44, beltY + 0.02],
        [-halfL * 0.9, beltY + 0.04],
        [-halfL, beltY - 0.04],
        [-halfL, groundClearance + 0.22],
      ],
      wsBaseZ: halfL * 0.44,
      wsTopZ: halfL * 0.16,
      rwBaseZ: -halfL * 0.92,
      rwTopZ: -halfL * 0.78,
      beltY,
      roofY,
      cabinWFactor: 0.87,
      shoulderWidthFactor: 0.95,
      noseY: groundClearance + 0.32,
      tailY: beltY,
      archCutY: wheelR * 0.98,
    };
  }

  if (cat === 'pickup') {
    const beltY = groundClearance + H * 0.46;
    const bedFloorY = groundClearance + H * 0.24;
    const roofY = H * 0.96;
    const cabBackZ = -0.2;
    return {
      lowerPts: [
        [halfL, groundClearance + 0.28],
        [halfL - 0.1, beltY - 0.04],
        [halfL * 0.42, beltY + 0.01],
        [cabBackZ, beltY + 0.01],
        [cabBackZ - 0.04, bedFloorY],
        [-halfL + 0.04, bedFloorY],
        [-halfL, bedFloorY],
        [-halfL, groundClearance + 0.2],
      ],
      wsBaseZ: halfL * 0.42,
      wsTopZ: halfL * 0.16,
      rwBaseZ: cabBackZ - 0.02,
      rwTopZ: cabBackZ + 0.06,
      beltY,
      roofY,
      cabinWFactor: 0.86,
      shoulderWidthFactor: 0.95,
      noseY: groundClearance + 0.28,
      tailY: beltY - 0.02,
      archCutY: wheelR * 0.98,
    };
  }

  if (cat === 'truck') {
    const beltY = groundClearance + H * 0.32;
    const roofY = H * 0.92;
    return {
      lowerPts: [
        [halfL, groundClearance + 0.3],
        [halfL - 0.04, beltY],
        [-halfL, beltY],
        [-halfL, groundClearance + 0.25],
      ],
      wsBaseZ: halfL * 0.94,
      wsTopZ: halfL * 0.84,
      rwBaseZ: halfL * 0.34,
      rwTopZ: halfL * 0.36,
      beltY,
      roofY,
      cabinWFactor: 0.9,
      shoulderWidthFactor: 0.96,
      noseY: groundClearance + 0.3,
      tailY: beltY,
      archCutY: wheelR * 0.95,
    };
  }

  // Sleek modern sedans (Rolls-Royce, Mercedes S-Class, BMW M5, Camry, Police, Taxi)
  const isStately = cat === 'luxury_sedan';
  const beltY = groundClearance + H * (isStately ? 0.5 : 0.46);
  const roofY = H * 0.97;
  return {
    lowerPts: [
      [halfL, groundClearance + 0.24],
      [halfL - (isStately ? 0.06 : 0.16), groundClearance + H * (isStately ? 0.46 : 0.39)],
      [halfL * 0.48, beltY],
      [-halfL * 0.52, beltY + 0.02],
      [-halfL * 0.86, beltY - 0.01],
      [-halfL, groundClearance + H * 0.4],
      [-halfL, groundClearance + 0.16],
    ],
    wsBaseZ: halfL * (isStately ? 0.32 : 0.38),
    wsTopZ: halfL * (isStately ? 0.1 : 0.08),
    rwBaseZ: -halfL * 0.72,
    rwTopZ: -halfL * (isStately ? 0.42 : 0.38),
    beltY,
    roofY,
    cabinWFactor: 0.84,
    shoulderWidthFactor: 0.94,
    noseY: groundClearance + 0.24,
    tailY: beltY - 0.02,
    archCutY: wheelR * 0.96,
  };
}

export function buildVehicleModel(
  spec: VehicleSpec,
  paintHex: string,
  contactShadowTex: THREE.Texture,
  isSimplified = false,
  plateTex?: THREE.Texture
): VehicleVisual {
  const root = new THREE.Group();
  const chassis = new THREE.Group(); // independent sprung body for real pitch/roll/heave!
  root.add(chassis);

  const tex = getAutoTextures();
  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const halfL = L * 0.5;
  const cat = spec.category;

  const isLow =
    cat === 'supercar' ||
    cat === 'sports_car' ||
    cat === 'sports_coupe' ||
    cat === 'coupe_911' ||
    cat === 'wedge_verde' ||
    cat === 'hyper_azraq';
  const isSuv =
    cat === 'luxury_suv_box' ||
    cat === 'luxury_suv_sleek' ||
    cat === 'expedition_suv' ||
    cat === 'patrol_suv';
  const isMpv = cat === 'family_mpv';
  const isPickup = cat === 'pickup';
  const isTruck = cat === 'truck';
  const isBoxy = cat === 'luxury_suv_box' || isTruck || isMpv;

  const wheelR = isTruck ? 0.52 : isLow ? 0.365 : isSuv || isPickup ? 0.46 : isMpv ? 0.4 : 0.385;
  const wheelW = isLow ? 0.31 : isSuv ? 0.3 : 0.27;
  const groundClearance = isLow ? 0.14 : isSuv || isPickup ? 0.28 : isMpv ? 0.19 : 0.18;
  const frontAxleZ = isTruck ? L * 0.32 : L * 0.315;
  const rearAxleZ = isTruck ? -L * 0.28 : -L * 0.315;

  const bevelSegs = isSimplified ? 2 : 3;
  const curveSegs = isSimplified ? 8 : 14;

  // --- SHOWROOM PBR MATERIALS (vivid clearcoat reflections on every car!) ---
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintHex),
    metalness: 0.12,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    iridescence: 0.22,
    iridescenceIOR: 1.3,
    envMapIntensity: 1.55,
  });
  const bodyMaterials: THREE.MeshPhysicalMaterial[] = [paintMat];

  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.secondaryColor ?? '#0d131f'),
    metalness: 0.42,
    roughness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.4,
  });

  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: '#0d1016',
    metalness: 0.5,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.6,
  });
  const matteTrimMat = new THREE.MeshStandardMaterial({
    color: '#171b24',
    roughness: 0.74,
    metalness: 0.18,
  });
  const wheelWellMat = new THREE.MeshStandardMaterial({
    color: '#0a0c10',
    roughness: 0.95,
    metalness: 0.04,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: '#090b0f',
    roughness: 0.9,
    metalness: 0.1,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    metalness: 0.97,
    roughness: 0.08,
    envMapIntensity: 2.0,
  });
  const mirrorGlassMat = new THREE.MeshStandardMaterial({
    color: '#dbeafe',
    metalness: 1.0,
    roughness: 0.02,
    envMapIntensity: 2.2,
  });
  const grilleMeshMat = new THREE.MeshStandardMaterial({
    color: '#22262f',
    map: tex.grilleMesh,
    roughness: 0.42,
    metalness: 0.65,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0c1f33',
    metalness: 0.0,
    roughness: 0.04,
    ior: 1.52,
    transparent: true,
    opacity: isSimplified ? 0.84 : 0.36,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.95,
    depthWrite: false,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#1e2128',
    map: tex.tireTread,
    roughness: 0.86,
    metalness: 0.05,
  });
  const rimAccentHex =
    cat === 'hyper_azraq' || cat === 'wedge_verde' || cat === 'luxury_sedan'
      ? '#e2c98c'
      : cat === 'german_sport_sedan' || cat === 'coupe_911' || cat === 'supercar'
        ? '#dbe2ea'
        : '#e2e8f0';
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimAccentHex,
    metalness: 0.95,
    roughness: 0.14,
    envMapIntensity: 1.9,
  });
  const brakeDiscMat = new THREE.MeshStandardMaterial({
    color: '#9aa3af',
    map: tex.brakeRotor,
    metalness: 0.88,
    roughness: 0.3,
  });
  const caliperColor =
    cat === 'wedge_verde'
      ? '#eab308'
      : cat === 'hyper_azraq'
        ? '#2563eb'
        : isLow || cat === 'german_sport_sedan' || cat === 'luxury_suv_box'
          ? '#dc2626'
          : '#94a3b8';
  const caliperMat = new THREE.MeshStandardMaterial({
    color: caliperColor,
    metalness: 0.6,
    roughness: 0.26,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    emissive: '#e0f2fe',
    emissiveIntensity: 0.95,
    roughness: 0.06,
    metalness: 0.25,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#dbeafe',
    emissiveIntensity: 1.25,
    roughness: 0.04,
  });
  const amberSignalMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 0.4,
    roughness: 0.15,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: '#991b1b',
    emissive: '#ff1e2d',
    emissiveIntensity: 0.9,
    roughness: 0.08,
  });
  const smokedHousingMat = new THREE.MeshStandardMaterial({
    color: '#0e1116',
    roughness: 0.18,
    metalness: 0.52,
  });

  // Grounded soft contact shadow (remains fixed on road asphalt!)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 1.48, L * 1.26),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.66,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.014;
  root.add(shadowPlane);

  // --- 1. SCULPTED LOWER BODY SHELL (curved planform + tumblehome + flared arches!) ---
  const profile = getProfileForSpec(spec, L, H, wheelR, groundClearance);
  const archR = wheelR * 1.13;
  const bevel = isLow ? 0.095 : 0.085;
  const lowerShape = buildLowerBodyShape(profile, rearAxleZ, frontAxleZ, archR, groundClearance, halfL);
  const lowerBodyGeo = extrudeSideShape(lowerShape, W, bevel, bevel, bevelSegs, curveSegs);
  sculptLowerBody(lowerBodyGeo, L, W, profile.beltY, groundClearance, rearAxleZ, frontAxleZ, archR, isLow, isBoxy);
  const bodyMesh = new THREE.Mesh(lowerBodyGeo, paintMat);
  bodyMesh.castShadow = !isSimplified;
  bodyMesh.receiveShadow = true;
  chassis.add(bodyMesh);

  // Subtle recessed dark underbody pan & curved wheel-well liners
  const pan = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.12, L * 0.92), wheelWellMat);
  pan.position.set(0, groundClearance + 0.06, 0);
  chassis.add(pan);

  const linerGeo = new THREE.CylinderGeometry(archR * 0.99, archR * 0.99, W * 0.94, isSimplified ? 10 : 18, 1, false, 0, Math.PI);
  linerGeo.rotateZ(Math.PI / 2);
  const tubGeo = new THREE.CylinderGeometry(archR * 0.92, archR * 0.92, wheelW * 1.18, isSimplified ? 10 : 18, 1, false, 0, Math.PI);
  tubGeo.rotateZ(Math.PI / 2);
  for (const az of [frontAxleZ, rearAxleZ]) {
    if (isPickup && az === rearAxleZ) {
      for (const sx of [-1, 1]) {
        const tub = new THREE.Mesh(tubGeo, wheelWellMat);
        tub.position.set(sx * (W * 0.34), Math.max(groundClearance + 0.04, profile.archCutY), az);
        chassis.add(tub);
      }
    } else {
      const liner = new THREE.Mesh(linerGeo, wheelWellMat);
      liner.position.set(0, Math.max(groundClearance + 0.04, profile.archCutY), az);
      chassis.add(liner);
    }
  }

  // Side skirts / rocker trim + front aero splitter + rear diffuser
  const skirtLen = Math.max(0.8, frontAxleZ - rearAxleZ - archR * 2.02);
  for (const sx of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.095, skirtLen), isLow ? glossBlackMat : matteTrimMat);
    skirt.position.set(sx * (W * 0.5 - 0.015), groundClearance + 0.05, (frontAxleZ + rearAxleZ) * 0.5);
    chassis.add(skirt);
  }
  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.075, 0.3), isLow ? glossBlackMat : matteTrimMat);
  frontSplitter.position.set(0, groundClearance + 0.04, halfL - 0.03);
  chassis.add(frontSplitter);

  const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, isLow ? 0.24 : 0.17, 0.22), isLow ? glossBlackMat : matteTrimMat);
  rearDiffuser.position.set(0, groundClearance + (isLow ? 0.12 : 0.1), -halfL + 0.04);
  chassis.add(rearDiffuser);

  if (!isSimplified && isLow) {
    for (const fx of [-0.54, -0.27, 0, 0.27, 0.54]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.18, 0.2), glossBlackMat);
      fin.position.set(fx, groundClearance + 0.1, -halfL - 0.015);
      chassis.add(fin);
    }
  }

  // Subtle hood power crown matching sculpted fenders
  if (!isTruck) {
    const hoodStartZ = profile.wsBaseZ + 0.08;
    const hoodLen = Math.max(0.5, halfL - hoodStartZ - 0.22);
    const hoodCenterZ = hoodStartZ + hoodLen * 0.5;
    const hoodDomeGeo = new THREE.CylinderGeometry(W * 0.35, W * 0.41, hoodLen, 12, 1, false, -0.5, 1.0);
    hoodDomeGeo.rotateX(Math.PI / 2);
    hoodDomeGeo.rotateZ(Math.PI);
    hoodDomeGeo.scale(1, 0.11, 1);
    const hoodDome = new THREE.Mesh(
      hoodDomeGeo,
      cat === 'luxury_sedan' || cat === 'hyper_azraq' ? secondaryMat : paintMat
    );
    hoodDome.position.set(0, profile.beltY - 0.036, hoodCenterZ);
    hoodDome.rotation.x = isLow ? 0.12 : isSuv || isPickup || isMpv ? 0.025 : 0.06;
    chassis.add(hoodDome);
  }

  // Subtle crisp door panel shut-lines (vertical seams separating front/rear doors & fenders!)
  if (!isSimplified && !isTruck) {
    const seamH = (profile.beltY - groundClearance) * 0.72;
    const seamY = groundClearance + seamH * 0.56;
    const doorSeams = isLow
      ? [profile.wsBaseZ - 0.1, -0.25]
      : [profile.wsBaseZ - 0.12, (profile.wsBaseZ + profile.rwBaseZ) * 0.5, profile.rwBaseZ + 0.12];
    for (const sx of [-1, 1]) {
      for (const sz of doorSeams) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.015, seamH, 0.018), seamMat);
        seam.position.set(sx * (W * 0.495), seamY, sz);
        chassis.add(seam);
      }
    }
  }

  // --- 2. SCULPTED TUMBLEHOME GREENHOUSE & CLEAR OPTICAL GLASS ---
  const cabinW = W * profile.cabinWFactor;
  const cabinH = Math.max(0.32, profile.roofY - profile.beltY);
  const tumblehome = isLow ? 0.18 : isBoxy ? 0.065 : 0.125;

  const cabinShape = new THREE.Shape();
  const roofCurve = isLow ? 0.07 : 0.048;
  cabinShape.moveTo(profile.rwBaseZ, profile.beltY - 0.05);
  cabinShape.lineTo(profile.wsBaseZ, profile.beltY - 0.05);
  cabinShape.quadraticCurveTo(
    (profile.wsBaseZ + profile.wsTopZ) * 0.5 + 0.04,
    profile.beltY + cabinH * 0.58,
    profile.wsTopZ,
    profile.roofY - 0.03
  );
  cabinShape.quadraticCurveTo(
    (profile.wsTopZ + profile.rwTopZ) * 0.5,
    profile.roofY + roofCurve,
    profile.rwTopZ,
    profile.roofY - 0.04
  );
  cabinShape.quadraticCurveTo(
    (profile.rwTopZ + profile.rwBaseZ) * 0.5 - 0.03,
    profile.beltY + cabinH * 0.54,
    profile.rwBaseZ,
    profile.beltY - 0.05
  );
  cabinShape.closePath();

  const glassGeo = extrudeSideShape(cabinShape, cabinW, 0.03, 0.042, bevelSegs, curveSegs);
  sculptGreenhouse(glassGeo, profile.beltY, profile.roofY, cabinW, tumblehome);
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.castShadow = false;
  glassMesh.renderOrder = 2;
  chassis.add(glassMesh);

  // Solid sculpted roof cap (two-tone contrast on luxury/hyper/SUV/MPV!)
  const roofMat =
    spec.secondaryColor && cat !== 'taxi' && cat !== 'police' && cat !== 'pickup' && cat !== 'truck'
      ? secondaryMat
      : cat === 'luxury_suv_sleek' || cat === 'german_sport_sedan' || isMpv
        ? glossBlackMat
        : paintMat;
  const roofTopW = cabinW * (1 - tumblehome * 0.92);
  const roofShape = new THREE.Shape();
  roofShape.moveTo(profile.rwTopZ - 0.06, profile.roofY - 0.045);
  roofShape.quadraticCurveTo(
    (profile.wsTopZ + profile.rwTopZ) * 0.5,
    profile.roofY + roofCurve + 0.025,
    profile.wsTopZ + 0.06,
    profile.roofY - 0.045
  );
  roofShape.lineTo(profile.wsTopZ + 0.03, profile.roofY - 0.088);
  roofShape.lineTo(profile.rwTopZ - 0.03, profile.roofY - 0.088);
  roofShape.closePath();
  const roofGeo = extrudeSideShape(roofShape, roofTopW * 1.03, 0.026, 0.038, bevelSegs, curveSegs);
  const roofCap = new THREE.Mesh(roofGeo, roofMat);
  roofCap.position.y = -0.01;
  roofCap.castShadow = !isSimplified;
  chassis.add(roofCap);

  // Shark-fin roof antenna on modern sedans, SUVs, MPVs
  if (!isSimplified && !isTruck && !isLow) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.18), roofMat);
    fin.position.set(0, profile.roofY + 0.055, profile.rwTopZ + 0.28);
    fin.rotation.x = -0.35;
    chassis.add(fin);
  }

  // Slim sculpted A, B, C pillars + window sills + windshield wipers
  if (!isSimplified) {
    const pillarMat = cat === 'luxury_suv_sleek' || cat === 'family_sedan' || isMpv ? glossBlackMat : roofMat;
    const addSlopedPillar = (zBottom: number, zTop: number, xSign: number, thick: number) => {
      const dz = zTop - zBottom;
      const dy = profile.roofY - profile.beltY - 0.06;
      const len = Math.hypot(dz, dy);
      const angle = Math.atan2(dz, dy);
      const tiltZ = xSign * tumblehome * 0.42;
      const midX = xSign * (cabinW * 0.485 * (1 - tumblehome * 0.46));
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.054, len * 0.92, thick), pillarMat);
      mesh.position.set(midX, profile.beltY + dy * 0.48, (zBottom + zTop) * 0.5);
      mesh.rotation.set(angle, 0, tiltZ);
      chassis.add(mesh);
    };
    for (const sx of [-1, 1]) {
      addSlopedPillar(profile.wsBaseZ - 0.03, profile.wsTopZ + 0.01, sx, 0.072);
      addSlopedPillar(profile.rwBaseZ + 0.03, profile.rwTopZ - 0.01, sx, isSuv || isMpv ? 0.115 : 0.095);
      if (!isLow && !isPickup) {
        const midBase = (profile.wsBaseZ + profile.rwBaseZ) * 0.5;
        const midTop = (profile.wsTopZ + profile.rwTopZ) * 0.5;
        addSlopedPillar(midBase, midTop, sx, 0.072);
      }
      if (isSuv || isMpv) {
        addSlopedPillar(THREE.MathUtils.lerp(profile.wsBaseZ, profile.rwBaseZ, 0.72), THREE.MathUtils.lerp(profile.wsTopZ, profile.rwTopZ, 0.72), sx, 0.068);
      }
      // Chrome / gloss-black window beltline strip
      const winLen = Math.max(0.6, profile.wsBaseZ - profile.rwBaseZ - 0.14);
      const winTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.028, winLen),
        isLow ? glossBlackMat : chromeMat
      );
      winTrim.position.set(sx * (cabinW * 0.5 + 0.008), profile.beltY + 0.006, (profile.wsBaseZ + profile.rwBaseZ) * 0.5);
      chassis.add(winTrim);
    }
    // Dual front windshield wiper blades resting neatly at windshield cowl
    for (const wx of [-0.28, 0.22]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.022, 0.028), matteTrimMat);
      wiper.position.set(wx, profile.beltY + 0.025, profile.wsBaseZ + 0.02);
      wiper.rotation.y = -0.14;
      chassis.add(wiper);
    }
  }

  // --- 3. COMPLETE DETAILED 3D CABIN INTERIOR (visible cleanly through clear glass!) ---
  const cabinCenterZ = (profile.wsBaseZ + profile.rwBaseZ) * 0.5;
  if (!isSimplified) {
    const interiorDarkMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.88, metalness: 0.05 });
    const carpetMat = new THREE.MeshStandardMaterial({ color: '#0e1014', roughness: 0.96, metalness: 0.02 });
    const leatherHex =
      cat === 'luxury_sedan' || cat === 'german_luxury_sedan' || isMpv
        ? '#6b4226' // rich cognac / saddle tan leather
        : cat === 'hyper_azraq'
          ? '#1e3a5f'
          : cat === 'wedge_verde'
            ? '#1f2937'
            : '#252933';
    const leatherMat = new THREE.MeshStandardMaterial({ color: leatherHex, roughness: 0.56, metalness: 0.06 });
    const accentTrimMat = isLow ? glossBlackMat : chromeMat;

    // Cabin floor pan
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(cabinW * 0.88, 0.06, Math.max(1.0, profile.wsBaseZ - profile.rwBaseZ - 0.16)),
      carpetMat
    );
    floor.position.set(0, profile.beltY - 0.12, cabinCenterZ);
    chassis.add(floor);

    // Sculpted dashboard with upper cowl, horizontal metallic strip, air vents
    const dashZ = profile.wsBaseZ - 0.28;
    const dashY = profile.beltY + cabinH * 0.07;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.86, cabinH * 0.34, 0.44), interiorDarkMat);
    dash.position.set(0, dashY, dashZ);
    const dashLip = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.84, 0.04, 0.36), accentTrimMat);
    dashLip.position.set(0, dashY + cabinH * 0.12, dashZ - 0.05);
    chassis.add(dash, dashLip);

    // Digital instrument cluster directly behind the steering wheel
    const clusterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.115),
      new THREE.MeshBasicMaterial({ map: tex.cluster })
    );
    clusterMesh.position.set(-cabinW * 0.24, dashY + cabinH * 0.14, dashZ - 0.225);
    clusterMesh.rotation.y = Math.PI;
    chassis.add(clusterMesh);

    // Floating center OLED infotainment screen with live blue nav map
    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.165),
      new THREE.MeshBasicMaterial({ map: tex.infotainment })
    );
    const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.19, 0.028), glossBlackMat);
    screenBezel.position.set(0, dashY + cabinH * 0.18, dashZ - 0.21);
    screenMesh.position.set(0, dashY + cabinH * 0.18, dashZ - 0.226);
    screenMesh.rotation.y = Math.PI;
    chassis.add(screenBezel, screenMesh);

    // Center console with armrest lid & metallic gear shifter
    const consoleLen = Math.min(1.5, (profile.wsBaseZ - profile.rwBaseZ) * 0.56);
    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, cabinH * 0.24, consoleLen), interiorDarkMat);
    consoleBox.position.set(0, profile.beltY + cabinH * 0.01, cabinCenterZ + 0.06);
    const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.06, 0.44), leatherMat);
    armrest.position.set(0, profile.beltY + cabinH * 0.15, cabinCenterZ - 0.16);
    const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.12, 8), accentTrimMat);
    shifter.position.set(0, profile.beltY + cabinH * 0.16, cabinCenterZ + 0.28);
    shifter.rotation.x = 0.22;
    chassis.add(consoleBox, armrest, shifter);

    // Realistic 3-spoke steering wheel + center hub + steering column
    const swGroup = new THREE.Group();
    swGroup.position.set(-cabinW * 0.24, profile.beltY + cabinH * 0.22, dashZ - 0.28);
    swGroup.rotation.x = -0.36;
    const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.02, 8, 18), matteTrimMat);
    const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.032, 12), interiorDarkMat);
    swHub.rotation.x = Math.PI / 2;
    const sp1 = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.024, 0.018), accentTrimMat);
    const sp2 = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.12, 0.018), accentTrimMat);
    sp2.position.y = -0.058;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.24, 8), interiorDarkMat);
    col.rotation.x = Math.PI / 2;
    col.position.z = 0.12;
    swGroup.add(swRim, swHub, sp1, sp2, col);
    chassis.add(swGroup);

    // Interior rearview mirror suspended from top windshield edge
    const rvStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 6), matteTrimMat);
    rvStalk.position.set(0, profile.roofY - 0.09, profile.wsTopZ - 0.03);
    const rvHousing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.04), interiorDarkMat);
    rvHousing.position.set(0, profile.roofY - 0.14, profile.wsTopZ - 0.03);
    const rvGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.05), mirrorGlassMat);
    rvGlass.position.set(0, profile.roofY - 0.14, profile.wsTopZ - 0.052);
    rvGlass.rotation.y = Math.PI;
    chassis.add(rvStalk, rvHousing, rvGlass);

    // Front bolstered bucket seats (cushion + backrest + side bolsters + headrests)
    const frontSeatZ = isLow ? cabinCenterZ - 0.18 : profile.wsBaseZ - 0.88;
    for (const sx of [-cabinW * 0.24, cabinW * 0.24]) {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.46), leatherMat);
      cushion.position.set(sx, profile.beltY - 0.05, frontSeatZ + 0.16);
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, cabinH * 0.54, 0.12), leatherMat);
      seatBack.position.set(sx, profile.beltY + cabinH * 0.2, frontSeatZ);
      seatBack.rotation.x = -0.22;
      const bolsterL = new THREE.Mesh(new THREE.BoxGeometry(0.065, cabinH * 0.42, 0.14), leatherMat);
      bolsterL.position.set(sx - 0.19, profile.beltY + cabinH * 0.16, frontSeatZ + 0.05);
      bolsterL.rotation.x = -0.22;
      const bolsterR = bolsterL.clone();
      bolsterR.position.x = sx + 0.19;
      const headRest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.1), leatherMat);
      headRest.position.set(sx, profile.beltY + cabinH * 0.52, frontSeatZ - 0.07);
      chassis.add(cushion, seatBack, bolsterL, bolsterR, headRest);
    }

    // Contoured rear bench seat on sedans, SUVs, MPVs (plus 3rd row on family MPV!)
    if (!isLow && !isPickup && !isTruck) {
      const rearRows = isMpv ? [profile.rwBaseZ + 1.15, profile.rwBaseZ + 0.42] : [profile.rwBaseZ + 0.48];
      for (const rz of rearRows) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.78, 0.1, 0.42), leatherMat);
        bench.position.set(0, profile.beltY - 0.05, rz + 0.14);
        const rBack = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.76, cabinH * 0.48, 0.12), leatherMat);
        rBack.position.set(0, profile.beltY + cabinH * 0.18, rz);
        rBack.rotation.x = -0.16;
        chassis.add(bench, rBack);
        for (const hx of [-cabinW * 0.24, 0, cabinW * 0.24]) {
          const hr = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.09), leatherMat);
          hr.position.set(hx, profile.beltY + cabinH * 0.47, rz - 0.05);
          chassis.add(hr);
        }
      }
    }
  }

  // --- 4. ARTICULATED OPENABLE FRONT DOORS (with wing mirrors, handles & inner cards!) ---
  let leftDoorPivot: THREE.Group | undefined;
  let rightDoorPivot: THREE.Group | undefined;
  const doorH = Math.max(0.32, (profile.beltY - groundClearance) * 0.72);
  const doorLen = isLow ? 1.12 : isSuv || isMpv ? 1.02 : 0.98;
  const doorHingeZ = profile.wsBaseZ - 0.12;
  const doorMidY = groundClearance + doorH * 0.54;

  const buildMirrorAndHandle = (parent: THREE.Object3D, sx: number, localX: number, localMirrorZ: number, localHandleZ: number, mirrorY: number, handleY: number) => {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.036, 0.068), glossBlackMat);
    stalk.position.set(localX - sx * 0.03, mirrorY - 0.025, localMirrorZ);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.095, 0.155), isLow ? glossBlackMat : paintMat);
    cap.position.set(localX + sx * 0.038, mirrorY, localMirrorZ - 0.02);
    const signalStrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.022), amberSignalMat);
    signalStrip.position.set(localX + sx * 0.042, mirrorY - 0.01, localMirrorZ + 0.058);
    const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.072), mirrorGlassMat);
    mGlass.position.set(localX + sx * 0.036, mirrorY, localMirrorZ - 0.1);
    mGlass.rotation.y = Math.PI;
    parent.add(stalk, cap, signalStrip, mGlass);

    if (!isSimplified) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.22), isLow ? glossBlackMat : chromeMat);
      handle.position.set(localX + sx * 0.008, handleY, localHandleZ);
      parent.add(handle);
    }
  };

  if (!isSimplified && !isTruck) {
    const cardMat = new THREE.MeshStandardMaterial({ color: '#1b1e26', roughness: 0.78 });
    const makeDoor = (sx: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(sx * (W * 0.49), doorMidY, doorHingeZ);
      // Outer painted sculpted skin panel (flush along body flank when closed)
      const outer = new THREE.Mesh(new THREE.BoxGeometry(0.048, doorH, doorLen), paintMat);
      outer.position.set(0, 0, -doorLen * 0.5);
      // Inner door trim card with padded armrest & metallic pull handle
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.03, doorH * 0.88, doorLen * 0.92), cardMat);
      card.position.set(-sx * 0.034, 0, -doorLen * 0.5);
      const armPad = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.065, doorLen * 0.52), matteTrimMat);
      armPad.position.set(-sx * 0.052, -doorH * 0.08, -doorLen * 0.52);
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.035, 0.13), chromeMat);
      pull.position.set(-sx * 0.055, doorH * 0.12, -doorLen * 0.34);
      pivot.add(outer, card, armPad, pull);

      buildMirrorAndHandle(
        pivot,
        sx,
        sx * 0.015,
        -0.12,
        -doorLen * 0.78,
        doorH * 0.5 + 0.085,
        doorH * 0.25
      );
      chassis.add(pivot);
      return pivot;
    };
    leftDoorPivot = makeDoor(-1);
    rightDoorPivot = makeDoor(1);
  } else {
    for (const sx of [-1, 1]) {
      buildMirrorAndHandle(
        chassis,
        sx,
        sx * (W * 0.495),
        profile.wsBaseZ - 0.22,
        profile.wsBaseZ - 0.82,
        profile.beltY + 0.09,
        profile.beltY - 0.13
      );
    }
  }

  // --- 5. CATEGORY-SPECIFIC SHOWROOM EXTERIOR DESIGN ---
  const lampY = Math.min(profile.beltY - 0.08, groundClearance + H * (isLow ? 0.34 : 0.38));

  const addBox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    chassis.add(m);
    return m;
  };
  const addCyl = (r: number, len: number, mat: THREE.Material, x: number, y: number, z: number, segs = 16) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, segs), mat);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    chassis.add(m);
    return m;
  };

  if (cat === 'hyper_azraq') {
    // Bugatti Chiron–inspired sculpted aero styling: horseshoe grille + honeycomb mesh + flush C-line
    const hsFrameGeo = new THREE.CylinderGeometry(0.24, 0.21, 0.085, 22, 1, false, 0, Math.PI * 2);
    hsFrameGeo.rotateX(Math.PI / 2);
    hsFrameGeo.scale(1.0, 1.32, 1.0);
    const hsFrame = new THREE.Mesh(hsFrameGeo, chromeMat);
    hsFrame.position.set(0, groundClearance + 0.24, halfL + 0.02);
    const hsMeshGeo = new THREE.CylinderGeometry(0.19, 0.17, 0.1, 20);
    hsMeshGeo.rotateX(Math.PI / 2);
    hsMeshGeo.scale(1.0, 1.32, 1.0);
    const hsMesh = new THREE.Mesh(hsMeshGeo, grilleMeshMat);
    hsMesh.position.set(0, groundClearance + 0.24, halfL + 0.025);
    chassis.add(hsFrame, hsMesh);

    for (const sx of [-1, 1]) {
      addBox(W * 0.26, 0.19, 0.09, grilleMeshMat, sx * W * 0.3, groundClearance + 0.17, halfL - 0.015);
      addBox(W * 0.22, 0.085, 0.075, smokedHousingMat, sx * W * 0.31, lampY - 0.01, halfL - 0.04);
      for (const ox of [-0.075, -0.025, 0.025, 0.075]) {
        addBox(0.032, 0.042, 0.085, drlMat, sx * W * 0.31 + ox, lampY - 0.01, halfL - 0.032);
      }
      // Signature flush Bugatti C-line curve along shoulder
      const sideX = sx * (W * 0.506);
      const cCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sideX, profile.beltY - 0.02, profile.wsTopZ - 0.1),
        new THREE.Vector3(sideX, profile.beltY + 0.01, -0.06),
        new THREE.Vector3(sideX, profile.beltY * 0.72, -0.34),
        new THREE.Vector3(sideX, groundClearance + 0.24, -0.18),
        new THREE.Vector3(sideX, groundClearance + 0.13, 0.35),
      ]);
      chassis.add(new THREE.Mesh(new THREE.TubeGeometry(cCurve, isSimplified ? 10 : 18, 0.019, 6, false), chromeMat));
      addBox(0.045, (profile.beltY - groundClearance) * 0.54, 0.32, grilleMeshMat, sx * (W * 0.495), groundClearance + (profile.beltY - groundClearance) * 0.42, -0.14);
    }
    addBox(0.045, 0.16, L * 0.26, secondaryMat, 0, profile.beltY + 0.11, -halfL * 0.56, -0.18);
    addBox(W * 0.86, 0.18, 0.09, smokedHousingMat, 0, profile.beltY - 0.08, -halfL + 0.012);
    addBox(W * 0.82, 0.045, 0.1, brakeLightMat, 0, profile.beltY - 0.08, -halfL + 0.006);
    addBox(0.46, 0.1, 0.14, chromeMat, 0, groundClearance + 0.14, -halfL - 0.01);
    addBox(0.38, 0.065, 0.16, wheelWellMat, 0, groundClearance + 0.14, -halfL - 0.012);
  } else if (cat === 'wedge_verde' || cat === 'supercar') {
    // Signature green Lamborghini wedge (`saqr_verde` preserved!) with sculpted vents & Y-LEDs
    for (const sx of [-1, 1]) {
      addBox(W * 0.28, 0.17, 0.1, grilleMeshMat, sx * W * 0.3, groundClearance + 0.15, halfL - 0.015);
      addBox(0.045, 0.28, 0.52, grilleMeshMat, sx * (W * 0.498), groundClearance + 0.32, -0.32);
      addBox(W * 0.24, 0.065, 0.08, smokedHousingMat, sx * W * 0.31, lampY - 0.04, halfL - 0.05, 0, sx * -0.12);
      addBox(0.24, 0.032, 0.09, drlMat, sx * W * 0.32, lampY - 0.03, halfL - 0.042, 0, 0, sx * -0.18);
      addBox(0.14, 0.03, 0.09, drlMat, sx * W * 0.28, lampY - 0.065, halfL - 0.04, 0, 0, sx * 0.5);
      addBox(0.34, 0.06, 0.09, brakeLightMat, sx * W * 0.29, profile.beltY - 0.07, -halfL + 0.005);
      addBox(0.16, 0.04, 0.09, brakeLightMat, sx * W * 0.22, profile.beltY - 0.11, -halfL + 0.005, 0, 0, sx * -0.55);
    }
    for (let i = 0; i < 4; i++) {
      addBox(W * 0.48, 0.025, 0.12, glossBlackMat, 0, profile.beltY + 0.085 - i * 0.015, -halfL * (0.42 + i * 0.09), -0.12);
    }
    addBox(W * 0.9, 0.05, 0.28, glossBlackMat, 0, profile.beltY + 0.22, -halfL + 0.12, 0.1);
    for (const sx of [-W * 0.28, W * 0.28]) {
      addBox(0.05, 0.22, 0.16, glossBlackMat, sx, profile.beltY + 0.11, -halfL + 0.12);
      addBox(0.035, 0.13, 0.32, glossBlackMat, sx * 1.6, profile.beltY + 0.23, -halfL + 0.12);
    }
    const hexGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.16, 6);
    hexGeo.rotateX(Math.PI / 2);
    for (const ex of [-0.14, 0.14]) {
      const tip = new THREE.Mesh(hexGeo, chromeMat);
      tip.position.set(ex, groundClearance + 0.22, -halfL - 0.005);
      chassis.add(tip);
    }
  } else if (cat === 'coupe_911' || cat === 'sports_car' || cat === 'sports_coupe') {
    for (const sx of [-1, 1]) {
      const bezel = addCyl(0.145, 0.11, smokedHousingMat, sx * W * 0.34, lampY + 0.02, halfL - 0.08);
      bezel.rotation.x = Math.PI / 2 - 0.32;
      const lens = addCyl(0.11, 0.115, headlightMat, sx * W * 0.34, lampY + 0.024, halfL - 0.075);
      lens.rotation.x = Math.PI / 2 - 0.32;
      addBox(W * 0.26, 0.17, 0.09, grilleMeshMat, sx * W * 0.3, groundClearance + 0.17, halfL - 0.015);
      addCyl(0.062, 0.16, chromeMat, sx * 0.22, groundClearance + 0.15, -halfL - 0.005);
    }
    addBox(W * 0.3, 0.15, 0.09, grilleMeshMat, 0, groundClearance + 0.16, halfL - 0.015);
    addBox(W * 0.84, 0.11, 0.08, smokedHousingMat, 0, profile.beltY - 0.08, -halfL + 0.008);
    addBox(W * 0.8, 0.042, 0.095, brakeLightMat, 0, profile.beltY - 0.08, -halfL + 0.004);
    addBox(W * 0.8, 0.055, 0.24, paintMat, 0, profile.beltY + 0.075, -halfL + 0.16, 0.26);
  } else if (cat === 'family_mpv') {
    // Luxury Family MPV (Toyota Alphard–inspired wide chrome slatted nose + full-width LED tail)
    addBox(W * 0.68, 0.48, 0.1, grilleMeshMat, 0, groundClearance + 0.44, halfL + 0.006);
    for (let i = -2; i <= 2; i++) {
      addBox(W * 0.64, 0.036, 0.115, chromeMat, 0, groundClearance + 0.44 + i * 0.088, halfL + 0.012);
    }
    for (const sx of [-1, 1]) {
      addBox(W * 0.22, 0.11, 0.08, smokedHousingMat, sx * W * 0.36, groundClearance + 0.68, halfL - 0.015);
      addBox(W * 0.2, 0.042, 0.09, drlMat, sx * W * 0.36, groundClearance + 0.68, halfL - 0.008);
      addBox(0.28, 0.12, 0.08, brakeLightMat, sx * W * 0.34, groundClearance + 0.72, -halfL + 0.006);
      // Sliding rear door chrome track line
      addBox(0.025, 0.025, L * 0.36, chromeMat, sx * (W * 0.505), groundClearance + 0.52, -halfL * 0.28);
    }
    addBox(W * 0.74, 0.036, 0.09, brakeLightMat, 0, groundClearance + 0.72, -halfL + 0.004);
  } else if (cat === 'german_sport_sedan') {
    for (const sx of [-1, 1]) {
      addBox(W * 0.23, 0.28, 0.08, chromeMat, sx * W * 0.15, groundClearance + 0.36, halfL + 0.018);
      addBox(W * 0.195, 0.24, 0.095, grilleMeshMat, sx * W * 0.15, groundClearance + 0.36, halfL + 0.022);
      addBox(W * 0.23, 0.1, 0.08, smokedHousingMat, sx * W * 0.34, lampY, halfL - 0.025);
      for (const ox of [-0.055, 0.055]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.011, 6, 14), drlMat);
        ring.position.set(sx * W * 0.34 + ox, lampY, halfL + 0.018);
        chassis.add(ring);
      }
      addBox(W * 0.21, 0.16, 0.08, grilleMeshMat, sx * W * 0.34, groundClearance + 0.17, halfL - 0.01);
      addBox(W * 0.27, 0.09, 0.08, brakeLightMat, sx * W * 0.31, profile.beltY - 0.09, -halfL + 0.006);
      for (const ox of [-0.085, 0.085]) {
        addCyl(0.048, 0.14, chromeMat, sx * 0.54 + ox, groundClearance + 0.14, -halfL - 0.005);
      }
    }
    addBox(W * 0.78, 0.045, 0.2, glossBlackMat, 0, profile.beltY + 0.045, -halfL + 0.1, 0.25);
  } else if (cat === 'german_luxury_sedan') {
    addBox(W * 0.54, 0.32, 0.08, chromeMat, 0, groundClearance + 0.36, halfL + 0.018);
    addBox(W * 0.5, 0.28, 0.095, grilleMeshMat, 0, groundClearance + 0.36, halfL + 0.022);
    for (let i = -2; i <= 2; i++) {
      addBox(W * 0.48, 0.022, 0.11, chromeMat, 0, groundClearance + 0.36 + i * 0.052, halfL + 0.024);
    }
    for (const sx of [-1, 1]) {
      addBox(W * 0.23, 0.1, 0.08, smokedHousingMat, sx * W * 0.34, lampY, halfL - 0.02);
      addBox(W * 0.21, 0.032, 0.09, drlMat, sx * W * 0.34, lampY + 0.02, halfL - 0.012);
      addBox(W * 0.27, 0.095, 0.08, brakeLightMat, sx * W * 0.3, profile.beltY - 0.1, -halfL + 0.006);
      addBox(0.24, 0.07, 0.12, chromeMat, sx * 0.5, groundClearance + 0.14, -halfL - 0.004);
    }
  } else if (cat === 'luxury_sedan') {
    addBox(W * 0.46, 0.46, 0.1, chromeMat, 0, groundClearance + 0.44, halfL + 0.02);
    for (let i = -4; i <= 4; i++) {
      addBox(0.022, 0.42, 0.12, smokedHousingMat, i * 0.082, groundClearance + 0.44, halfL + 0.025);
    }
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), chromeMat);
    crest.position.set(0, profile.beltY + 0.04, halfL - 0.12);
    chassis.add(crest);
    for (const sx of [-1, 1]) {
      addBox(W * 0.22, 0.08, 0.08, smokedHousingMat, sx * W * 0.33, lampY, halfL - 0.015);
      addBox(W * 0.2, 0.045, 0.09, headlightMat, sx * W * 0.33, lampY, halfL - 0.008);
      addBox(0.14, 0.22, 0.08, brakeLightMat, sx * W * 0.37, profile.beltY - 0.14, -halfL + 0.006);
      addBox(0.22, 0.07, 0.12, chromeMat, sx * 0.48, groundClearance + 0.14, -halfL - 0.004);
    }
  } else if (cat === 'luxury_suv_box') {
    addBox(W * 0.54, 0.32, 0.09, grilleMeshMat, 0, groundClearance + 0.54, halfL + 0.016);
    for (let i = -4; i <= 4; i++) {
      addBox(0.024, 0.29, 0.11, chromeMat, i * 0.09, groundClearance + 0.54, halfL + 0.022);
    }
    for (const sx of [-1, 1]) {
      addCyl(0.14, 0.08, smokedHousingMat, sx * W * 0.34, groundClearance + 0.56, halfL + 0.01);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.016, 6, 16), drlMat);
      ring.position.set(sx * W * 0.34, groundClearance + 0.56, halfL + 0.05);
      chassis.add(ring);
      addBox(0.18, 0.06, skirtLen, chromeMat, sx * (W * 0.53), groundClearance + 0.05, 0);
      addBox(0.22, 0.075, 0.08, brakeLightMat, sx * W * 0.35, groundClearance + 0.52, -halfL + 0.006);
    }
    addCyl(0.39, 0.22, secondaryMat, 0, groundClearance + 0.72, -halfL - 0.1);
    const spareRing = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.035, 8, 22), chromeMat);
    spareRing.position.set(0, groundClearance + 0.72, -halfL - 0.19);
    chassis.add(spareRing);
  } else if (isSuv) {
    addBox(W * 0.58, 0.36, 0.09, grilleMeshMat, 0, groundClearance + 0.52, halfL + 0.016);
    for (let i = -2; i <= 2; i++) {
      addBox(W * 0.54, 0.032, 0.11, chromeMat, 0, groundClearance + 0.52 + i * 0.07, halfL + 0.022);
    }
    for (const sx of [-1, 1]) {
      addBox(0.055, 0.055, Math.max(1.2, profile.wsTopZ - profile.rwTopZ - 0.18), chromeMat, sx * roofTopW * 0.44, profile.roofY + 0.035, (profile.wsTopZ + profile.rwTopZ) * 0.5);
      addBox(0.18, 0.06, skirtLen, matteTrimMat, sx * (W * 0.525), groundClearance + 0.04, 0);
      addBox(W * 0.24, 0.11, 0.08, smokedHousingMat, sx * W * 0.34, groundClearance + 0.62, halfL - 0.015);
      addBox(W * 0.21, 0.042, 0.09, headlightMat, sx * W * 0.34, groundClearance + 0.62, halfL - 0.01);
      addBox(W * 0.25, 0.11, 0.08, brakeLightMat, sx * W * 0.32, groundClearance + 0.62, -halfL + 0.006);
    }
    addBox(W * 0.58, 0.11, 0.16, chromeMat, 0, groundClearance + 0.1, halfL + 0.015, 0.25);
  } else if (isPickup) {
    // Deep hollow ribbed open cargo bed (حوض الوانيت) behind cab
    const bedFrontZ = -0.22;
    const bedRearZ = -halfL;
    const bedLen = bedFrontZ - bedRearZ;
    const bedCenterZ = (bedFrontZ + bedRearZ) * 0.5;
    const bedFloorY = groundClearance + H * 0.24;
    const wallH = Math.max(0.32, profile.beltY - bedFloorY);
    const wallMidY = bedFloorY + wallH * 0.5;
    const wallThick = 0.13;
    const bedLinerMat = new THREE.MeshStandardMaterial({ color: '#171a22', roughness: 0.9, metalness: 0.08 });
    const woodRailMat = new THREE.MeshStandardMaterial({ color: '#8a5a33', roughness: 0.72, metalness: 0.05 });

    addBox(W - wallThick * 1.4, 0.06, bedLen - 0.12, bedLinerMat, 0, bedFloorY + 0.03, bedCenterZ);
    if (!isSimplified) {
      for (let i = -3; i <= 3; i++) {
        addBox(0.05, 0.03, bedLen - 0.26, matteTrimMat, i * (W * 0.11), bedFloorY + 0.065, bedCenterZ);
      }
    }
    for (const sx of [-1, 1]) {
      const wx = sx * (W * 0.5 - wallThick * 0.5);
      addBox(wallThick, wallH, bedLen, paintMat, wx, wallMidY, bedCenterZ);
      addBox(0.03, wallH * 0.92, bedLen - 0.18, bedLinerMat, sx * (W * 0.5 - wallThick - 0.01), wallMidY, bedCenterZ);
      addBox(wallThick + 0.02, 0.055, bedLen, spec.id === 'datsun_pickup' ? woodRailMat : matteTrimMat, wx, profile.beltY + 0.025, bedCenterZ);
    }
    addBox(W - 0.04, wallH, 0.11, paintMat, 0, wallMidY, bedFrontZ - 0.04);
    addBox(W - wallThick * 1.8, wallH * 0.9, 0.03, bedLinerMat, 0, wallMidY, bedFrontZ - 0.1);
    addBox(W - 0.04, wallH, 0.12, paintMat, 0, wallMidY, bedRearZ + 0.06);
    addBox(W - wallThick * 1.8, wallH * 0.9, 0.03, bedLinerMat, 0, wallMidY, bedRearZ + 0.125);
    addBox(W - 0.02, 0.05, 0.13, spec.id === 'datsun_pickup' ? woodRailMat : matteTrimMat, 0, profile.beltY + 0.025, bedRearZ + 0.06);
    addBox(0.24, 0.065, 0.04, chromeMat, 0, profile.beltY - 0.1, bedRearZ - 0.01);

    const bmpMat = spec.id === 'datsun_pickup' ? chromeMat : matteTrimMat;
    addBox(W * 1.01, 0.14, 0.14, bmpMat, 0, groundClearance + 0.16, halfL + 0.02);
    addBox(W * 1.01, 0.14, 0.14, bmpMat, 0, groundClearance + 0.18, -halfL - 0.02);
    addBox(W * 0.62, 0.28, 0.09, grilleMeshMat, 0, groundClearance + 0.46, halfL + 0.016);
    for (let i = -3; i <= 3; i++) {
      addBox(0.025, 0.24, 0.11, chromeMat, i * 0.13, groundClearance + 0.46, halfL + 0.022);
    }
    for (const sx of [-1, 1]) {
      if (spec.id === 'datsun_pickup') {
        addCyl(0.095, 0.08, headlightMat, sx * W * 0.34, groundClearance + 0.48, halfL + 0.015);
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.016, 6, 14), chromeMat);
        bezel.position.set(sx * W * 0.34, groundClearance + 0.48, halfL + 0.055);
        chassis.add(bezel);
        addBox(0.032, 0.08, L * 0.86, secondaryMat, sx * (W * 0.503), groundClearance + 0.52, 0);
      } else {
        addBox(W * 0.22, 0.1, 0.09, headlightMat, sx * W * 0.34, groundClearance + 0.52, halfL + 0.015);
      }
      addBox(0.13, 0.26, 0.08, brakeLightMat, sx * W * 0.39, groundClearance + 0.48, -halfL + 0.005);
    }
  } else if (isTruck) {
    const cargoMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.48, metalness: 0.18 });
    addBox(W * 0.98, H * 0.62, L * 0.6, cargoMat, 0, groundClearance + H * 0.62, -L * 0.18);
    addBox(W * 1.0, H * 0.11, L * 0.6, secondaryMat, 0, groundClearance + H * 0.42, -L * 0.18);
    addBox(W * 0.62, 0.22, 0.08, grilleMeshMat, 0, groundClearance + 0.34, halfL + 0.01);
    for (const sx of [-1, 1]) {
      addBox(W * 0.2, 0.14, 0.08, headlightMat, sx * W * 0.34, groundClearance + 0.38, halfL + 0.01);
      addBox(0.28, 0.16, 0.08, brakeLightMat, sx * W * 0.36, groundClearance + 0.32, -halfL + 0.005);
    }
  } else {
    // Modern sedans: Camry, Taxi, Police interceptor
    addBox(W * 0.62, 0.22, 0.08, grilleMeshMat, 0, groundClearance + 0.24, halfL + 0.016);
    for (let i = 0; i < 3; i++) {
      addBox(W * 0.56, 0.02, 0.095, chromeMat, 0, groundClearance + 0.18 + i * 0.055, halfL + 0.02);
    }
    for (const sx of [-1, 1]) {
      addBox(W * 0.24, 0.09, 0.08, smokedHousingMat, sx * W * 0.33, lampY, halfL - 0.015);
      addBox(W * 0.22, 0.036, 0.09, drlMat, sx * W * 0.33, lampY, halfL - 0.008);
      addBox(W * 0.26, 0.09, 0.08, brakeLightMat, sx * W * 0.3, profile.beltY - 0.1, -halfL + 0.006);
      addCyl(0.05, 0.14, chromeMat, sx * 0.46, groundClearance + 0.14, -halfL - 0.005);
    }
  }

  // Taxi roof sign
  if (cat === 'taxi') {
    const taxiSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.18, 0.28),
      new THREE.MeshStandardMaterial({ color: '#ffd86b', emissive: '#f5b041', emissiveIntensity: 1.0 })
    );
    taxiSign.position.set(0, profile.roofY + 0.11, (profile.wsTopZ + profile.rwTopZ) * 0.5 + 0.12);
    chassis.add(taxiSign);
  }

  // Police lightbar + Saudi green/white door markings
  let policeLightRed: THREE.MeshStandardMaterial | undefined;
  let policeLightBlue: THREE.MeshStandardMaterial | undefined;
  if (cat === 'police') {
    const barZ = (profile.wsTopZ + profile.rwTopZ) * 0.5 + 0.1;
    addBox(1.22, 0.09, 0.28, glossBlackMat, 0, profile.roofY + 0.075, barZ);
    policeLightRed = new THREE.MeshStandardMaterial({ color: '#ff2b2b', emissive: '#ff1e1e', emissiveIntensity: 1.6 });
    policeLightBlue = new THREE.MeshStandardMaterial({ color: '#1f8bff', emissive: '#1e7eff', emissiveIntensity: 1.6 });
    addBox(0.5, 0.11, 0.24, policeLightRed, -0.32, profile.roofY + 0.095, barZ);
    addBox(0.5, 0.11, 0.24, policeLightBlue, 0.32, profile.roofY + 0.095, barZ);
    addBox(W * 0.56, 0.34, 0.12, glossBlackMat, 0, groundClearance + 0.32, halfL + 0.08);
    const pc = document.createElement('canvas');
    pc.width = 512;
    pc.height = 160;
    const pg = pc.getContext('2d')!;
    pg.fillStyle = '#0a4f38';
    pg.fillRect(0, 0, 512, 160);
    pg.fillStyle = '#f8fafc';
    pg.fillRect(0, 120, 512, 14);
    pg.font = 'bold 92px Arial';
    pg.textAlign = 'center';
    pg.textBaseline = 'middle';
    pg.fillStyle = '#ffffff';
    pg.fillText('شرطة', 256, 62);
    const ptex = new THREE.CanvasTexture(pc);
    ptex.colorSpace = THREE.SRGBColorSpace;
    ptex.anisotropy = 4;
    const pmat = new THREE.MeshStandardMaterial({
      map: ptex,
      emissive: '#ffffff',
      emissiveMap: ptex,
      emissiveIntensity: 0.3,
      roughness: 0.35,
    });
    const dMidY = (groundClearance + profile.beltY) * 0.52;
    const dH = (profile.beltY - groundClearance) * 0.58;
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.44, dH), pmat);
      side.position.set(sx * (W * 0.515), dMidY, 0);
      side.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      chassis.add(side);
    }
    const rear = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.62, dH * 0.72), pmat);
    rear.position.set(0, dMidY + 0.04, -halfL - 0.015);
    rear.rotation.y = Math.PI;
    chassis.add(rear);
  }

  // Soft headlight projection cones for night driving
  const headlightCones: THREE.Mesh[] = [];
  if (!isSimplified) {
    const coneGeo = new THREE.ConeGeometry(1.45, 9, 14, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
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
    for (const sx of [-W * 0.32, W * 0.32]) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(sx, lampY - 0.22, halfL + 4.4);
      cone.rotation.x = 0.045;
      chassis.add(cone);
      headlightCones.push(cone);
    }
  }

  // --- 6. SHOWROOM ALLOY WHEELS (grooved tire tread + drilled brake rotors + calipers!) ---
  const tireGeo = createTireGeometry(wheelR, wheelW, isSimplified ? 16 : 26);
  const rimOuterGeo = new THREE.TorusGeometry(wheelR * 0.68, 0.026, isSimplified ? 6 : 10, isSimplified ? 14 : 26);
  rimOuterGeo.rotateY(Math.PI / 2);
  const barrelGeo = new THREE.CylinderGeometry(wheelR * 0.66, wheelR * 0.66, wheelW * 0.84, isSimplified ? 12 : 22, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.16, wheelR * 0.18, wheelW * 0.96, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const spokeCount = isLow ? 10 : isSuv || isMpv ? 6 : 8;
  const spokeGeo = new THREE.BoxGeometry(0.036, wheelR * 0.56, isSuv ? 0.056 : 0.034);
  const discGeo = new THREE.CylinderGeometry(wheelR * 0.51, wheelR * 0.51, 0.042, 18);
  discGeo.rotateZ(Math.PI / 2);
  const caliperGeo = new THREE.BoxGeometry(0.085, wheelR * 0.34, wheelR * 0.22);

  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Object3D[] = [];
  const trackHalf = W * 0.455;
  const axleOffsets = [
    { x: -trackHalf, z: frontAxleZ, front: true },
    { x: trackHalf, z: frontAxleZ, front: true },
    { x: -trackHalf, z: rearAxleZ, front: false },
    { x: trackHalf, z: rearAxleZ, front: false },
  ];

  for (const ax of axleOffsets) {
    const outSign = Math.sign(ax.x);
    const pivot = new THREE.Group();
    pivot.position.set(ax.x, wheelR, ax.z);
    const wheelSpinGroup = new THREE.Group();

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = !isSimplified;
    const barrel = new THREE.Mesh(barrelGeo, glossBlackMat);
    const outerLip = new THREE.Mesh(rimOuterGeo, rimMat);
    outerLip.position.x = outSign * (wheelW * 0.44);
    const hub = new THREE.Mesh(hubGeo, rimMat);
    hub.position.x = outSign * 0.015;
    wheelSpinGroup.add(tire, barrel, outerLip, hub);

    for (let i = 0; i < spokeCount; i++) {
      const ang = (i / spokeCount) * Math.PI * 2;
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      const midR = wheelR * 0.41;
      sp.position.set(outSign * (wheelW * 0.41), Math.cos(ang) * midR, Math.sin(ang) * midR);
      sp.rotation.x = ang;
      wheelSpinGroup.add(sp);
    }

    if (!isSimplified) {
      const disc = new THREE.Mesh(discGeo, brakeDiscMat);
      disc.position.x = outSign * (wheelW * 0.08);
      wheelSpinGroup.add(disc);
      const caliper = new THREE.Mesh(caliperGeo, caliperMat);
      caliper.position.set(outSign * (wheelW * 0.14), wheelR * 0.04, ax.front ? -wheelR * 0.36 : wheelR * 0.36);
      pivot.add(caliper);
    }

    pivot.add(wheelSpinGroup);
    root.add(pivot); // Wheels stay planted on asphalt!

    if (ax.front) wheelPivots.push(pivot);
    wheelMeshes.push(wheelSpinGroup);
  }

  // --- 7. License plates (front & rear) ---
  const plateMat = plateTex
    ? new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35 })
    : new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.4 });
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.16, 0.04), plateMat);
  frontPlate.position.set(0, groundClearance + 0.15, halfL + 0.055);
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.16, 0.04), plateMat);
  rearPlate.position.set(0, groundClearance + 0.24, -halfL - 0.032);
  chassis.add(frontPlate, rearPlate);

  // --- 8. Crash damage visuals (dents + hood smoke) ---
  const dentMat = new THREE.MeshStandardMaterial({ color: '#1a1c20', roughness: 0.95, metalness: 0.1 });
  const dents: THREE.Mesh[] = [];
  const dentSpots: Array<[number, number, number, number, number]> = [
    [-W * 0.34, groundClearance + 0.38, halfL, 0.9, 0],
    [W * 0.34, groundClearance + 0.38, halfL, 0.85, 0],
    [-W * 0.51, groundClearance + 0.44, L * 0.1, 1.0, Math.PI / 2],
    [W * 0.51, groundClearance + 0.44, -L * 0.1, 0.95, Math.PI / 2],
    [W * 0.28, groundClearance + 0.4, -halfL, 0.85, 0],
  ];
  for (const [dx, dy, dz, ds, ry] of isSimplified ? [] : dentSpots) {
    const dent = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), dentMat);
    dent.position.set(dx, dy, dz);
    dent.scale.set(ds, 0.7, 0.28);
    dent.rotation.y = ry;
    dent.visible = false;
    chassis.add(dent);
    dents.push(dent);
  }
  const smokeCanvas = document.createElement('canvas');
  smokeCanvas.width = 64;
  smokeCanvas.height = 64;
  const sctx = smokeCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(70,72,78,0.75)');
  grad.addColorStop(1, 'rgba(70,72,78,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 64, 64);
  const smokeTex = new THREE.CanvasTexture(smokeCanvas);
  const smokePuffs: THREE.Sprite[] = [];
  for (let i = 0; i < (isSimplified ? 0 : 7); i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false })
    );
    sp.position.set(0, H * 0.72, L * 0.34);
    sp.scale.setScalar(0.7);
    sp.visible = false;
    chassis.add(sp);
    smokePuffs.push(sp);
  }
  let damageLevel = 0;
  const basePaint = new THREE.Color(paintHex);

  const cabinHActual = Math.max(0.34, profile.roofY - profile.beltY);
  const driverScale = THREE.MathUtils.clamp((cabinHActual * 0.78) / 0.84, 0.3, 0.46);
  const driverSeatPos = new THREE.Vector3(-cabinW * 0.24, profile.roofY - 0.14 - 1.34 * driverScale, cabinCenterZ + 0.05);

  // Merge static traffic meshes by material for buttery-smooth mobile FPS
  if (isSimplified) {
    root.updateMatrixWorld(true);
    const wheelSet = new Set<THREE.Object3D>(wheelMeshes);
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const removable: THREE.Object3D[] = [];
    chassis.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      let n: THREE.Object3D | null = o;
      while (n && n !== root) {
        if (wheelSet.has(n)) return;
        n = n.parent;
      }
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const arr = byMat.get(o.material as THREE.Material) ?? [];
      arr.push(g.index ? g.toNonIndexed() : g);
      byMat.set(o.material as THREE.Material, arr);
      removable.push(o);
    });
    for (const o of removable) o.parent?.remove(o);
    for (const [mat, geos] of byMat) {
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (!merged) {
        for (const g of geos) chassis.add(new THREE.Mesh(g, mat));
        continue;
      }
      const m = new THREE.Mesh(merged, mat);
      m.receiveShadow = true;
      chassis.add(m);
    }
    for (const wg of wheelMeshes) {
      const parts = [...wg.children].filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
      const byM = new Map<THREE.Material, THREE.BufferGeometry[]>();
      for (const part of parts) {
        const g = part.geometry.clone();
        const arr = byM.get(part.material as THREE.Material) ?? [];
        arr.push(g.index ? g.toNonIndexed() : g);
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
      paintMat.roughness = 0.16 + damageLevel * 0.58;
      paintMat.clearcoat = 1 - damageLevel * 0.8;
      dents.forEach((d, i) => {
        d.visible = damageLevel > 0.12 + i * 0.16;
      });
      for (const sp of smokePuffs) sp.visible = damageLevel > 0.45;
    },
    setLights: (headlightsOn: boolean, braking: boolean, nightFactor: number) => {
      const hlOn = headlightsOn || nightFactor > 0.35;
      headlightMat.emissiveIntensity = hlOn ? 1.9 : 0.22;
      drlMat.emissiveIntensity = hlOn ? 2.3 : 0.9;
      amberSignalMat.emissiveIntensity = hlOn ? 0.9 : 0.25;
      brakeLightMat.emissiveIntensity = braking ? 3.4 : hlOn ? 1.2 : 0.25;
      const coneOpacity = hlOn ? Math.max(0.012, nightFactor * 0.048) : 0;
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
          sp.position.set(Math.sin(elapsed * 2 + i * 2.1) * 0.22, H * 0.72 + t * 1.9, L * 0.34 - t * 0.5);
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
    updateSuspension: (pitchRad: number, rollRad: number, heaveY: number) => {
      chassis.rotation.x = pitchRad;
      chassis.rotation.z = rollRad;
      chassis.position.y = heaveY;
    },
    setDoorsOpen: (left01: number, right01: number) => {
      // +Y rotates rear of left door outward toward -X; -Y swings right door outward toward +X
      if (leftDoorPivot) leftDoorPivot.rotation.y = THREE.MathUtils.clamp(left01, 0, 1) * 1.05;
      if (rightDoorPivot) rightDoorPivot.rotation.y = -THREE.MathUtils.clamp(right01, 0, 1) * 1.05;
    },
  };
}
