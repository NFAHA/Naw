import * as THREE from 'three';
import { CityId } from './types';
import { CITIES } from './otherCities';
import { BUSINESSES, DRIVEWAYS, HOME, LANDMARKS, PARKING_LOTS, ROADS, ROUNDABOUTS } from './worldData';

// حي البحيرة street is drawn by cityBuilder (not in ROADS), but navigation
// must route down it to the house door, so add it as a virtual road here.
const NAV_ROADS = [
  ...ROADS,
  { id: 'lake_st', x: 591, z: 403, width: 14, length: 146, axis: 'x' as const, lanes: 1 },
];

export interface Pt {
  x: number;
  z: number;
}

export interface CityMapPoi {
  id: string;
  name: string;
  sub: string;
  lx: number;
  lz: number;
  color: string;
  kind: 'landmark' | 'shop' | 'airport';
  w?: number;
  d?: number;
  h?: number;
}

/** Curated map geometry/POIs for Jeddah, Dubai & Kuwait (local coords relative to CITIES[id].centerX/Z). */
export const OTHER_CITY_MAP_POIS: Record<'jeddah' | 'dubai' | 'kuwait', CityMapPoi[]> = {
  jeddah: [
    { id: 'jed_airport', name: 'مطار الملك عبدالعزيز ✈️', sub: 'بوابة المغادرة والرحلات', lx: 0, lz: 158, color: '#38bdf8', kind: 'airport', w: 90, d: 28, h: 18 },
    { id: 'jed_fountain', name: 'نافورة الملك فهد 🌊', sub: 'كورنيش البحر الأحمر', lx: -132, lz: -15, color: '#38bdf8', kind: 'landmark', w: 28, d: 28, h: 48 },
    { id: 'jed_mall', name: 'رد سي مول 🛍️', sub: 'تسوق · مطاعم · سينما', lx: 76, lz: 42, color: '#0284c7', kind: 'landmark', w: 72, d: 44, h: 24 },
    { id: 'jed_balad', name: 'جدة التاريخية — البلد', sub: 'الرواشين وباب مكة', lx: 84, lz: -54, color: '#d97706', kind: 'landmark', w: 72, d: 52, h: 28 },
    { id: 'jed_tower', name: 'برج جدة', sub: 'أيقونة البحر الأحمر', lx: 108, lz: -165, color: '#60a5fa', kind: 'landmark', w: 38, d: 38, h: 96 },
    { id: 'jed_bank', name: 'بنك جدة 🏦', sub: 'صراف · سحب فلوس', lx: -34, lz: 72, color: '#3b82f6', kind: 'shop', w: 20, d: 16, h: 12 },
    { id: 'jed_grocery', name: 'سوبرماركت الكورنيش 🛒', sub: 'بقالة · 24 ساعة', lx: -34, lz: 42, color: '#22c55e', kind: 'shop', w: 20, d: 16, h: 10 },
    { id: 'jed_cafe', name: 'كافيه البحر ☕', sub: 'قهوة مختصة', lx: -34, lz: 14, color: '#f59e0b', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'jed_food', name: 'مطعم الأسماك 🐟', sub: 'مأكولات بحرية', lx: -34, lz: -46, color: '#ef4444', kind: 'shop', w: 20, d: 16, h: 10 },
    { id: 'jed_pharm', name: 'صيدلية الشاطئ 💊', sub: 'أدوية · رعاية', lx: -34, lz: -76, color: '#10b981', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'jed_showroom', name: 'معرض جدة للسيارات 🏎️', sub: 'سوبركار · دفع رباعي', lx: -34, lz: -106, color: '#38bdf8', kind: 'shop', w: 22, d: 16, h: 12 },
    { id: 'jed_boutique', name: 'بوتيك رد سي 👕', sub: 'ملابس وأزياء', lx: 34, lz: 72, color: '#ec4899', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'jed_barber', name: 'حلاق الأندلس 💈', sub: 'قصات وعناية', lx: 34, lz: -104, color: '#f59e0b', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'jed_gas', name: 'محطة وقود جدة ⛽', sub: 'وقود · صيانة', lx: 68, lz: 125, color: '#0ea5e9', kind: 'shop', w: 26, d: 16, h: 8 },
  ],
  dubai: [
    { id: 'dxb_airport', name: 'مطار دبي الدولي ✈️', sub: 'بوابة المغادرة والرحلات', lx: 0, lz: 158, color: '#a78bfa', kind: 'airport', w: 90, d: 28, h: 18 },
    { id: 'dxb_mall', name: 'دبي مول 🛍️', sub: 'أكبر وجهات التسوق', lx: 82, lz: 44, color: '#a78bfa', kind: 'landmark', w: 84, d: 48, h: 26 },
    { id: 'dxb_fountain', name: 'نافورة دبي الراقصة', sub: 'بين دبي مول وبرج المستقبل', lx: 70, lz: -4, color: '#38bdf8', kind: 'landmark', w: 54, d: 30, h: 20 },
    { id: 'dxb_tower', name: 'برج المستقبل', sub: 'داون تاون دبي', lx: 86, lz: -72, color: '#c4b5fd', kind: 'landmark', w: 46, d: 46, h: 120 },
    { id: 'dxb_marina', name: 'دبي مارينا 🌊', sub: 'الجسر واليخوت', lx: -118, lz: -15, color: '#0ea5e9', kind: 'landmark', w: 68, d: 24, h: 18 },
    { id: 'dxb_bank', name: 'بنك دبي VIP 🏦', sub: 'صراف · سحب فلوس', lx: -34, lz: 72, color: '#3b82f6', kind: 'shop', w: 20, d: 16, h: 12 },
    { id: 'dxb_grocery', name: 'سوبرماركت المارينا 🛒', sub: 'بقالة · 24 ساعة', lx: -34, lz: 42, color: '#22c55e', kind: 'shop', w: 20, d: 16, h: 10 },
    { id: 'dxb_cafe', name: 'كافيه داون تاون ☕', sub: 'إطلالة على النافورة', lx: -34, lz: 14, color: '#a78bfa', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'dxb_dealer', name: 'معرض سوبركار دبي 🏎️', sub: 'بوجاتي · لامبورغيني', lx: -34, lz: -46, color: '#38bdf8', kind: 'shop', w: 22, d: 16, h: 12 },
    { id: 'dxb_food', name: 'مطعم البرج 🍽️', sub: 'مطبخ عالمي', lx: -34, lz: -76, color: '#ef4444', kind: 'shop', w: 20, d: 16, h: 10 },
    { id: 'dxb_pharm', name: 'صيدلية دبي 💊', sub: 'أدوية · رعاية', lx: -34, lz: -106, color: '#10b981', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'dxb_boutique', name: 'بوتيك دبي مول 👕', sub: 'أزياء فاخرة', lx: 34, lz: 72, color: '#c4b5fd', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'dxb_barber', name: 'حلاق جميرا 💈', sub: 'قصات وعناية', lx: 34, lz: -104, color: '#facc15', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'dxb_gas', name: 'محطة وقود دبي ⛽', sub: 'وقود · صيانة', lx: 68, lz: 125, color: '#a78bfa', kind: 'shop', w: 26, d: 16, h: 8 },
  ],
  kuwait: [
    { id: 'kwi_airport', name: 'مطار الكويت الدولي ✈️', sub: 'بوابة المغادرة والرحلات', lx: 0, lz: 158, color: '#34d399', kind: 'airport', w: 90, d: 28, h: 18 },
    { id: 'kwi_towers', name: 'أبراج الكويت 🇰🇼', sub: 'معلم دولة الكويت الأيقوني', lx: -102, lz: -12, color: '#0ea5e9', kind: 'landmark', w: 46, d: 48, h: 98 },
    { id: 'kwi_avenues', name: 'الأفنيوز مول 🛍️', sub: 'أكبر مول في الكويت', lx: 82, lz: 42, color: '#10b981', kind: 'landmark', w: 88, d: 42, h: 24 },
    { id: 'kwi_souq', name: 'سوق المباركية 🏮', sub: 'السوق الشعبي التراثي', lx: 82, lz: -52, color: '#d97706', kind: 'landmark', w: 74, d: 34, h: 18 },
    { id: 'kwi_hamra', name: 'برج الحمراء', sub: 'أطول أبراج الكويت', lx: 104, lz: -158, color: '#34d399', kind: 'landmark', w: 34, d: 30, h: 106 },
    { id: 'kwi_bank', name: 'بنك الكويت 🏦', sub: 'صراف · سحب فلوس', lx: -34, lz: 72, color: '#3b82f6', kind: 'shop', w: 20, d: 16, h: 12 },
    { id: 'kwi_grocery', name: 'جمعية الخليج 🛒', sub: 'بقالة · تعاونية', lx: -34, lz: 42, color: '#22c55e', kind: 'shop', w: 20, d: 16, h: 10 },
    { id: 'kwi_cafe', name: 'كافيه السيف ☕', sub: 'إطلالة الأبراج', lx: -34, lz: 14, color: '#f59e0b', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'kwi_food', name: 'مطعم خليجي 🍽️', sub: 'مأكولات كويتية', lx: -34, lz: -46, color: '#ef4444', kind: 'shop', w: 20, d: 16, h: 10 },
    { id: 'kwi_pharm', name: 'صيدلية المباركية 💊', sub: 'أدوية · رعاية', lx: -34, lz: -76, color: '#10b981', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'kwi_showroom', name: 'معرض الكويت للسيارات 🏎️', sub: 'سوبركار · دفع رباعي', lx: -34, lz: -106, color: '#34d399', kind: 'shop', w: 22, d: 16, h: 12 },
    { id: 'kwi_boutique', name: 'بوتيك الأفنيوز 👕', sub: 'ملابس وأزياء', lx: 34, lz: 72, color: '#34d399', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'kwi_barber', name: 'حلاق السالمية 💈', sub: 'قصات وعناية', lx: 34, lz: -104, color: '#facc15', kind: 'shop', w: 18, d: 16, h: 10 },
    { id: 'kwi_gas', name: 'محطة وقود الكويت ⛽', sub: 'وقود · صيانة', lx: 68, lz: 125, color: '#10b981', kind: 'shop', w: 26, d: 16, h: 8 },
  ],
};

