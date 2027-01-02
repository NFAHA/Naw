import * as THREE from 'three';
import { CharacterStyle, WeaponId } from './types';

export interface PlayerCharacter {
  root: THREE.Group;
  updateAnimation: (
    dt: number,
    speed: number,
    isSprinting: boolean,
    isGrounded: boolean,
    isSeated: boolean
  ) => void;
  setSeatedScale: (scale: number) => void;
  applyStyle: (style: CharacterStyle) => void;
  setWeapon: (weapon: WeaponId | null) => void;
  swingWeapon: () => void;
}

function createShemaghTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#b91c1c';
  for (let y = 0; y < 128; y += 16) {
    for (let x = 0; x < 128; x += 16) {
      if ((x + y) % 32 === 0) {
        ctx.fillRect(x, y, 8, 8);
        ctx.fillRect(x + 8, y + 8, 5, 5);
      } else {
        ctx.fillStyle = 'rgba(185, 28, 28, 0.35)';
        ctx.fillRect(x, y, 16, 2);
        ctx.fillRect(x, y, 2, 16);
        ctx.fillStyle = '#b91c1c';
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function buildPlayerCharacter(
  contactShadowTex: THREE.Texture,
  crownBackTex?: THREE.Texture
): PlayerCharacter {
  const root = new THREE.Group();

  // Soft contact shadow directly under feet
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.3),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Articulated rig group pivoted at feet (y = 0)
  const rig = new THREE.Group();
  root.add(rig);

  const skinMat = new THREE.MeshStandardMaterial({ color: '#ecc1a0', roughness: 0.62 });
  const sweaterMat = new THREE.MeshStandardMaterial({ color: '#0d1016', roughness: 0.68, metalness: 0.06 });
  const sweaterBackMat = new THREE.MeshStandardMaterial({
    map: crownBackTex,
    color: crownBackTex ? '#ffffff' : '#0d1016',
    roughness: 0.68,
  });
  const whiteLayerMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#10141c', roughness: 0.75 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.48 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#452414', roughness: 0.78 });
  const igalMat = new THREE.MeshStandardMaterial({ color: '#111317', roughness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#f5b041', metalness: 0.85, roughness: 0.25 });
  const ghutraMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.74 });
  const shemaghMat = new THREE.MeshStandardMaterial({ map: createShemaghTexture(), roughness: 0.76 });
  const capBlackMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.58 });
  const bucketHatMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.78 });

  // Torso (local +Z forward, -Z back facing chase camera!)
  const torsoMaterials = [
    sweaterMat,
    sweaterMat,
    sweaterMat,
    sweaterMat,
    sweaterMat,
    sweaterBackMat,
  ];
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.66, 0.34), torsoMaterials);
  torso.position.y = 1.18;
  torso.castShadow = true;
  rig.add(torso);

  // Flowing Saudi thobe skirt (shown only for saudi_thobe outfit!)
  const thobeSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.62, 0.36), whiteLayerMat);
  thobeSkirt.position.y = 0.64;
  thobeSkirt.visible = false;
  rig.add(thobeSkirt);

  // White collar rim peeking cleanly at neck
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.28), whiteLayerMat);
  collar.position.set(0, 1.52, 0);
  rig.add(collar);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.72;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Eyes facing +Z
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.2 });
  const lEye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.04), eyeMat);
  lEye.position.set(-0.09, 0.02, 0.21);
  const rEye = lEye.clone();
  rEye.position.x = 0.09;
  headGroup.add(lEye, rEye);

  // --- HAIR STYLE GROUPS ---
  const hairSpikyGroup = new THREE.Group();
  const hairBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.46), hairMat);
  hairBase.position.set(0, 0.12, -0.02);
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.14), hairMat);
  hairBack.position.set(0, 0.02, -0.18);
  hairSpikyGroup.add(hairBase, hairBack);
  const spikeOffsets = [
    { x: -0.15, y: 0.24, z: -0.06, rz: 0.35, rx: -0.25 },
    { x: 0.0, y: 0.27, z: -0.02, rz: 0.05, rx: -0.35 },
    { x: 0.15, y: 0.24, z: -0.08, rz: -0.32, rx: -0.22 },
    { x: -0.12, y: 0.23, z: 0.1, rz: 0.25, rx: 0.3 },
    { x: 0.12, y: 0.22, z: 0.12, rz: -0.28, rx: 0.32 },
    { x: 0.0, y: 0.2, z: 0.19, rz: 0.0, rx: 0.45 },
  ];
  for (const sp of spikeOffsets) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 5), hairMat);
    spike.position.set(sp.x, sp.y, sp.z);
    spike.rotation.set(sp.rx, 0, sp.rz);
    hairSpikyGroup.add(spike);
  }
  headGroup.add(hairSpikyGroup);

  const hairShortGroup = new THREE.Group();
  const shortTop = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.45), hairMat);
  shortTop.position.set(0, 0.14, -0.01);
  const shortBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.1), hairMat);
  shortBack.position.set(0, 0.05, -0.19);
  hairShortGroup.add(shortTop, shortBack);
  hairShortGroup.visible = false;
  headGroup.add(hairShortGroup);

  const hairWavyGroup = new THREE.Group();
  const wavyCrown = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.2, 0.48), hairMat);
  wavyCrown.position.set(0, 0.14, 0);
  const wavyFront = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.44, 10), hairMat);
  wavyFront.rotation.z = Math.PI / 2;
  wavyFront.position.set(0, 0.24, 0.14);
  const wavyBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.18), hairMat);
  wavyBack.position.set(0, -0.02, -0.17);
  hairWavyGroup.add(wavyCrown, wavyFront, wavyBack);
  hairWavyGroup.visible = false;
  headGroup.add(hairWavyGroup);

  const hairBuzzGroup = new THREE.Group();
  const buzzCap = new THREE.Mesh(new THREE.BoxGeometry(0.435, 0.1, 0.435), hairMat);
  buzzCap.position.set(0, 0.16, -0.01);
  hairBuzzGroup.add(buzzCap);
  hairBuzzGroup.visible = false;
  headGroup.add(hairBuzzGroup);

  // --- HAT / HEADWEAR GROUPS ---
  const buildHeadcloth = (clothMat: THREE.MeshStandardMaterial) => {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.22, 0.49), clothMat);
    top.position.set(0, 0.16, -0.01);
    const backDrape = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.56, 0.22), clothMat);
    backDrape.position.set(0, -0.12, -0.17);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.38), clothMat);
    sideL.position.set(-0.24, -0.04, -0.06);
    const sideR = sideL.clone();
    sideR.position.x = 0.24;
    const igal = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.042, 8, 18), igalMat);
    igal.rotation.x = Math.PI / 2;
    igal.position.set(0, 0.27, -0.01);
    g.add(top, backDrape, sideL, sideR, igal);
    g.visible = false;
    return g;
  };
  const ghutraGroup = buildHeadcloth(ghutraMat);
  const shemaghGroup = buildHeadcloth(shemaghMat);
  headGroup.add(ghutraGroup, shemaghGroup);

  const buildCap = (bodyMat: THREE.MeshStandardMaterial, brimMat: THREE.MeshStandardMaterial) => {
    const g = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.22, 0.47), bodyMat);
    dome.position.set(0, 0.2, -0.01);
    const topBtn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), brimMat);
    topBtn.position.set(0, 0.32, -0.01);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.32), brimMat);
    brim.position.set(0, 0.12, 0.3);
    brim.rotation.x = 0.08;
    g.add(dome, topBtn, brim);
    g.visible = false;
    return g;
  };
  const capBlackGroup = buildCap(capBlackMat, goldMat);
  const capGoldGroup = buildCap(goldMat, capBlackMat);
  headGroup.add(capBlackGroup, capGoldGroup);

  const bucketGroup = new THREE.Group();
  const bCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.22, 16), bucketHatMat);
  bCrown.position.set(0, 0.22, 0);
  const bBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.06, 16), bucketHatMat);
  bBrim.position.set(0, 0.12, 0);
  const bBand = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.04, 16), goldMat);
  bBand.position.set(0, 0.15, 0);
  bucketGroup.add(bCrown, bBrim, bBand);
  bucketGroup.visible = false;
  headGroup.add(bucketGroup);

  rig.add(headGroup);

  // Arms: upper sleeve + lower undershirt/sleeve + skin hands
  const armTopGeo = new THREE.BoxGeometry(0.24, 0.34, 0.24);
  const armWhiteGeo = new THREE.BoxGeometry(0.22, 0.26, 0.22);
  const handGeo = new THREE.BoxGeometry(0.18, 0.14, 0.18);

  const armUpperMeshes: THREE.Mesh[] = [];
  const sleeveMidMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.72 });

  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.4, 0);
    const top = new THREE.Mesh(armTopGeo, sweaterMat);
    top.position.y = -0.14;
    top.castShadow = true;
    // Forearm pivots at the elbow so arms bend naturally while running
    const forearm = new THREE.Group();
    forearm.position.y = -0.3;
    const mid = new THREE.Mesh(armWhiteGeo, sleeveMidMat);
    mid.position.y = -0.11;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.3;
    forearm.add(mid, hand);
    armUpperMeshes.push(top);
    arm.add(top, forearm);
    return { arm, forearm };
  };
  const { arm: leftArm, forearm: leftForearm } = makeArm(-0.44);
  const { arm: rightArm, forearm: rightForearm } = makeArm(0.44);
  rig.add(leftArm, rightArm);

  // --- خيزرانة (bamboo cane) & شبشب (slipper) held in the right hand ---
  const caneGroup = new THREE.Group();
  const bambooMat = new THREE.MeshStandardMaterial({ color: '#c9a45c', roughness: 0.55 });
  const bambooDarkMat = new THREE.MeshStandardMaterial({ color: '#8a6a33', roughness: 0.6 });
  const caneShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 1.15, 8), bambooMat);
  caneShaft.castShadow = true;
  caneGroup.add(caneShaft);
  for (let i = -2; i <= 2; i++) {
    const node = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.045, 8), bambooDarkMat);
    node.position.y = i * 0.22;
    caneGroup.add(node);
  }
  const caneHook = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.024, 6, 12, Math.PI), bambooMat);
  caneHook.position.y = 0.6;
  caneGroup.add(caneHook);
  caneGroup.position.set(0, -0.62, 0.06);
  caneGroup.rotation.x = 1.15;
  rightArm.add(caneGroup);

  const slipperGroup = new THREE.Group();
  const soleMat = new THREE.MeshStandardMaterial({ color: '#7c4a21', roughness: 0.7 });
  const strapMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.55 });
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.045, 0.42), soleMat);
  sole.castShadow = true;
  const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 12), soleMat);
  toe.position.z = 0.21;
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.028, 6, 12, Math.PI), strapMat);
  strap.position.set(0, 0.02, 0.08);
  strap.rotation.y = Math.PI / 2;
  slipperGroup.add(sole, toe, strap);
  slipperGroup.position.set(0, -0.66, 0.18);
  slipperGroup.rotation.x = 0.5;
  slipperGroup.visible = false;
  rightArm.add(slipperGroup);

  let swingTimer = 0;
  let currentWeapon: WeaponId = 'cane';
  let weaponShown = false; // hidden until explicitly shown (was forced visible every frame!)
  // Police uniform extras: gold badge, belt, shoulder patches (toggled by outfit)
  const policeExtras = new THREE.Group();
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,0.03,12), goldMat);
  badge.rotation.x = Math.PI/2; badge.position.set(-0.17,1.32,0.19);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.64,0.11,0.36), new THREE.MeshStandardMaterial({color:'#0a0f1e',roughness:0.5}));
  belt.position.y = 0.88;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14,0.08,0.03), goldMat);
  buckle.position.set(0,0.88,0.19);
  const patchL = new THREE.Mesh(new THREE.BoxGeometry(0.26,0.1,0.26), goldMat); patchL.position.set(-0.44,1.42,0);
  const patchR = patchL.clone(); patchR.position.x = 0.44;
  policeExtras.add(badge,belt,buckle,patchL,patchR);
  policeExtras.visible = false;
  rig.add(policeExtras);
  const SWING_DURATION = 0.38;

  // Legs: thigh + shin (knee pivot) + sneakers, so strides bend like real legs
  const thighGeo = new THREE.BoxGeometry(0.26, 0.42, 0.28);
  const shinGeo = new THREE.BoxGeometry(0.22, 0.4, 0.24);
  const shoeGeo = new THREE.BoxGeometry(0.28, 0.16, 0.4);

  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.86, 0);
    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    const shin = new THREE.Group();
    shin.position.y = -0.42;
    const shinMesh = new THREE.Mesh(shinGeo, pantsMat);
    shinMesh.position.y = -0.18;
    shinMesh.castShadow = true;
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.38, 0.05);
    shin.add(shinMesh, shoe);
    leg.add(thigh, shin);
    return { leg, shin };
  };
  const { leg: leftLeg, shin: leftShin } = makeLeg(-0.16);
  const { leg: rightLeg, shin: rightShin } = makeLeg(0.16);
  rig.add(leftLeg, rightLeg);

  const applyStyle = (style: CharacterStyle) => {
    // 1. Hair color & style visibility
    hairMat.color.set(style.hairColor);
    const fullCloth = style.hatId === 'ghutra' || style.hatId === 'shemagh';
    hairSpikyGroup.visible = !fullCloth && style.hairStyle === 'spiky';
    hairShortGroup.visible = !fullCloth && style.hairStyle === 'short';
    hairWavyGroup.visible = !fullCloth && style.hairStyle === 'wavy';
    hairBuzzGroup.visible = !fullCloth && style.hairStyle === 'buzz';

    // 2. Hat / headwear visibility
    ghutraGroup.visible = style.hatId === 'ghutra';
    shemaghGroup.visible = style.hatId === 'shemagh';
    capBlackGroup.visible = style.hatId === 'cap_black';
    capGoldGroup.visible = style.hatId === 'cap_gold';
    bucketGroup.visible = style.hatId === 'bucket_hat';

    // 3. Outfits
    const presets: Record<
      CharacterStyle['outfitId'],
      { top: string; sleeveMid: string; pants: string; shoes: string; showCrown: boolean; thobe: boolean }
    > = {
      crown_black: { top: '#0d1016', sleeveMid: '#f1f5f9', pants: '#10141c', shoes: '#f4f6f8', showCrown: true, thobe: false },
      saudi_thobe: { top: '#f8fafc', sleeveMid: '#f8fafc', pants: '#e2e8f0', shoes: '#3b2416', showCrown: false, thobe: true },
      royal_navy: { top: '#172554', sleeveMid: '#dbeafe', pants: '#0f172a', shoes: '#f8fafc', showCrown: false, thobe: false },
      desert_sand: { top: '#c2a679', sleeveMid: '#efe6d5', pants: '#443728', shoes: '#f5f0e6', showCrown: false, thobe: false },
      emerald_ksa: { top: '#006c35', sleeveMid: '#f8fafc', pants: '#0f172a', shoes: '#f8fafc', showCrown: false, thobe: false },
      crimson_drift: { top: '#991b1b', sleeveMid: '#18181b', pants: '#111827', shoes: '#ef4444', showCrown: false, thobe: false },
      police_uniform: { top: '#16294d', sleeveMid: '#16294d', pants: '#101c33', shoes: '#0a0a0a', showCrown: false, thobe: false },
    };
    const p = presets[style.outfitId] ?? presets.crown_black;
    sweaterMat.color.set(p.top);
    sweaterBackMat.map = p.showCrown && crownBackTex ? crownBackTex : null;
    sweaterBackMat.color.set(p.showCrown && crownBackTex ? '#ffffff' : p.top);
    sweaterBackMat.needsUpdate = true;
    whiteLayerMat.color.set(p.thobe ? '#f8fafc' : p.sleeveMid);
    sleeveMidMat.color.set(p.sleeveMid);
    pantsMat.color.set(p.pants);
    shoeMat.color.set(p.shoes);
    thobeSkirt.visible = p.thobe;
    policeExtras.visible = style.outfitId === 'police_uniform';
    collar.visible = !p.thobe;
    void armUpperMeshes;
  };

  let animPhase = 0;
  let seatedScale = 0.44;
  let moveBlend = 0; // 0 idle -> 1 moving, eased so starts/stops never snap

  const updateAnimation = (
    dt: number,
    speed: number,
    isSprinting: boolean,
    isGrounded: boolean,
    isSeated: boolean
  ) => {
    if (isSeated) {
      caneGroup.visible = false;
      slipperGroup.visible = false;
      shadow.visible = false;
      rig.scale.setScalar(seatedScale);
      rig.position.set(0, -0.82, 0.08);
      rig.rotation.set(0.08, 0, 0);
      leftLeg.rotation.x = -1.42;
      rightLeg.rotation.x = -1.42;
      leftShin.rotation.x = 1.25;
      rightShin.rotation.x = 1.25;
      leftArm.rotation.x = -1.05;
      rightArm.rotation.x = -1.05;
      leftForearm.rotation.x = -0.35;
      rightForearm.rotation.x = -0.35;
      headGroup.rotation.set(0, 0, 0);
      return;
    }

    caneGroup.visible = weaponShown && currentWeapon === 'cane';
    slipperGroup.visible = weaponShown && currentWeapon === 'slipper';
    rig.scale.setScalar(1);
    rig.position.x = 0;
    rig.position.z = 0;
    shadow.visible = true;
    const moving = speed > 0.3;
    moveBlend = THREE.MathUtils.clamp(moveBlend + (moving ? dt * 5.5 : -dt * 6.5), 0, 1);
    // Stride rate follows real speed (walk ~1.6 m/s, sprint ~6 m/s)
    const freq = THREE.MathUtils.clamp(3.4 + speed * 1.55, 4.5, isSprinting ? 13.5 : 10.5);

    if (!isGrounded) {
      // Air pose: front leg tucked, back leg trailing, arms up for balance
      const k = Math.min(1, dt * 9);
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, -0.55, k);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0.4, k);
      leftShin.rotation.x = THREE.MathUtils.lerp(leftShin.rotation.x, 0.85, k);
      rightShin.rotation.x = THREE.MathUtils.lerp(rightShin.rotation.x, 0.25, k);
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -0.85, k);
      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -0.85, k);
      leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, -0.5, k);
      rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, -0.5, k);
      rig.position.y = THREE.MathUtils.lerp(rig.position.y, 0.06, k);
      rig.rotation.x = THREE.MathUtils.lerp(rig.rotation.x, 0.1, k);
      rig.rotation.z = THREE.MathUtils.lerp(rig.rotation.z, 0, k);
      rig.rotation.y = THREE.MathUtils.lerp(rig.rotation.y, 0, k);
      return;
    }

    if (moveBlend > 0.001) {
      animPhase += dt * freq;
      const ph = animPhase;
      const swing = (isSprinting ? 0.92 : 0.55) * moveBlend;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      // Vertical bounce twice per stride + slight side sway and shoulder roll
      rig.position.y = Math.abs(c) * (isSprinting ? 0.11 : 0.05) * moveBlend;
      rig.position.x = s * 0.035 * moveBlend;
      rig.rotation.z = s * (isSprinting ? 0.055 : 0.035) * moveBlend;
      // Torso counter-rotates against the hips; lean grows with speed
      rig.rotation.y = s * 0.09 * moveBlend;
      rig.rotation.x = THREE.MathUtils.clamp(speed * 0.028, 0.03, isSprinting ? 0.2 : 0.09) * moveBlend;
      headGroup.rotation.y = -s * 0.05 * moveBlend;
      headGroup.rotation.x = -rig.rotation.x * 0.55; // eyes stay level
      // Hips: opposite swing; knees bend hardest while the leg recovers forward
      leftLeg.rotation.x = s * swing;
      rightLeg.rotation.x = -s * swing;
      const kneeL = Math.pow(Math.max(0, c), 1.6) * (isSprinting ? 1.5 : 0.85);
      const kneeR = Math.pow(Math.max(0, -c), 1.6) * (isSprinting ? 1.5 : 0.85);
      leftShin.rotation.x = (0.08 + kneeL) * moveBlend;
      rightShin.rotation.x = (0.08 + kneeR) * moveBlend;
      // Arms swing opposite the same-side leg, elbows bent (more when sprinting)
      leftArm.rotation.x = -s * swing * 0.85;
      rightArm.rotation.x = s * swing * 0.85;
      leftArm.rotation.z = 0.07 + Math.max(0, -s) * 0.05 * moveBlend;
      rightArm.rotation.z = -0.07 - Math.max(0, s) * 0.05 * moveBlend;
      const elbow = isSprinting ? -1.15 : -0.38;
      leftForearm.rotation.x = elbow * moveBlend - Math.max(0, s) * 0.25 * moveBlend;
      rightForearm.rotation.x = elbow * moveBlend - Math.max(0, -s) * 0.25 * moveBlend;
    } else {
      // Idle breathing, everything eases back to rest
      animPhase += dt * 2.1;
      const k = Math.min(1, dt * 10);
      rig.position.y = Math.sin(animPhase) * 0.015;
      rig.position.x = THREE.MathUtils.lerp(rig.position.x, 0, k);
      rig.rotation.x = THREE.MathUtils.lerp(rig.rotation.x, 0, k);
      rig.rotation.y = THREE.MathUtils.lerp(rig.rotation.y, 0, k);
      rig.rotation.z = THREE.MathUtils.lerp(rig.rotation.z, 0, k);
      headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, 0, k);
      headGroup.rotation.y = Math.sin(animPhase * 0.37) * 0.14; // slow look-around
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, k);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, k);
      leftShin.rotation.x = THREE.MathUtils.lerp(leftShin.rotation.x, 0.04, k);
      rightShin.rotation.x = THREE.MathUtils.lerp(rightShin.rotation.x, 0.04, k);
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, Math.sin(animPhase) * 0.04, k);
      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -Math.sin(animPhase) * 0.04, k);
      leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.06, k);
      rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.06, k);
      leftForearm.rotation.x = THREE.MathUtils.lerp(leftForearm.rotation.x, -0.12, k);
      rightForearm.rotation.x = THREE.MathUtils.lerp(rightForearm.rotation.x, -0.12, k);
    }

    // Weapon swing overrides the right arm
    if (swingTimer > 0) {
      swingTimer = Math.max(0, swingTimer - dt);
      const progress = 1 - swingTimer / SWING_DURATION;
      rightArm.rotation.x = progress < 0.35
        ? THREE.MathUtils.lerp(0, -2.5, progress / 0.35)
        : THREE.MathUtils.lerp(-2.5, 0.7, (progress - 0.35) / 0.65);
      rightArm.rotation.z = -Math.sin(progress * Math.PI) * 0.35;
      rightForearm.rotation.x = -Math.sin(progress * Math.PI) * 0.6;
    }
  };

  return {
    root,
    updateAnimation,
    setSeatedScale: (scale: number) => {
      seatedScale = scale;
    },
    applyStyle,
    setWeapon: (weapon: WeaponId | null) => {
      if (weapon) currentWeapon = weapon;
      weaponShown = weapon !== null;
      caneGroup.visible = weapon === 'cane';
      slipperGroup.visible = weapon === 'slipper';
    },
    swingWeapon: () => {
      swingTimer = SWING_DURATION;
    },
  };
}
