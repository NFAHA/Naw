import * as THREE from 'three';
import { BUSINESSES, LANDMARKS, PARKING_LOTS, ROADS, ROUNDABOUTS } from './worldData';

// حي البحيرة street is drawn by cityBuilder (not in ROADS), but navigation
// must route down it to the house door, so add it as a virtual road here.
const NAV_ROADS = [
  ...ROADS,
  { id: 'lake_st', x: 591, z: 403, width: 14, length: 146, axis: 'x' as const, lanes: 1 },
];

// Forza-style ground navigation: a glowing chevron ribbon painted on the
// road surface from the player to the destination, following the actual
// road grid (Dijkstra over road intersections), in the correct right-hand
// lane, starting ahead of the car and flowing toward the destination.

export interface Pt {
  x: number;
  z: number;
}

/**
 * Where guidance should END for a destination: at the building entrance on
 * the sidewalk/road edge — never inside the building. If the target point
 * lies inside a shop/bank/landmark footprint, it is moved to that place's
 * door front (businesses) or to the nearest road edge (landmarks/other).
 */
export function entrancePoint(target: Pt): Pt {
  // Business whose footprint contains (or nearly contains) the target:
  // end at its door, a couple of metres out on the sidewalk.
  for (const b of BUSINESSES) {
    const rot90 = Math.abs(Math.sin(b.rotation)) > 0.5;
    const hw = (rot90 ? b.depth : b.width) / 2;
    const hd = (rot90 ? b.width : b.depth) / 2;
    if (Math.abs(target.x - b.x) <= hw + 4 && Math.abs(target.z - b.z) <= hd + 4) {
      const dirX = Math.sin(b.rotation);
      const dirZ = Math.cos(b.rotation);
      return {
        x: b.x + dirX * (b.depth / 2 + 3),
        z: b.z + dirZ * (b.depth / 2 + 3),
      };
    }
  }
  // Landmark footprint: end at the nearest point on a road edge beside it.
  for (const lm of LANDMARKS) {
    if (Math.abs(target.x - lm.x) <= lm.width / 2 + 4 && Math.abs(target.z - lm.z) <= lm.depth / 2 + 4) {
      return nearestRoadEdgePoint({ x: lm.x, z: lm.z });
    }
  }
  // Parking lot: end at its centre aisle (drivable), which is fine as-is.
  for (const lot of PARKING_LOTS) {
    if (Math.abs(target.x - lot.x) <= lot.w / 2 && Math.abs(target.z - lot.z) <= lot.d / 2) {
      return { x: lot.x, z: lot.z };
    }
  }
  return target;
}

/** Closest point on any road rectangle edge (curb), for ending a route. */
export function nearestRoadEdgePoint(p: Pt): Pt {
  let best: Pt = p;
  let bestD = Infinity;
  for (const r of NAV_ROADS) {
    const hw = (r.axis === 'z' ? r.width : r.length) / 2;
    const hd = (r.axis === 'z' ? r.length : r.width) / 2;
    const q = {
      x: THREE.MathUtils.clamp(p.x, r.x - hw, r.x + hw),
      z: THREE.MathUtils.clamp(p.z, r.z - hd, r.z + hd),
    };
    const d = Math.hypot(p.x - q.x, p.z - q.z);
    if (d < bestD) { bestD = d; best = q; }
  }
  return best;
}

// Candidate snap points: projection of p onto every road centreline.
function snapCandidates(p: Pt): Pt[] {
  const out: Pt[] = [];
  for (const r of NAV_ROADS) {
    const half = r.length / 2;
    const q: Pt =
      r.axis === 'z'
        ? { x: r.x, z: THREE.MathUtils.clamp(p.z, r.z - half, r.z + half) }
        : { x: THREE.MathUtils.clamp(p.x, r.x - half, r.x + half), z: r.z };
    if (!out.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 1)) out.push(q);
  }
  return out;
}

