import * as THREE from 'three';
import { ROADS } from './worldData';

// Forza-style ground navigation: a glowing chevron ribbon painted on the
// road surface from the player to the destination, following the actual
// road grid (Dijkstra over road intersections), with arrows flowing
// toward the destination.

interface Pt {
  x: number;
  z: number;
}

function snapToRoad(p: Pt): Pt {
  let best: Pt = { x: p.x, z: p.z };
  let bestD = Infinity;
  for (const r of ROADS) {
    const half = r.length / 2;
    let q: Pt;
    if (r.axis === 'z') {
      q = { x: r.x, z: THREE.MathUtils.clamp(p.z, r.z - half, r.z + half) };
    } else {
      q = { x: THREE.MathUtils.clamp(p.x, r.x - half, r.x + half), z: r.z };
    }
    const d = Math.hypot(p.x - q.x, p.z - q.z);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

// Shortest road route between two snapped points on the grid.
function roadRoute(from: Pt, to: Pt, heading?: { x: number; z: number }): Pt[] {
  const nodes: Pt[] = [from, to];
  const ns = ROADS.filter((r) => r.axis === 'z');
  const ew = ROADS.filter((r) => r.axis === 'x');
  for (const a of ns) {
    for (const b of ew) {
      if (Math.abs(b.z - a.z) <= a.length / 2 && Math.abs(a.x - b.x) <= b.length / 2) {
        nodes.push({ x: a.x, z: b.z });
      }
    }
  }
  const n = nodes.length;
  const adj: Array<Array<{ to: number; w: number }>> = Array.from({ length: n }, () => []);
  const link = (i: number, j: number) => {
    const w = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
    // Heading-aware start: heavily penalise a first leg that sends the
    // driver BACKWARD (عكس) — route forward and loop around instead.
    let wIJ = w;
    let wJI = w;
    if (heading && (i === 0 || j === 0)) {
      const other = i === 0 ? nodes[j] : nodes[i];
      const dx = other.x - nodes[0].x;
      const dz = other.z - nodes[0].z;
      const len = Math.hypot(dx, dz) || 1;
      const dot = (dx / len) * heading.x + (dz / len) * heading.z;
      const penalty = dot < -0.25 ? 420 : dot < 0.25 ? 60 : 0;
      if (i === 0) wIJ += penalty; else wJI += penalty;
    }
    adj[i].push({ to: j, w: wIJ });
    adj[j].push({ to: i, w: wJI });
  };
  // Connect consecutive nodes lying on each road.
  for (const r of ROADS) {
    const on: number[] = [];
    for (let i = 0; i < n; i++) {
      const p = nodes[i];
      const onRoad =
        r.axis === 'z'
          ? Math.abs(p.x - r.x) < 0.01 && Math.abs(p.z - r.z) <= r.length / 2 + 0.01
          : Math.abs(p.z - r.z) < 0.01 && Math.abs(p.x - r.x) <= r.length / 2 + 0.01;
      if (onRoad) on.push(i);
    }
    on.sort((i, j) => (r.axis === 'z' ? nodes[i].z - nodes[j].z : nodes[i].x - nodes[j].x));
    for (let k = 0; k + 1 < on.length; k++) link(on[k], on[k + 1]);
  }
  // Dijkstra from node 0 to node 1.
  const dist = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const done = new Array<boolean>(n).fill(false);
  dist[0] = 0;
  for (;;) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      if (!done[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u < 0 || u === 1) break;
    done[u] = true;
    for (const e of adj[u]) {
      if (dist[u] + e.w < dist[e.to]) {
        dist[e.to] = dist[u] + e.w;
        prev[e.to] = u;
      }
    }
  }
  if (!isFinite(dist[1])) return [from, to];
  const path: Pt[] = [];
  for (let cur = 1; cur >= 0; cur = prev[cur]) path.push(nodes[cur]);
  path.reverse();
  return path;
}

// Shift the route into the correct right-hand driving lane so the line
// sits in YOUR lane and flows with traffic, not down the road centre.
function offsetToRightLane(pts: Pt[], offset = 4.4): Pt[] {
  if (pts.length < 2) return pts;
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    // Right of travel direction (x,z) is (dz, -dx) in this world (yaw: sin,cos).
    return { x: p.x + dz * offset, z: p.z - dx * offset };
  });
}

