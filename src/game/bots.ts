import * as THREE from 'three';
import { WeaponId } from './types';
import { isOnRoadSurface, nearestPedestrianSafePoint } from './worldData';

/**
 * «بوتات» — mostly normal people wandering the city. Every so often one
 * suddenly notices the player, shouts «هيه ورع وش عندك تناظر؟» (speech
 * bubble + spoken Arabic voice via speechSynthesis), then comes over and
 * hits him with a شبشب/خيزرانة. The player can hit back; after enough
 * hits the bot flees or falls. Long cooldown between encounters so it
 * stays sudden and funny, not constant chasing.
 */

export interface BotHitPlayerEvent {
  weapon: WeaponId;
  dirX: number;
  dirZ: number;
}

export interface BotsSystem {
  update: (
    dt: number,
    playerX: number,
    playerZ: number,
    playerDriving: boolean,
    playerSpeed: number,
    resolve: (x: number, z: number, radius: number) => { x: number; z: number },
    onHitPlayer: (ev: BotHitPlayerEvent) => void,
    playerLookYaw?: number
  ) => void;
  /** Returns 'hit' if a bot was struck, 'down' if that strike felled it. */
  hitBot: (
    playerX: number,
    playerZ: number,
    dirX: number,
    dirZ: number,
    range: number
  ) => 'hit' | 'down' | null;
  aliveCount: () => number;
  getPositions: () => Array<{ x: number; z: number }>;
  setVoiceMuted: (muted: boolean) => void;
  isVoiceMuted: () => boolean;
  dispose: () => void;
}

type BotState = 'wander' | 'idle' | 'notice' | 'attack' | 'stun' | 'flee' | 'down';

interface Bot {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArmPivot: THREE.Group;
  badge: THREE.Sprite;
  bubble: THREE.Sprite;
  weapon: WeaponId;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  speed: number;
  phase: number;
  state: BotState;
  stateTimer: number;
  attackCooldown: number;
  swingT: number; // 0..1 swing animation, -1 idle
  knockVx: number;
  knockVz: number;
  fallT: number; // 0 standing .. 1 flat
  targetX: number;
  targetZ: number;
}

const BOT_COLORS = ['#dc2626', '#7c3aed', '#ea580c', '#0f766e', '#be185d', '#1d4ed8'];

const TAUNTS = [
  'هيه ورع! وش عندك تناظر؟',
  'وش تناظر فيني؟ تعال هنا!',
  'يا ورع، عيونك عليّ؟',
  'هيه! وش فيك تطالع؟',
  'تناظرني؟ خذ الشبشب!',
];
const HURT_TAUNT = 'آخ! تعال هنا يا ورع!';
const FLEE_TAUNT = 'خلاص خلاص! آسف!';

function angrySpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.font = '72px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('😡', 48, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** White speech-bubble sprite with Arabic text. */
function bubbleTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 190;
  const ctx = c.getContext('2d')!;
  // Bubble body
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 7;
  const r = 42;
  const x = 10;
  const y = 8;
  const w = 620;
  const h = 132;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + w / 2 + 34, y + h);
  ctx.lineTo(x + w / 2, y + h + 42); // tail
  ctx.lineTo(x + w / 2 - 34, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 320, y + h / 2 + 2, 580);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBots(scene: THREE.Scene, isSoftwareGl: boolean): BotsSystem {
  const bots: Bot[] = [];
  const count = isSoftwareGl ? 4 : 6;

  const torsoGeo = new THREE.BoxGeometry(0.52, 0.68, 0.3);
  const headGeo = new THREE.BoxGeometry(0.34, 0.34, 0.34);
  const capGeo = new THREE.BoxGeometry(0.4, 0.14, 0.4);
  const legGeo = new THREE.BoxGeometry(0.18, 0.74, 0.2);
  legGeo.translate(0, -0.37, 0); // pivot at the hip
  const armGeo = new THREE.BoxGeometry(0.15, 0.56, 0.17);
  armGeo.translate(0, -0.28, 0); // pivot at the shoulder
  const skinMat = new THREE.MeshStandardMaterial({ color: '#d7a982', roughness: 0.7 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.82 });
  const capMat = new THREE.MeshStandardMaterial({ color: '#111317', roughness: 0.5 });
  const caneMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.6 });
  const slipperMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.7 });
  const caneGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6);
  const slipperGeo = new THREE.BoxGeometry(0.16, 0.05, 0.34);
  const angryTex = angrySpriteTexture();
  const bubbleTexCache = new Map<string, THREE.CanvasTexture>();
  const getBubbleTex = (text: string) => {
    let t = bubbleTexCache.get(text);
    if (!t) {
      t = bubbleTexture(text);
      bubbleTexCache.set(text, t);
    }
    return t;
  };

  // ---- Spoken Arabic voice (Web Speech API) ----
  let voiceMuted = false;
  let arabicVoice: SpeechSynthesisVoice | null = null;
  const pickVoice = () => {
    try {
      const voices = window.speechSynthesis?.getVoices() ?? [];
      arabicVoice =
        voices.find((v) => v.lang?.toLowerCase().startsWith('ar-sa')) ??
        voices.find((v) => v.lang?.toLowerCase().startsWith('ar')) ??
        null;
    } catch {
      arabicVoice = null;
    }
  };
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;
  }
  const speak = (text: string) => {
    if (voiceMuted) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ar-SA';
      if (arabicVoice) utter.voice = arabicVoice;
      utter.rate = 1.02;
      utter.pitch = 0.82; // gruff uncle voice
      utter.volume = 1;
      synth.speak(utter);
    } catch {
      // iOS may block until user interaction — bubble still shows.
    }
  };

  const buildBot = (idx: number): Bot => {
    const weapon: WeaponId = idx % 2 === 0 ? 'cane' : 'slipper';
    const mat = new THREE.MeshStandardMaterial({
      color: BOT_COLORS[idx % BOT_COLORS.length],
      roughness: 0.68,
    });
    const root = new THREE.Group();

    // Clothing variety per bot: thobe+shmagh / hoodie+cap / business / casual
    const style = idx % 4;
    const torsoMat = style === 0
      ? new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.74 })
      : style === 2
        ? new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.7 })
        : mat;
    const torso = new THREE.Mesh(
      style === 0 ? new THREE.BoxGeometry(0.54, 1.05, 0.32) : torsoGeo, torsoMat);
    torso.position.y = style === 0 ? 0.98 : 1.14;
    torso.castShadow = !isSoftwareGl;
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.68;
    root.add(torso, head);
    if (style === 0) {
      const shmagh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.38),
        new THREE.MeshStandardMaterial({ color: idx % 8 === 0 ? '#991b1b' : '#f3f4f6', roughness: 0.75 }));
      shmagh.position.set(0, 1.72, -0.05);
      const igal = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 6, 12), capMat);
      igal.rotation.x = Math.PI / 2;
      igal.position.y = 1.92;
      root.add(shmagh, igal);
    } else if (style === 1) {
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 1.9;
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.24), capMat);
      brim.position.set(0, 1.86, 0.3);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.36, 0.18), mat);
      hood.position.set(0, 1.5, -0.2);
      root.add(cap, brim, hood);
    } else if (style === 2) {
      const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.58, 0.04),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 }));
      shirt.position.set(0, 1.16, 0.17);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 0.04),
        new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.7 }));
      tie.position.set(0, 1.14, 0.2);
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.14, 0.37),
        new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.85 }));
      hair.position.y = 1.88;
      root.add(shirt, tie, hair);
    } else {
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.16, 0.37),
        new THREE.MeshStandardMaterial({ color: '#2b1a10', roughness: 0.85 }));
      hair.position.y = 1.88;
      root.add(hair);
    }

    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.set(-0.13, 0.76, 0);
    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.set(0.13, 0.76, 0);
    const leftArm = new THREE.Mesh(armGeo, torsoMat);
    leftArm.position.set(-0.35, 1.4, 0);
    root.add(leftLeg, rightLeg, leftArm);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.35, 1.4, 0);
    const rightArm = new THREE.Mesh(armGeo, torsoMat);
    rightArm.position.y = 0;
    rightArmPivot.add(rightArm);
    const weaponMesh = new THREE.Mesh(
      weapon === 'cane' ? caneGeo : slipperGeo,
      weapon === 'cane' ? caneMat : slipperMat
    );
    if (weapon === 'cane') {
      weaponMesh.position.set(0, -0.72, 0.18);
      weaponMesh.rotation.x = 0.5;
    } else {
      weaponMesh.position.set(0, -0.58, 0.14);
      weaponMesh.rotation.x = -0.4;
    }
    rightArmPivot.add(weaponMesh);
    root.add(rightArmPivot);

    const badge = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: angryTex, transparent: true, depthWrite: false })
    );
    badge.scale.set(0.62, 0.62, 1);
    badge.position.y = 2.35;
    badge.visible = false; // only when he notices you!
    root.add(badge);

    const bubble = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: getBubbleTex(TAUNTS[0]), transparent: true, depthWrite: false })
    );
    bubble.scale.set(3.6, 1.07, 1);
    bubble.position.y = 3.15;
    bubble.visible = false;
    root.add(bubble);

    scene.add(root);
    return {
      root,
      leftLeg,
      rightLeg,
      leftArm,
      rightArmPivot,
      badge,
      bubble,
      weapon,
      x: 0,
      z: 0,
      yaw: Math.random() * Math.PI * 2,
      hp: 3,
      speed: 5.1 + (idx % 3) * 0.55,
      phase: idx * 1.7,
      state: 'wander',
      stateTimer: 0,
      attackCooldown: 0,
      swingT: -1,
      knockVx: 0,
      knockVz: 0,
      fallT: 0,
      targetX: 0,
      targetZ: 0,
    };
  };

  for (let i = 0; i < count; i++) bots.push(buildBot(i));

  const placeNearPlayer = (
    bot: Bot,
    playerX: number,
    playerZ: number,
    resolve: (x: number, z: number, radius: number) => { x: number; z: number },
    minDist: number,
    maxDist: number
  ) => {
    for (let attempt = 0; attempt < 8; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = minDist + Math.random() * (maxDist - minDist);
      const nx = playerX + Math.sin(ang) * dist;
      const nz = playerZ + Math.cos(ang) * dist;
      if (Math.abs(nx) > 510 || Math.abs(nz) > 510) continue;
      // Bots are people: they spawn/recycle on sidewalks, never in lanes.
      const safe = nearestPedestrianSafePoint(nx, nz);
      const res = resolve(safe.x, safe.z, 0.55);
      const fin = isOnRoadSurface(res.x, res.z, 0.4)
        ? nearestPedestrianSafePoint(res.x, res.z)
        : res;
      bot.x = fin.x;
      bot.z = fin.z;
      bot.targetX = fin.x;
      bot.targetZ = fin.z;
      return;
    }
    const fb = nearestPedestrianSafePoint(playerX + minDist, playerZ);
    bot.x = fb.x;
    bot.z = fb.z;
    bot.targetX = bot.x;
    bot.targetZ = bot.z;
  };

  const showBubble = (bot: Bot, text: string) => {
    (bot.bubble.material as THREE.SpriteMaterial).map = getBubbleTex(text);
    (bot.bubble.material as THREE.SpriteMaterial).needsUpdate = true;
    bot.bubble.visible = true;
  };

  // Encounter pacing: RARE. A bot only confronts Le if he stares at him
  // up close for a long time; long cooldown after each encounter.
  let encounterCooldown = 45;
  let stareBot: Bot | null = null;
  let stareTime = 0;
  let stareWarned = false;
  let activeBot: Bot | null = null;
  let initialized = false;

  const endEncounter = (bot: Bot) => {
    if (activeBot === bot) {
      activeBot = null;
      encounterCooldown = 150 + Math.random() * 90;
    }
    bot.badge.visible = false;
    bot.bubble.visible = false;
  };

  const startNotice = (bot: Bot, phrase: string) => {
    bot.state = 'notice';
    bot.stateTimer = 2.4;
    bot.badge.visible = true;
    showBubble(bot, phrase);
    speak(phrase);
    activeBot = bot;
  };

  return {
    update: (dt, playerX, playerZ, playerDriving, playerSpeed, resolve, onHitPlayer, playerLookYaw = 0) => {
      if (!initialized) {
        initialized = true;
        for (const bot of bots) placeNearPlayer(bot, playerX, playerZ, resolve, 26, 60);
      }

      // ---- Stare encounter trigger (rare, never random chasing) ----
      // Only if Le stands close (<=13m) on foot and keeps looking straight
      // at the same bot for ~3 seconds: warning bubble, then he shouts
      // «هيه ورع وش تناظر» with voice + bubble before coming over.
      if (!activeBot) {
        encounterCooldown = Math.max(0, encounterCooldown - dt);
        let stared: Bot | null = null;
        if (!playerDriving && encounterCooldown <= 0) {
          const lookX = Math.sin(playerLookYaw);
          const lookZ = Math.cos(playerLookYaw);
          let bestDot = 0.93; // looking almost straight at him
          for (const bot of bots) {
            if (bot.state !== 'wander' && bot.state !== 'idle') continue;
            const dx = bot.x - playerX;
            const dz = bot.z - playerZ;
            const d = Math.hypot(dx, dz);
            if (d < 2.5 || d > 13) continue;
            const dot = (dx * lookX + dz * lookZ) / d;
            if (dot > bestDot) { bestDot = dot; stared = bot; }
          }
        }
        if (stared) {
          if (stareBot !== stared) { stareBot = stared; stareTime = 0; stareWarned = false; }
          stareTime += dt;
          if (stareTime > 1.6 && !stareWarned) {
            stareWarned = true;
            showBubble(stared, 'وش تناظر؟ 👀');
          }
          if (stareTime >= 3.0) {
            stared.hp = 3;
            stareBot = null;
            stareTime = 0;
            startNotice(stared, TAUNTS[Math.floor(Math.random() * TAUNTS.length)]);
          }
        } else {
          if (stareBot && stareWarned && stareBot !== activeBot) stareBot.bubble.visible = false;
          stareBot = null;
          stareTime = 0;
          stareWarned = false;
        }
      }

      for (const bot of bots) {
        const dx = playerX - bot.x;
        const dz = playerZ - bot.z;
        const dist = Math.hypot(dx, dz);

        // --- Down: fall flat, then get up far away as a normal person ---
        if (bot.state === 'down') {
          bot.fallT = Math.min(1, bot.fallT + dt * 3.2);
          bot.root.rotation.x = -bot.fallT * (Math.PI / 2) * 0.92;
          bot.root.position.set(bot.x, 0.12 * bot.fallT, bot.z);
          bot.stateTimer -= dt;
          if (bot.stateTimer <= 0) {
            bot.hp = 3;
            bot.state = 'wander';
            bot.fallT = 0;
            bot.root.rotation.x = 0;
            placeNearPlayer(bot, playerX, playerZ, resolve, 48, 75);
          }
          continue;
        }

        // Too far away (player drove off): recycle as a wandering person.
        if (dist > 140 && bot !== activeBot) {
          placeNearPlayer(bot, playerX, playerZ, resolve, 48, 80);
          bot.state = 'wander';
          continue;
        }

        bot.attackCooldown = Math.max(0, bot.attackCooldown - dt);

        // Knockback from the player's hits
        if (Math.abs(bot.knockVx) > 0.05 || Math.abs(bot.knockVz) > 0.05) {
          const wasSafe = !isOnRoadSurface(bot.x, bot.z, 0.4);
          const res = resolve(bot.x + bot.knockVx * dt, bot.z + bot.knockVz * dt, 0.55);
          bot.x = res.x;
          bot.z = res.z;
          if ((wasSafe || playerDriving) && isOnRoadSurface(bot.x, bot.z, 0.4)) {
            const safe = nearestPedestrianSafePoint(bot.x, bot.z);
            bot.x = safe.x;
            bot.z = safe.z;
          }
          const decay = Math.exp(-6 * dt);
          bot.knockVx *= decay;
          bot.knockVz *= decay;
        }

        let moving = 0;
        let moveSpeed = 0;
        const faceToward = (tx: number, tz: number, rate = 5.5) => {
          const targetYaw = Math.atan2(tx - bot.x, tz - bot.z);
          let diff = targetYaw - bot.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          bot.yaw += THREE.MathUtils.clamp(diff, -rate * dt, rate * dt);
        };
        // Move toward a target without entering traffic lanes. If the bot
        // is already in the street (attacking the player on foot), he may
        // keep moving to get out / reach the player; once on the sidewalk
        // he stays there. allowRoad is only for attacking on foot.
        const stepToward = (tx: number, tz: number, speed: number, allowRoad = false) => {
          const ddx = tx - bot.x;
          const ddz = tz - bot.z;
          const d = Math.hypot(ddx, ddz);
          if (d < 0.05) return;
          const wasSafe = !isOnRoadSurface(bot.x, bot.z, 0.4);
          const res = resolve(bot.x + (ddx / d) * speed * dt, bot.z + (ddz / d) * speed * dt, 0.55);
          bot.x = res.x;
          bot.z = res.z;
          if (!allowRoad && wasSafe && isOnRoadSurface(bot.x, bot.z, 0.4)) {
            const safe = nearestPedestrianSafePoint(bot.x, bot.z);
            bot.x = safe.x;
            bot.z = safe.z;
          }
          moving = 1;
          moveSpeed = speed;
        };
        const safeTarget = (tx: number, tz: number) => nearestPedestrianSafePoint(tx, tz);

        switch (bot.state) {
          case 'wander': {
            const td = Math.hypot(bot.targetX - bot.x, bot.targetZ - bot.z);
            if (td < 1.2) {
              bot.state = 'idle';
              bot.stateTimer = 2 + Math.random() * 4;
            } else {
              faceToward(bot.targetX, bot.targetZ, 3);
              stepToward(bot.targetX, bot.targetZ, 1.7);
            }
            // Step aside from a fast car / the player bumping into him
            if (dist < 3.2 && (!playerDriving || playerSpeed > 3)) {
              const side = bot.x > playerX ? 1 : -1;
              const wasSafe = !isOnRoadSurface(bot.x, bot.z, 0.4);
              const res = resolve(bot.x + side * 4.5 * dt, bot.z, 0.55);
              bot.x = res.x;
              bot.z = res.z;
              if (wasSafe && isOnRoadSurface(bot.x, bot.z, 0.4)) {
                const safe = nearestPedestrianSafePoint(bot.x, bot.z);
                bot.x = safe.x;
                bot.z = safe.z;
              }
              moving = 1;
              moveSpeed = 4.5;
            }
            break;
          }
          case 'idle': {
            // Solid body: step aside if the player walks into him.
            if (dist < 1.6 && !playerDriving) {
              const ax = bot.x - playerX;
              const az = bot.z - playerZ;
              const ad = Math.hypot(ax, az) || 1;
              const wasSafe = !isOnRoadSurface(bot.x, bot.z, 0.4);
              const res = resolve(bot.x + (ax / ad) * 2.6 * dt, bot.z + (az / ad) * 2.6 * dt, 0.55);
              bot.x = res.x;
              bot.z = res.z;
              if (wasSafe && isOnRoadSurface(bot.x, bot.z, 0.4)) {
                const safe = nearestPedestrianSafePoint(bot.x, bot.z);
                bot.x = safe.x;
                bot.z = safe.z;
              }
              moving = 1;
              moveSpeed = 2.6;
            }
            bot.stateTimer -= dt;
            if (bot.stateTimer <= 0) {
              bot.state = 'wander';
              const ang = Math.random() * Math.PI * 2;
              const r = 8 + Math.random() * 20;
              const wt = safeTarget(
                THREE.MathUtils.clamp(bot.x + Math.sin(ang) * r, -875, 875),
                THREE.MathUtils.clamp(bot.z + Math.cos(ang) * r, -875, 875)
              );
              bot.targetX = wt.x;
              bot.targetZ = wt.z;
            }
            break;
          }
          case 'notice': {
            // Stands, stares at you, shouts — then comes for you.
            faceToward(playerX, playerZ, 7);
            bot.stateTimer -= dt;
            if (bot.stateTimer <= 0) {
              bot.state = 'attack';
              bot.stateTimer = 26; // gives up after this
              bot.bubble.visible = false;
            }
            break;
          }
          case 'attack': {
            bot.stateTimer -= dt;
            faceToward(playerX, playerZ);
            const attackRange = playerDriving ? 3.1 : 2.25;
            const carThreat = playerDriving && playerSpeed > 9 && dist < 13;
            if (bot.stateTimer <= 0 || dist > 42) {
              // He gives up and walks off like nothing happened.
              endEncounter(bot);
              bot.state = 'wander';
              const gt = safeTarget(
                bot.x + (Math.random() - 0.5) * 30,
                bot.z + (Math.random() - 0.5) * 30
              );
              bot.targetX = gt.x;
              bot.targetZ = gt.z;
            } else if (playerDriving && isOnRoadSurface(playerX, playerZ, 0.4)) {
              // Player is in a car in the street: the bot does NOT walk
              // into traffic. He waits at the sidewalk edge nearest the
              // car, shaking his slipper/cane, and only swings if the
              // car comes right up to the curb.
              const wait = safeTarget(playerX, playerZ);
              const wd = Math.hypot(wait.x - bot.x, wait.z - bot.z);
              if (wd > 0.6) {
                stepToward(wait.x, wait.z, bot.speed);
              } else if (
                dist <= attackRange &&
                bot.attackCooldown <= 0 &&
                bot.swingT < 0 &&
                playerSpeed < 4
              ) {
                bot.swingT = 0;
                bot.attackCooldown = 1.15 + Math.random() * 0.45;
                const d = Math.max(0.001, dist);
                onHitPlayer({ weapon: bot.weapon, dirX: dx / d, dirZ: dz / d });
              }
            } else if (carThreat) {
              const dodge = safeTarget(bot.x + (bot.x > playerX ? 7 : -7), bot.z);
              stepToward(dodge.x, dodge.z, 6.5);
            } else if (dist > attackRange) {
              // Player on foot (or parked off-road): come and hit him.
              stepToward(playerX, playerZ, bot.speed, !playerDriving);
            } else if (bot.attackCooldown <= 0 && bot.swingT < 0) {
              bot.swingT = 0;
              bot.attackCooldown = 1.15 + Math.random() * 0.45;
              if (!playerDriving || playerSpeed < 4) {
                const d = Math.max(0.001, dist);
                onHitPlayer({ weapon: bot.weapon, dirX: dx / d, dirZ: dz / d });
              }
            }
            break;
          }
          case 'stun': {
            bot.stateTimer -= dt;
            if (bot.stateTimer <= 0) {
              bot.state = bot.hp <= 1 ? 'flee' : 'attack';
              if (bot.state === 'flee') {
                bot.stateTimer = 7;
                showBubble(bot, FLEE_TAUNT);
                speak(FLEE_TAUNT);
              }
            }
            break;
          }
          case 'flee': {
            bot.stateTimer -= dt;
            faceToward(bot.x - dx, bot.z - dz, 7);
            const ft = safeTarget(bot.x - dx * 2, bot.z - dz * 2);
            stepToward(ft.x, ft.z, bot.speed * 1.25);
            if (bot.stateTimer <= 0 || dist > 45) {
              endEncounter(bot);
              bot.hp = 3;
              bot.state = 'wander';
              const et = safeTarget(bot.x, bot.z);
              bot.targetX = et.x;
              bot.targetZ = et.z;
            }
            break;
          }
          default:
            break;
        }

        // Separation so people don't stack into one body
        for (const other of bots) {
          if (other === bot || other.state === 'down') continue;
          const sx = bot.x - other.x;
          const sz = bot.z - other.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.01 && sd < 1.15) {
            const wasSafe = !isOnRoadSurface(bot.x, bot.z, 0.4);
            bot.x += (sx / sd) * (1.15 - sd) * 0.5;
            bot.z += (sz / sd) * (1.15 - sd) * 0.5;
            if (wasSafe && isOnRoadSurface(bot.x, bot.z, 0.4)) {
              const safe = nearestPedestrianSafePoint(bot.x, bot.z);
              bot.x = safe.x;
              bot.z = safe.z;
            }
          }
        }

        // --- Animation ---
        bot.phase += dt * (moving ? 6 + moveSpeed * 1.4 : 2.2);
        const swing = Math.sin(bot.phase) * (moving ? 0.75 : 0.06);
        bot.leftLeg.rotation.x = swing;
        bot.rightLeg.rotation.x = -swing;
        bot.leftArm.rotation.x = -swing * 0.8;
        if (bot.swingT >= 0) {
          bot.swingT += dt / 0.38;
          const t = Math.min(1, bot.swingT);
          bot.rightArmPivot.rotation.x =
            t < 0.35 ? -2.3 * (t / 0.35) : -2.3 + 3.0 * ((t - 0.35) / 0.65);
          if (bot.swingT >= 1) {
            bot.swingT = -1;
            bot.rightArmPivot.rotation.x = 0;
          }
        } else if (bot.state === 'notice') {
          // Shaking the slipper/cane at you while shouting
          bot.rightArmPivot.rotation.x = -2.4 + Math.sin(bot.phase * 3.2) * 0.45;
        } else {
          bot.rightArmPivot.rotation.x = swing * 0.8 - 0.35;
        }
        // Safety net: a calm bot (wander/idle/notice) is never left
        // standing in the street, whatever pushed him there.
        if (
          (bot.state === 'wander' || bot.state === 'idle' || bot.state === 'notice') &&
          isOnRoadSurface(bot.x, bot.z, 0.4)
        ) {
          const safe = nearestPedestrianSafePoint(bot.x, bot.z);
          bot.x = safe.x;
          bot.z = safe.z;
        }
        const bob = moving ? Math.abs(Math.cos(bot.phase)) * 0.07 : Math.sin(bot.phase) * 0.012;
        bot.root.position.set(bot.x, bob, bot.z);
        bot.root.rotation.y = bot.yaw;
        bot.root.rotation.z = moving ? Math.sin(bot.phase) * 0.045 : 0;
        bot.root.rotation.x = moving ? Math.min(0.14, moveSpeed * 0.03) : 0;
      }
    },

    hitBot: (playerX, playerZ, dirX, dirZ, range) => {
      let best: Bot | null = null;
      let bestScore = Infinity;
      for (const bot of bots) {
        if (bot.state === 'down') continue;
        const dx = bot.x - playerX;
        const dz = bot.z - playerZ;
        const dist = Math.hypot(dx, dz);
        if (dist > range) continue;
        const dot = dist > 0.01 ? (dx * dirX + dz * dirZ) / dist : 1;
        if (dot < 0.1 && dist > 1.6) continue;
        const score = dist - dot * 1.2;
        if (score < bestScore) {
          bestScore = score;
          best = bot;
        }
      }
      if (!best) return null;
      best.hp -= 1;
      best.knockVx = dirX * 7.5;
      best.knockVz = dirZ * 7.5;
      best.swingT = -1;
      best.rightArmPivot.rotation.x = -2.7; // hands up briefly
      if (best.hp <= 0) {
        best.state = 'down';
        best.stateTimer = 9;
        best.fallT = 0;
        endEncounter(best);
        return 'down';
      }
      const wasCalm = best.state === 'wander' || best.state === 'idle';
      best.state = 'stun';
      best.stateTimer = 0.55;
      best.attackCooldown = Math.max(best.attackCooldown, 0.8);
      if (wasCalm && !activeBot) {
        // You hit a normal person — now he's mad at you!
        best.badge.visible = true;
        showBubble(best, HURT_TAUNT);
        speak(HURT_TAUNT);
        activeBot = best;
      } else if (best === activeBot) {
        best.badge.visible = true;
      }
      return 'hit';
    },

    aliveCount: () => bots.filter((b) => b.state !== 'down').length,
    getPositions: () => bots.filter((b) => b.state !== 'down').map((b) => ({ x: b.x, z: b.z })),

    setVoiceMuted: (muted: boolean) => {
      voiceMuted = muted;
      if (muted) {
        try {
          window.speechSynthesis?.cancel();
        } catch {
          /* ignore */
        }
      }
    },
    isVoiceMuted: () => voiceMuted,

    dispose: () => {
      for (const bot of bots) scene.remove(bot.root);
      angryTex.dispose();
      for (const t of bubbleTexCache.values()) t.dispose();
    },
  };
}
