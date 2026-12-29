import * as THREE from 'three';
import { WeaponId } from './types';

/**
 * Hostile bots («بوتات»): on-foot NPCs that chase the player and swing a
 * خيزرانة (cane) or شبشب (slipper) at him. The player can hit them back
 * with his own اضرب button; after 3 hits a bot falls, then respawns nearby
 * after a few seconds. Lightweight shared geometry/materials for iPhone.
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
    onHitPlayer: (ev: BotHitPlayerEvent) => void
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
  dispose: () => void;
}

interface Bot {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArmPivot: THREE.Group;
  weapon: WeaponId;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  speed: number;
  phase: number;
  state: 'chase' | 'stun' | 'down';
  stunTimer: number;
  downTimer: number;
  attackCooldown: number;
  swingT: number; // 0..1 swing animation, -1 idle
  knockVx: number;
  knockVz: number;
  fallT: number; // 0 standing .. 1 flat
}

const BOT_COLORS = ['#dc2626', '#7c3aed', '#ea580c', '#0f766e', '#be185d', '#1d4ed8'];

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

export function createBots(scene: THREE.Scene, isSoftwareGl: boolean): BotsSystem {
  const bots: Bot[] = [];
  const count = isSoftwareGl ? 4 : 6;

  const torsoGeo = new THREE.BoxGeometry(0.52, 0.68, 0.3);
  const headGeo = new THREE.BoxGeometry(0.34, 0.34, 0.34);
  const capGeo = new THREE.BoxGeometry(0.4, 0.14, 0.4);
  const legGeo = new THREE.BoxGeometry(0.18, 0.74, 0.2);
  const armGeo = new THREE.BoxGeometry(0.15, 0.56, 0.17);
  const skinMat = new THREE.MeshStandardMaterial({ color: '#d7a982', roughness: 0.7 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.82 });
  const capMat = new THREE.MeshStandardMaterial({ color: '#111317', roughness: 0.5 });
  const caneMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.6 });
  const slipperMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.7 });
  const caneGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6);
  const slipperGeo = new THREE.BoxGeometry(0.16, 0.05, 0.34);
  const angryTex = angrySpriteTexture();

  const buildBot = (idx: number): Bot => {
    const weapon: WeaponId = idx % 2 === 0 ? 'cane' : 'slipper';
    const mat = new THREE.MeshStandardMaterial({
      color: BOT_COLORS[idx % BOT_COLORS.length],
      roughness: 0.68,
    });
    const root = new THREE.Group();

    const torso = new THREE.Mesh(torsoGeo, mat);
    torso.position.y = 1.14;
    torso.castShadow = !isSoftwareGl;
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.68;
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 1.9;
    root.add(torso, head, cap);

    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.set(-0.13, 0.37, 0);
    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.set(0.13, 0.37, 0);
    const leftArm = new THREE.Mesh(armGeo, mat);
    leftArm.position.set(-0.35, 1.12, 0);
    root.add(leftLeg, rightLeg, leftArm);

    // Right arm pivots at the shoulder so the swing reads clearly.
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.35, 1.4, 0);
    const rightArm = new THREE.Mesh(armGeo, mat);
    rightArm.position.y = -0.28;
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
    root.add(badge);

    scene.add(root);
    return {
      root,
      leftLeg,
      rightLeg,
      leftArm,
      rightArmPivot,
      weapon,
      x: 0,
      z: 0,
      yaw: 0,
      hp: 3,
      speed: 5.1 + (idx % 3) * 0.55,
      phase: idx * 1.7,
      state: 'chase',
      stunTimer: 0,
      downTimer: 0,
      attackCooldown: 0.6 + idx * 0.25,
      swingT: -1,
      knockVx: 0,
      knockVz: 0,
      fallT: 0,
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
      const res = resolve(nx, nz, 0.55);
      bot.x = res.x;
      bot.z = res.z;
      return;
    }
    bot.x = playerX + minDist;
    bot.z = playerZ;
  };

  let initialized = false;

  return {
    update: (dt, playerX, playerZ, playerDriving, playerSpeed, resolve, onHitPlayer) => {
      if (!initialized) {
        initialized = true;
        for (const bot of bots) placeNearPlayer(bot, playerX, playerZ, resolve, 34, 58);
      }

      for (const bot of bots) {
        const dx = playerX - bot.x;
        const dz = playerZ - bot.z;
        const dist = Math.hypot(dx, dz);

        // --- Down: fall flat, then respawn near the player ---
        if (bot.state === 'down') {
          bot.fallT = Math.min(1, bot.fallT + dt * 3.2);
          bot.root.rotation.x = -bot.fallT * (Math.PI / 2) * 0.92;
          bot.root.position.set(bot.x, 0.12 * bot.fallT, bot.z);
          bot.downTimer -= dt;
          if (bot.downTimer <= 0) {
            bot.hp = 3;
            bot.state = 'chase';
            bot.fallT = 0;
            bot.root.rotation.x = 0;
            placeNearPlayer(bot, playerX, playerZ, resolve, 42, 66);
          }
          continue;
        }

        // Too far away (player drove off): recycle near the player.
        if (dist > 130) {
          placeNearPlayer(bot, playerX, playerZ, resolve, 46, 70);
          continue;
        }

        bot.attackCooldown = Math.max(0, bot.attackCooldown - dt);

        // Knockback from the player's hits
        if (Math.abs(bot.knockVx) > 0.05 || Math.abs(bot.knockVz) > 0.05) {
          const res = resolve(bot.x + bot.knockVx * dt, bot.z + bot.knockVz * dt, 0.55);
          bot.x = res.x;
          bot.z = res.z;
          const decay = Math.exp(-6 * dt);
          bot.knockVx *= decay;
          bot.knockVz *= decay;
        }

        let moving = 0;
        if (bot.state === 'stun') {
          bot.stunTimer -= dt;
          if (bot.stunTimer <= 0) bot.state = 'chase';
        } else {
          // Face the player
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - bot.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          bot.yaw += THREE.MathUtils.clamp(diff, -5.5 * dt, 5.5 * dt);

          const attackRange = playerDriving ? 3.1 : 2.25;
          // Fast car: dodge aside instead of getting run over.
          const carThreat = playerDriving && playerSpeed > 9 && dist < 13;
          if (carThreat) {
            const side = bot.x > playerX ? 1 : -1;
            const res = resolve(bot.x + side * 6.5 * dt, bot.z - Math.sign(dz || 1) * 2 * dt, 0.55);
            bot.x = res.x;
            bot.z = res.z;
            moving = 1;
          } else if (dist > attackRange) {
            // Chase (only aggro inside 75m; farther bots jog toward the area)
            const chaseSpeed = dist < 75 ? bot.speed : bot.speed * 0.72;
            const vx = (dx / Math.max(0.001, dist)) * chaseSpeed;
            const vz = (dz / Math.max(0.001, dist)) * chaseSpeed;
            const res = resolve(bot.x + vx * dt, bot.z + vz * dt, 0.55);
            bot.x = res.x;
            bot.z = res.z;
            moving = 1;
          } else if (bot.attackCooldown <= 0 && bot.swingT < 0) {
            // Swing at the player!
            bot.swingT = 0;
            bot.attackCooldown = 1.15 + Math.random() * 0.45;
            if (!playerDriving || playerSpeed < 4) {
              const d = Math.max(0.001, dist);
              onHitPlayer({ weapon: bot.weapon, dirX: dx / d, dirZ: dz / d });
            }
          }
        }

        // Separation so bots don't stack into one body
        for (const other of bots) {
          if (other === bot || other.state === 'down') continue;
          const sx = bot.x - other.x;
          const sz = bot.z - other.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.01 && sd < 1.15) {
            bot.x += (sx / sd) * (1.15 - sd) * 0.5;
            bot.z += (sz / sd) * (1.15 - sd) * 0.5;
          }
        }

        // --- Animation ---
        bot.phase += dt * (moving ? 11.5 : 2.2);
        const swing = Math.sin(bot.phase) * (moving ? 0.8 : 0.06);
        bot.leftLeg.rotation.x = swing;
        bot.rightLeg.rotation.x = -swing;
        bot.leftArm.rotation.x = -swing * 0.8;
        if (bot.swingT >= 0) {
          bot.swingT += dt / 0.38;
          const t = Math.min(1, bot.swingT);
          // Wind up back, then chop down fast
          bot.rightArmPivot.rotation.x =
            t < 0.35 ? -2.3 * (t / 0.35) : -2.3 + 3.0 * ((t - 0.35) / 0.65);
          if (bot.swingT >= 1) {
            bot.swingT = -1;
            bot.rightArmPivot.rotation.x = 0;
          }
        } else {
          bot.rightArmPivot.rotation.x = swing * 0.8 - 0.35;
        }
        const bob = moving ? Math.abs(Math.sin(bot.phase)) * 0.09 : 0;
        bot.root.position.set(bot.x, bob, bot.z);
        bot.root.rotation.y = bot.yaw;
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
        best.downTimer = 9;
        best.fallT = 0;
        return 'down';
      }
      best.state = 'stun';
      best.stunTimer = 0.55;
      best.attackCooldown = Math.max(best.attackCooldown, 0.8);
      return 'hit';
    },

    aliveCount: () => bots.filter((b) => b.state !== 'down').length,

    dispose: () => {
      for (const bot of bots) scene.remove(bot.root);
      angryTex.dispose();
    },
  };
}