/**
 * Where guidance should END for a destination: at the building entrance on
 * the sidewalk/road edge — never inside the building.
 */
export function entrancePoint(target: Pt, city: CityId = 'riyadh'): Pt {
  if (city !== 'riyadh') return target;
  for (const d of DRIVEWAYS) {
    const b = BUSINESSES.find((x) => x.id === d.businessId);
    if (b && Math.abs(target.x - b.x) <= b.width / 2 + 6 && Math.abs(target.z - b.z) <= b.depth / 2 + 6) {
      return { x: d.bayX, z: d.bayZ };
    }
  }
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
  for (const lm of LANDMARKS) {
    if (Math.abs(target.x - lm.x) <= lm.width / 2 + 4 && Math.abs(target.z - lm.z) <= lm.depth / 2 + 4) {
      return nearestRoadEdgePoint({ x: lm.x, z: lm.z });
    }
  }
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

/** Total Euclidean arc length along a polyline. */
export function routeLength(pts: Pt[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  return total;
}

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

function offsetToRightLane(pts: Pt[], offset = 3.4): Pt[] {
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

function roundCorners(pts: Pt[], radius = 6): Pt[] {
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
 * Road-following route polyline for BOTH Riyadh (full Dijkstra road grid)
 * and Jeddah / Dubai / Kuwait (along the central coastal boulevard + cross turns).
 */
export function computeNavRoute(
  player: Pt,
  rawTarget: Pt,
  heading?: { x: number; z: number },
  city: CityId = 'riyadh'
): Pt[] {
  if (city !== 'riyadh') {
    const meta = CITIES[city];
    const blvdX = meta.centerX;
    // Stay on the boulevard asphalt: start/end in the correct lane, then one
    // short perpendicular entrance segment at the destination frontage.
    // Never a diagonal across sidewalk/plaza.
    const dir = rawTarget.z >= player.z ? 1 : -1;
    const laneX = blvdX + (dir > 0 ? -4.5 : 4.5);
    const rawPts: Pt[] = [
      { x: laneX, z: player.z },
      { x: laneX, z: rawTarget.z },
      { x: rawTarget.x, z: rawTarget.z },
    ];
    const cleaned = rawPts.filter(
      (p, i) => i === 0 || Math.hypot(p.x - rawPts[i - 1].x, p.z - rawPts[i - 1].z) > 2
    );
    return roundCorners(cleaned, 6);
  }

  const target = entrancePoint(rawTarget, 'riyadh');
  // Drive-in places: route on roads to the driveway mouth, then straight
  // down the driveway apron to the bay — never over the sidewalk elsewhere.
  const driveway = DRIVEWAYS.find((d) => Math.hypot(target.x - d.bayX, target.z - d.bayZ) < 1);
  let best: { pts: Pt[]; cost: number; startSnap: Pt; endSnap: Pt; tail: number } | null = null;
  const endCandidates = driveway ? [{ x: driveway.roadX, z: driveway.roadZ }] : snapCandidates(target);
  for (const startSnap of snapCandidates(player)) {
    const connector = Math.hypot(player.x - startSnap.x, player.z - startSnap.z);
    if (connector > 90) continue;
    for (const endSnap of endCandidates) {
      const tail = Math.hypot(target.x - endSnap.x, target.z - endSnap.z);
      if (tail > 90) continue;
      const route = roadRoute(startSnap, endSnap, heading);
      let cost = connector + route.cost + tail * 1.15;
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
      if (!best || cost < best.cost) best = { pts: route.pts, cost, startSnap, endSnap, tail };
    }
  }
  if (!best) return [player, target];
  let pts = offsetToRightLane(arcRoundabouts(best.pts));
  // Start on the road: only prepend the player when already on asphalt near
  // the route — otherwise the line begins at the road snap point instead of
  // cutting diagonally across sidewalk/plaza/grass.
  const playerToSnap = Math.hypot(player.x - best.startSnap.x, player.z - best.startSnap.z);
  if (playerToSnap <= 14 && Math.hypot(player.x - pts[0].x, player.z - pts[0].z) > 3) {
    pts = [{ x: player.x, z: player.z }, ...pts];
  }
  // End at the entrance: driveway bay via its apron, or a short final
  // segment (<=20m) from the road edge to the door. Longer tails end at the
  // road snap so the line never crosses a plaza diagonally.
  const last = pts[pts.length - 1];
  if (driveway) {
    pts = [...pts, { x: driveway.mouthX, z: driveway.mouthZ }, { x: target.x, z: target.z }];
  } else if (Math.hypot(rawTarget.x - HOME.x, rawTarget.z - HOME.z) < 30) {
    pts = [...pts, { x: 628, z: 403 }, { x: 628, z: 436 }, { x: HOME.doorX + 3, z: HOME.doorZ }];
  } else if (best.tail <= 20 && Math.hypot(target.x - last.x, target.z - last.z) > 3) {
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

/** Sample point & tangent at arc-length `targetS` along a polyline. */
function sampleAtS(pts: Pt[], targetS: number): { x: number; z: number; dirX: number; dirZ: number } | null {
  if (pts.length < 2) return null;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (seg < 0.001) continue;
    if (acc + seg >= targetS || i === pts.length - 1) {
      const t = THREE.MathUtils.clamp((targetS - acc) / seg, 0, 1);
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        dirX: (b.x - a.x) / seg,
        dirZ: (b.z - a.z) / seg,
      };
    }
    acc += seg;
  }
  return null;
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

/** Crisp Forza Horizon 5 double-chevron texture with dark edge contrast (clear in daylight AND night!). */
function forzaChevronTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);

  const drawChev = (cy: number, stroke: string, lw: number) => {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(32, cy + 56);
    g.lineTo(128, cy - 36);
    g.lineTo(224, cy + 56);
    g.stroke();
  };

  // Subtle translucent edge bars like Forza Horizon's racing line
  g.fillStyle = 'rgba(14, 165, 233, 0.25)';
  g.fillRect(0, 0, 18, 256);
  g.fillRect(238, 0, 18, 256);

  // Dark outline for crisp contrast against bright sunlight roads
  drawChev(128, 'rgba(6, 20, 48, 0.85)', 48);
  // Electric blue glow core
  drawChev(128, '#38bdf8', 32);
  // Razor-sharp pure white inner arrow
  drawChev(128, '#ffffff', 14);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Build a sleek 3D floating arrow hovering right ahead of the car along the road route. */
function buildFloatingRoadArrow(): { group: THREE.Group; mat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.55);
  shape.lineTo(-1.15, -0.55);
  shape.lineTo(-0.38, -0.12);
  shape.lineTo(-0.38, -1.25);
  shape.lineTo(0.38, -1.25);
  shape.lineTo(0.38, -0.12);
  shape.lineTo(1.15, -0.55);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05 });
  geo.rotateX(Math.PI / 2); // Lie flat, tip along +Z; rotation.y=atan2(dirX,dirZ) aligns +Z with travel direction
  const mat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.94 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;

  const outlineMat = new THREE.MeshBasicMaterial({ color: '#0f172a', side: THREE.BackSide });
  const outline = new THREE.Mesh(geo, outlineMat);
  outline.scale.set(1.12, 1.12, 1.12);

  group.add(outline, mesh);
  group.renderOrder = 10;
  return { group, mat };
}

export class GroundNavLine {
  readonly group = new THREE.Group();
  private casingMat: THREE.MeshBasicMaterial;
  private fillMat: THREE.MeshBasicMaterial;
  private chevronMat: THREE.MeshBasicMaterial;
  private casingMesh: THREE.Mesh | null = null;
  private fillMesh: THREE.Mesh | null = null;
  private chevronMesh: THREE.Mesh | null = null;
  private floatingArrow: THREE.Group;
  private floatingArrowMat: THREE.MeshBasicMaterial;
  private target: Pt | null = null;
  private currentCity: CityId = 'riyadh';
  private checkTimer = 0;
  private routePts: Pt[] = [];
  private lastHeading: { x: number; z: number } | null = null;
  private lastTrimS = -Infinity;
  private reverseTimer = 0;
  private lastProjS: number | undefined = undefined;
  private currentWanted = false;

  constructor() {
    this.casingMat = new THREE.MeshBasicMaterial({
      color: '#07142b',
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      side: THREE.DoubleSide,
    });
    this.fillMat = new THREE.MeshBasicMaterial({
      color: '#1a73e8', // Google Maps classic electric blue
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      side: THREE.DoubleSide,
    });
    this.chevronMat = new THREE.MeshBasicMaterial({
      map: forzaChevronTexture(),
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      side: THREE.DoubleSide,
    });

    const arrow = buildFloatingRoadArrow();
    this.floatingArrow = arrow.group;
    this.floatingArrowMat = arrow.mat;
    this.floatingArrow.visible = false;
    this.group.add(this.floatingArrow);

    this.group.visible = false;
    this.group.renderOrder = 5;
  }

  /** Metres of road route remaining, or null. */
  remainingDistance(playerX: number, playerZ: number): number | null {
    if (!this.target || this.routePts.length < 2) return null;
    const proj = projectOnRoute(this.routePts, { x: playerX, z: playerZ }, this.lastProjS);
    this.lastProjS = proj.s;
    return Math.max(0, Math.round(proj.total - proj.s));
  }

  setTarget(target: Pt | null, city: CityId = 'riyadh'): void {
    const cityChanged = city !== this.currentCity;
    this.currentCity = city;
    const changed =
      cityChanged ||
      (target === null) !== (this.target === null) ||
      (target !== null && this.target !== null &&
        Math.hypot(target.x - this.target.x, target.z - this.target.z) > 1);
    this.target = target;
    if (!target) {
      this.group.visible = false;
      this.floatingArrow.visible = false;
      this.routePts = [];
    } else if (changed) {
      this.routePts = [];
      this.lastTrimS = -Infinity;
      this.lastProjS = undefined;
    }
  }

  update(
    playerX: number,
    playerZ: number,
    dt: number,
    elapsed: number,
    headingYaw?: number,
    wanted = false
  ): void {
    if (!this.target) return;

    // Color switches to vivid red when chased by police!
    if (wanted !== this.currentWanted) {
      this.currentWanted = wanted;
      this.fillMat.color.set(wanted ? '#ef4444' : '#1a73e8');
      this.floatingArrowMat.color.set(wanted ? '#f87171' : '#38bdf8');
    }

    // Crisp fast arrow flow forward along the road toward the destination
    if (this.chevronMat.map) this.chevronMat.map.offset.y = -((elapsed * 1.35) % 1);
    if (headingYaw !== undefined) {
      this.lastHeading = { x: Math.sin(headingYaw), z: Math.cos(headingYaw) };
    }

    // Smoothly animate the floating Forza Horizon 5 directional arrow ahead on the route!
    if (this.routePts.length >= 2) {
      const pNow = projectOnRoute(this.routePts, { x: playerX, z: playerZ }, this.lastProjS);
      const aheadPt = sampleAtS(this.routePts, Math.min(pNow.total, pNow.s + 9.5));
      if (aheadPt && pNow.total - pNow.s > 8) {
        this.floatingArrow.visible = true;
        this.floatingArrow.position.set(aheadPt.x, 1.85 + Math.sin(elapsed * 4.5) * 0.22, aheadPt.z);
        this.floatingArrow.rotation.y = Math.atan2(aheadPt.dirX, aheadPt.dirZ);
      } else {
        this.floatingArrow.visible = false;
      }
    } else {
      this.floatingArrow.visible = false;
    }

    this.checkTimer -= dt;
    if (this.checkTimer > 0 && this.routePts.length >= 2) return;
    this.checkTimer = 0.12;

    if (this.routePts.length < 2) {
      this.reroute(playerX, playerZ);
      return;
    }
    const proj = projectOnRoute(this.routePts, { x: playerX, z: playerZ });
    const headingDot = this.lastHeading
      ? proj.dirX * this.lastHeading.x + proj.dirZ * this.lastHeading.z
      : 1;
    if (headingDot < -0.55 && proj.dist < 15) {
      this.reverseTimer += 0.12;
    } else {
      this.reverseTimer = 0;
    }
    if (proj.dist > 18 || this.reverseTimer > 0.6) {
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
      this.lastHeading ?? undefined,
      this.currentCity
    );
    this.lastTrimS = -Infinity;
    this.lastProjS = undefined;
    const proj = projectOnRoute(this.routePts, { x: playerX, z: playerZ });
    this.applyTrim(playerX, playerZ, proj.s, proj.dist);
  }

  private applyTrim(playerX: number, playerZ: number, s: number, dist: number): void {
    const ahead = dist < 7 ? 2.5 : 0;
    const startS = Math.max(0, s + ahead);
    if (Math.abs(startS - this.lastTrimS) < 1.2 && this.group.visible) return;
    this.lastTrimS = startS;
    const pts = trimRoute(this.routePts, startS);
    if (pts.length < 2) {
      this.group.visible = false;
      this.floatingArrow.visible = false;
      return;
    }
    this.setLayerGeometry(pts, 3.4, 'casing');
    this.setLayerGeometry(pts, 2.6, 'fill');
    this.setLayerGeometry(pts, 2.3, 'chevron');
    this.group.visible = true;
  }

  private setLayerGeometry(pts: Pt[], width: number, layer: 'casing' | 'fill' | 'chevron'): void {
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
    const y = layer === 'casing' ? 0.14 : layer === 'fill' ? 0.18 : 0.23;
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
      pos.push(cur.x + px, y, cur.z + pz, cur.x - px, y, cur.z - pz);
      const v = samples[i].dist / 6.5; // crisp chevron spacing every 6.5m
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

    const mat = layer === 'casing' ? this.casingMat : layer === 'fill' ? this.fillMat : this.chevronMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = layer === 'casing' ? 4 : layer === 'fill' ? 5 : 6;

    const old = layer === 'casing' ? this.casingMesh : layer === 'fill' ? this.fillMesh : this.chevronMesh;
    if (old) {
      this.group.remove(old);
      old.geometry.dispose();
    }
    if (layer === 'casing') this.casingMesh = mesh;
    else if (layer === 'fill') this.fillMesh = mesh;
    else this.chevronMesh = mesh;
    this.group.add(mesh);
  }
}