// Shortest road route between two snapped points on the grid.
function roadRoute(
  from: Pt,
  to: Pt,
  heading?: { x: number; z: number }
): { pts: Pt[]; cost: number } {
  const nodes: Pt[] = [from, to];
  const ns = NAV_ROADS.filter((r) => r.axis === 'z');
  const ew = NAV_ROADS.filter((r) => r.axis === 'x');
  for (const a of ns) {
    for (const b of ew) {
      if (Math.abs(b.z - a.z) <= a.length / 2 && Math.abs(a.x - b.x) <= b.length / 2) {
        const node = { x: a.x, z: b.z };
        // Skip intersections coinciding with start/end (zero-length legs
        // confused the heading penalty and made the line flip).
        if (Math.hypot(node.x - from.x, node.z - from.z) < 1) continue;
        if (Math.hypot(node.x - to.x, node.z - to.z) < 1) continue;
        nodes.push(node);
      }
    }
  }
  const n = nodes.length;
  const adj: Array<Array<{ to: number; w: number }>> = Array.from({ length: n }, () => []);
  const link = (i: number, j: number) => {
    const w = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
    // Heading-aware start: penalise a first leg that sends the driver
    // BACKWARD (عكس) — prefer going forward and looping around.
    let wIJ = w;
    let wJI = w;
    if (heading && (i === 0 || j === 0) && w > 0.5) {
      const other = i === 0 ? nodes[j] : nodes[i];
      const dx = other.x - nodes[0].x;
      const dz = other.z - nodes[0].z;
      const len = Math.hypot(dx, dz) || 1;
      const dot = (dx / len) * heading.x + (dz / len) * heading.z;
      const penalty = dot < -0.25 ? 300 : dot < 0.25 ? 45 : 0;
      if (i === 0) wIJ += penalty;
      else wJI += penalty;
    }
    adj[i].push({ to: j, w: wIJ });
    adj[j].push({ to: i, w: wJI });
  };
  // Connect consecutive nodes lying on each road.
  for (const r of NAV_ROADS) {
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
  if (!isFinite(dist[1])) return { pts: [from, to], cost: Math.hypot(to.x - from.x, to.z - from.z) };
  const path: Pt[] = [];
  for (let cur = 1; cur >= 0; cur = prev[cur]) path.push(nodes[cur]);
  path.reverse();
  return { pts: path, cost: dist[1] };
}

// Replace a route point at a roundabout centre with an arc around the
// island, circulating with the island on the driver's left.
function arcRoundabouts(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const rb = ROUNDABOUTS.find((r) => Math.hypot(p.x - r.x, p.z - r.z) < 1);
    if (!rb || i === 0 || i === pts.length - 1) {
      out.push(p);
      continue;
    }
    const prev = pts[i - 1];
    const next = pts[i + 1];
    const R = rb.innerRadius + 5;
    const a0 = Math.atan2(prev.z - rb.z, prev.x - rb.x);
    let a1 = Math.atan2(next.z - rb.z, next.x - rb.x);
    // Travel with island on the left = decreasing angle in (x, z-south) coords.
    while (a1 >= a0) a1 -= Math.PI * 2;
    const sweep = a0 - a1;
    const steps = Math.max(3, Math.ceil(sweep / (Math.PI / 10)));
    for (let sIdx = 0; sIdx <= steps; sIdx++) {
      const a = a0 - (sweep * sIdx) / steps;
      out.push({ x: rb.x + Math.cos(a) * R, z: rb.z + Math.sin(a) * R });
    }
  }
  return out;
}

// Shift the route into the correct right-hand driving lane so the line
// sits in YOUR lane and flows with traffic, not against it.
// World coords: x east, z south. Right of travel dir (dx,dz) is (-dz, dx):
// northbound (0,-1) -> right is east (+x), matching the traffic lanes.
function offsetToRightLane(pts: Pt[], offset = 5.2): Pt[] {
  if (pts.length < 2) return pts;
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    return { x: p.x - dz * offset, z: p.z + dx * offset };
  });
}