// Round sharp corners so the ribbon sweeps like a racing line.
function roundCorners(pts: Pt[], radius = 14): Pt[] {
  if (pts.length < 3) return pts;
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const d1 = Math.hypot(b.x - a.x, b.z - a.z);
    const d2 = Math.hypot(c.x - b.x, c.z - b.z);
    const trim = Math.min(radius, d1 / 2, d2 / 2);
    if (trim < 1) {
      out.push(b);
      continue;
    }
    const p1 = { x: b.x - ((b.x - a.x) / d1) * trim, z: b.z - ((b.z - a.z) / d1) * trim };
    const p2 = { x: b.x + ((c.x - b.x) / d2) * trim, z: b.z + ((c.z - b.z) / d2) * trim };
    out.push(p1);
    for (let s = 1; s < 6; s++) {
      const t = s / 6;
      const mt = 1 - t;
      out.push({
        x: mt * mt * p1.x + 2 * mt * t * b.x + t * t * p2.x,
        z: mt * mt * p1.z + 2 * mt * t * b.z + t * t * p2.z,
      });
    }
    out.push(p2);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function chevronTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);
  // Glowing chevron pointing up (+v = toward destination).
  g.shadowColor = 'rgba(56,224,255,0.95)';
  g.shadowBlur = 16;
  g.strokeStyle = '#a5f3fc';
  g.lineWidth = 17;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(18, 92);
  g.lineTo(64, 40);
  g.lineTo(110, 92);
  g.stroke();
  g.shadowBlur = 0;
  g.strokeStyle = '#ffffff';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(18, 92);
  g.lineTo(64, 40);
  g.lineTo(110, 92);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export class GroundNavLine {
  readonly group = new THREE.Group();
  private chevronMat: THREE.MeshBasicMaterial;
  private glowMat: THREE.MeshBasicMaterial;
  private chevronMesh: THREE.Mesh | null = null;
  private glowMesh: THREE.Mesh | null = null;
  private target: Pt | null = null;
  private routeStart: Pt | null = null;
  private checkTimer = 0;
  private routePts: Pt[] = [];
  private lastHeading: { x: number; z: number } | null = null;

  constructor() {
    this.chevronMat = new THREE.MeshBasicMaterial({
      map: chevronTexture(),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.glowMat = new THREE.MeshBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.group.visible = false;
    this.group.renderOrder = 5;
  }

  setTarget(target: Pt | null): void {
    const changed =
      (target === null) !== (this.target === null) ||
      (target !== null && this.target !== null &&
        Math.hypot(target.x - this.target.x, target.z - this.target.z) > 1);
    this.target = target;
    if (!target) {
      this.group.visible = false;
      this.routeStart = null;
    } else if (changed) {
      this.routeStart = null; // force rebuild on next update
    }
  }

  update(playerX: number, playerZ: number, dt: number, elapsed: number, headingYaw?: number): void {
    if (!this.target) return;
    // Arrows flow toward the destination.
    if (this.chevronMat.map) this.chevronMat.map.offset.y = -((elapsed * 0.85) % 1);
    if (headingYaw !== undefined) {
      this.lastHeading = { x: Math.sin(headingYaw), z: Math.cos(headingYaw) };
    }
    this.checkTimer -= dt;
    if (this.checkTimer > 0 && this.routeStart) return;
    this.checkTimer = 0.35;
    const moved = this.routeStart
      ? Math.hypot(playerX - this.routeStart.x, playerZ - this.routeStart.z)
      : Infinity;
    // Off-route? Reroute immediately instead of pointing back the wrong way.
    let offRoute = Infinity;
    for (const p of this.routePts) {
      offRoute = Math.min(offRoute, Math.hypot(playerX - p.x, playerZ - p.z));
    }
    if (moved < 11 && offRoute < 16) return;
    this.rebuild(playerX, playerZ);
  }

  private rebuild(playerX: number, playerZ: number): void {
    if (!this.target) return;
    this.routeStart = { x: playerX, z: playerZ };
    const startSnap = snapToRoad({ x: playerX, z: playerZ });
    const endSnap = snapToRoad(this.target);
    let pts = offsetToRightLane(roadRoute(startSnap, endSnap, this.lastHeading ?? undefined));
    // Short connector from the player to the road, and final approach tail.
    if (Math.hypot(playerX - startSnap.x, playerZ - startSnap.z) > 4) {
      pts = [{ x: playerX, z: playerZ }, ...pts];
    }
    if (Math.hypot(this.target.x - endSnap.x, this.target.z - endSnap.z) > 4) {
      pts = [...pts, { x: this.target.x, z: this.target.z }];
    }
    // Drop near-duplicate points, then round corners.
    pts = pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 2);
    pts = roundCorners(pts);
    this.routePts = pts;
    if (pts.length < 2) {
      this.group.visible = false;
      return;
    }
    this.setGeometry(pts, 5.6, true);
    this.setGeometry(pts, 3.4, false);
    this.group.visible = true;
  }

  private setGeometry(pts: Pt[], width: number, glow: boolean): void {
    // Resample every ~4m and build a flat ribbon on the ground.
    const samples: Array<{ p: Pt; dist: number }> = [{ p: pts[0], dist: 0 }];
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const seg = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.floor(seg / 4));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        acc += seg / steps;
        samples.push({ p: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, dist: acc });
      }
    }
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const half = width / 2;
    for (let i = 0; i < samples.length; i++) {
      const cur = samples[i].p;
      const nxt = samples[Math.min(i + 1, samples.length - 1)].p;
      const prv = samples[Math.max(i - 1, 0)].p;
      let dx = nxt.x - prv.x;
      let dz = nxt.z - prv.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const px = -dz * half;
      const pz = dx * half;
      const y = glow ? 0.05 : 0.09;
      pos.push(cur.x + px, y, cur.z + pz, cur.x - px, y, cur.z - pz);
      const v = samples[i].dist / 7; // one chevron every 7m
      uv.push(0, v, 1, v);
      if (i > 0) {
        const a = (i - 1) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, glow ? this.glowMat : this.chevronMat);
    mesh.frustumCulled = false;
    mesh.renderOrder = glow ? 5 : 6;
    const old = glow ? this.glowMesh : this.chevronMesh;
    if (old) {
      this.group.remove(old);
      old.geometry.dispose();
    }
    if (glow) this.glowMesh = mesh;
    else this.chevronMesh = mesh;
    this.group.add(mesh);
  }
}