// Round sharp corners so the ribbon sweeps like a racing line.
function roundCorners(pts: Pt[], radius = 12): Pt[] {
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

/**
 * Full guidance polyline from the player to the target: short connector
 * to the road, right-lane road route, short final approach to the target.
 * Chooses start/end road snaps by total cost (not just nearest centreline,
 * which used to overshoot destinations and come back).
 */
export function computeNavRoute(
  player: Pt,
  rawTarget: Pt,
  heading?: { x: number; z: number }
): Pt[] {
  // Guidance ends at the entrance on the sidewalk, never inside a building.
  const target = entrancePoint(rawTarget);
  let best: { pts: Pt[]; cost: number } | null = null;
  for (const startSnap of snapCandidates(player)) {
    const connector = Math.hypot(player.x - startSnap.x, player.z - startSnap.z);
    if (connector > 90) continue;
    for (const endSnap of snapCandidates(target)) {
      const tail = Math.hypot(target.x - endSnap.x, target.z - endSnap.z);
      if (tail > 90) continue;
      const route = roadRoute(startSnap, endSnap, heading);
      let cost = connector + route.cost + tail * 1.15;
      // Penalise a final approach that doubles back on the last leg.
      if (route.pts.length >= 2 && tail > 6) {
        const a = route.pts[route.pts.length - 2];
        const b = route.pts[route.pts.length - 1];
        const l1 = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const dot =
          ((b.x - a.x) / l1) * ((target.x - b.x) / tail) +
          ((b.z - a.z) / l1) * ((target.z - b.z) / tail);
        if (dot < -0.25) cost += 220;
        else if (dot < 0.25) cost += 40;
      }
      if (!best || cost < best.cost) best = { pts: route.pts, cost };
    }
  }
  if (!best) return [player, target];
  let pts = offsetToRightLane(arcRoundabouts(best.pts));
  if (Math.hypot(player.x - pts[0].x, player.z - pts[0].z) > 3) {
    pts = [{ x: player.x, z: player.z }, ...pts];
  }
  const last = pts[pts.length - 1];
  if (Math.hypot(target.x - last.x, target.z - last.z) > 3) {
    pts = [...pts, { x: target.x, z: target.z }];
  }
  pts = pts.filter(
    (p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 2
  );
  return roundCorners(pts);
}

/** Project a point onto a polyline: arc-length position + distance. */
export function projectOnRoute(
  pts: Pt[],
  p: Pt,
  hintS?: number
): { s: number; dist: number; dirX: number; dirZ: number; total: number } {
  let bestS = 0;
  let bestDist = Infinity;
  let bestRealDist = Infinity;
  let bestDir = { x: 0, z: -1 };
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 0.001) continue;
    const t = THREE.MathUtils.clamp(
      ((p.x - a.x) * dx + (p.z - a.z) * dz) / (segLen * segLen),
      0,
      1
    );
    const qx = a.x + dx * t;
    const qz = a.z + dz * t;
    const d = Math.hypot(p.x - qx, p.z - qz);
    // Continuity: a later loop of the route passing near the player must
    // not steal the projection (that made remaining distance jump
    // 453m -> 152m). Penalise arc positions far from the last one.
    const candS = acc + segLen * t;
    const score = hintS === undefined ? d : d + Math.max(0, Math.abs(candS - hintS) - 45) * 0.08;
    if (score < bestDist) {
      bestDist = score;
      bestRealDist = d;
      bestS = candS;
      bestDir = { x: dx / segLen, z: dz / segLen };
    }
    acc += segLen;
  }
  return { s: bestS, dist: bestRealDist, dirX: bestDir.x, dirZ: bestDir.z, total: acc };
}

/** Sub-polyline starting `startS` metres along the route. */
export function trimRoute(pts: Pt[], startS: number): Pt[] {
  const out: Pt[] = [];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (acc + segLen < startS) {
      acc += segLen;
      continue;
    }
    if (out.length === 0) {
      const t = segLen > 0 ? (startS - acc) / segLen : 0;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
    out.push(b);
    acc += segLen;
  }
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
  private checkTimer = 0;
  private routePts: Pt[] = [];
  private lastHeading: { x: number; z: number } | null = null;
  private lastTrimS = -Infinity;
  private reverseTimer = 0;
  private lastProjS: number | undefined = undefined;

  constructor() {
    this.chevronMat = new THREE.MeshBasicMaterial({
      map: chevronTexture(),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.glowMat = new THREE.MeshBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.group.visible = false;
    this.group.renderOrder = 5;
  }

  /** Metres of road route remaining (not straight-line), or null. */
  remainingDistance(playerX: number, playerZ: number): number | null {
    if (!this.target || this.routePts.length < 2) return null;
    const proj = projectOnRoute(this.routePts, { x: playerX, z: playerZ }, this.lastProjS);
    if (proj.dist > 25) return null;
    this.lastProjS = proj.s;
    return Math.max(0, Math.round(proj.total - proj.s));
  }

  setTarget(target: Pt | null): void {
    const changed =
      (target === null) !== (this.target === null) ||
      (target !== null && this.target !== null &&
        Math.hypot(target.x - this.target.x, target.z - this.target.z) > 1);
    this.target = target;
    if (!target) {
      this.group.visible = false;
      this.routePts = [];
    } else if (changed) {
      this.routePts = []; // force reroute on next update
      this.lastTrimS = -Infinity;
      this.lastProjS = undefined;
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
    if (this.checkTimer > 0 && this.routePts.length >= 2) return;
    this.checkTimer = 0.12;

    if (this.routePts.length < 2) {
      this.reroute(playerX, playerZ);
      return;
    }
    const proj = projectOnRoute(this.routePts, { x: playerX, z: playerZ });
    // Reroute only when genuinely off the line, or driving against it
    // for a moment (U-turn) — not every few metres, which made the
    // arrows jump around while driving straight.
    const headingDot = this.lastHeading
      ? proj.dirX * this.lastHeading.x + proj.dirZ * this.lastHeading.z
      : 1;
    if (headingDot < -0.55 && proj.dist < 15) {
      this.reverseTimer += 0.12;
    } else {
      this.reverseTimer = 0;
    }
    if (proj.dist > 15 || this.reverseTimer > 0.6) {
      this.reverseTimer = 0;
      this.reroute(playerX, playerZ);
      return;
    }
    this.applyTrim(playerX, playerZ, proj.s, proj.dist);
  }

  private reroute(playerX: number, playerZ: number): void {
    if (!this.target) return;
    this.routePts = computeNavRoute(
      { x: playerX, z: playerZ },
      this.target,
      this.lastHeading ?? undefined
    );
    this.lastTrimS = -Infinity;
    this.lastProjS = undefined;
    const proj = projectOnRoute(this.routePts, { x: playerX, z: playerZ });
    this.applyTrim(playerX, playerZ, proj.s, proj.dist);
  }

  // Draw the ribbon starting a few metres AHEAD of the car, trimming
  // smoothly as he drives along the route.
  private applyTrim(playerX: number, playerZ: number, s: number, dist: number): void {
    const ahead = dist < 7 ? 3.2 : 0;
    const startS = Math.max(0, s + ahead);
    if (Math.abs(startS - this.lastTrimS) < 1.2 && this.group.visible) return;
    this.lastTrimS = startS;
    const pts = trimRoute(this.routePts, startS);
    if (pts.length < 2) {
      this.group.visible = false;
      return;
    }
    this.setGeometry(pts, 1.7, true);
    this.setGeometry(pts, 1.15, false);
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
