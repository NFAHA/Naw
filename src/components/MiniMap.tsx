import { useEffect, useRef } from 'react';
import { HudSnapshot } from '../game/types';
import { CITIES } from '../game/otherCities';
import { computeNavRoute, OTHER_CITY_MAP_POIS, routeLength } from '../game/navigation';
import { BUSINESSES, HOME, LAKE, LANDMARKS, PARKS, PARKING_LOTS, ROADS, ROUNDABOUTS } from '../game/worldData';

interface MiniMapProps {
  snap: HudSnapshot;
  onClick: () => void;
}

/** Draw a crisp Google Maps teardrop destination pin. */
function drawPin(ctx: CanvasRenderingContext2D, x: number, y: number, fill: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-6, -7, -6.5, -13, 0, -13);
  ctx.bezierCurveTo(6.5, -13, 6, -7, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -8.5, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draw tiny directional arrows along a projected Google Maps route polyline. */
function drawRouteArrows(ctx: CanvasRenderingContext2D, pts: Array<{ x: number; y: number }>, spacing = 22) {
  let carry = spacing * 0.5;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (seg < 1) continue;
    const dx = (b.x - a.x) / seg;
    const dy = (b.y - a.y) / seg;
    let d = carry;
    while (d < seg - 4) {
      const px = a.x + dx * d;
      const py = a.y + dy * d;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.beginPath();
      ctx.moveTo(3.5, 0);
      ctx.lineTo(-2.2, -2.8);
      ctx.lineTo(-1, 0);
      ctx.lineTo(-2.2, 2.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      d += spacing;
    }
    carry = d - seg;
    if (carry < 4) carry = spacing * 0.5;
  }
  ctx.restore();
}

export function MiniMap({ snap, onClick }: MiniMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const city = snap.currentCity;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 156;
    const cx = size / 2;
    const cy = size / 2 + 8;
    const scale = city === 'riyadh' ? 0.31 : 0.36;

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(2, 2, size - 4, size - 4, 14);
    ctx.clip();

    const bgGrad = ctx.createLinearGradient(0, 0, 0, size);
    bgGrad.addColorStop(0, '#0f1c34');
    bgGrad.addColorStop(1, '#192a46');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    const tiltY = 0.66;
    const project = (wx: number, wz: number, h = 0) => ({
      x: cx + (wx - snap.playerX) * scale,
      y: cy + (wz - snap.playerZ) * scale * tiltY - h * 0.45,
    });

    const draw3DBlock = (wx: number, wz: number, w: number, d: number, h: number, topCol: string, sideCol: string) => {
      const x1 = cx + (wx - w / 2 - snap.playerX) * scale;
      const x2 = cx + (wx + w / 2 - snap.playerX) * scale;
      const y1 = cy + (wz - d / 2 - snap.playerZ) * scale * tiltY;
      const y2 = cy + (wz + d / 2 - snap.playerZ) * scale * tiltY;
      if (x2 < -15 || x1 > size + 15 || y2 < -15 || y1 > size + 30) return;
      const eh = h * 0.42;
      ctx.fillStyle = sideCol;
      ctx.fillRect(x1, y2 - eh, x2 - x1, eh);
      ctx.fillStyle = topCol;
      ctx.fillRect(x1, y1 - eh, x2 - x1, y2 - y1);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(x1, y1 - eh, x2 - x1, y2 - y1);
    };

    if (city === 'riyadh') {
      for (const pk of PARKS) {
        const p = project(pk.x - pk.w / 2, pk.z - pk.d / 2);
        ctx.fillStyle = 'rgba(22, 101, 52, 0.55)';
        ctx.fillRect(p.x, p.y, pk.w * scale, pk.d * scale * tiltY);
      }

      const lp = project(LAKE.x, LAKE.z);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.beginPath();
      ctx.ellipse(lp.x, lp.y, LAKE.rx * scale, LAKE.rz * scale * tiltY, 0, 0, Math.PI * 2);
      ctx.fill();

      for (const lot of PARKING_LOTS) {
        const p = project(lot.x - lot.w / 2, lot.z - lot.d / 2);
        ctx.fillStyle = 'rgba(16, 60, 48, 0.85)';
        ctx.fillRect(p.x, p.y, lot.w * scale, lot.d * scale * tiltY);
      }

      for (const r of ROADS) {
        const rw = (r.axis === 'z' ? r.width : r.length) * scale;
        const rh = (r.axis === 'z' ? r.length : r.width) * scale * tiltY;
        const p = project(r.x - (r.axis === 'z' ? r.width : r.length) / 2, r.z - (r.axis === 'z' ? r.length : r.width) / 2);
        ctx.fillStyle = r.isHighway ? '#4e5f7a' : '#33435c';
        ctx.fillRect(p.x, p.y, rw, rh);
      }

      for (const rb of ROUNDABOUTS) {
        const p = project(rb.x, rb.z);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(1, tiltY);
        ctx.beginPath();
        ctx.arc(0, 0, rb.outerRadius * scale, 0, Math.PI * 2);
        ctx.fillStyle = '#4e5f7a';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, rb.innerRadius * scale, 0, Math.PI * 2);
        ctx.fillStyle = '#1f5e3b';
        ctx.fill();
        ctx.restore();
      }

      for (const lm of LANDMARKS) {
        const h = lm.type === 'kingdom_centre' ? 42 : lm.type === 'al_faisaliah' ? 36 : lm.type === 'kafd' ? 32 : 18;
        draw3DBlock(lm.x, lm.z, Math.min(34, lm.width * 0.52), Math.min(28, lm.depth * 0.52), h, lm.color, '#1d2f4d');
      }
      for (const b of BUSINESSES) {
        const col =
          b.category === 'shawarma' ? '#ef4444'
          : b.category === 'pharmacy' ? '#22c55e'
          : b.category === 'bank' ? '#3b82f6'
          : b.category === 'supermarket' ? '#f97316'
          : b.category === 'garage' ? '#f5b041'
          : '#38bdf8';
        draw3DBlock(b.x, b.z, b.width * 0.9, b.depth * 0.9, 10, col, '#152033');
      }

      const hp = project(HOME.x, HOME.z);
      const hx = Math.max(14, Math.min(size - 14, hp.x));
      const hy = Math.max(16, Math.min(size - 12, hp.y));
      ctx.beginPath();
      ctx.arc(hx, hy, 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(5,46,34,0.92)';
      ctx.fill();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🏡', hx, hy + 3.5);
    } else {
      const meta = CITIES[city];
      // Coastline (Red Sea / Dubai Marina / Arabian Gulf)
      const seaP = project(meta.centerX - 240, meta.centerZ - 320);
      ctx.fillStyle = 'rgba(2, 132, 199, 0.72)';
      ctx.fillRect(seaP.x, seaP.y, 175 * scale, 640 * scale * tiltY);

      // Main coastal boulevard & cross roads
      const blvd = project(meta.centerX - 18, meta.centerZ - 260);
      ctx.fillStyle = '#4e5f7a';
      ctx.fillRect(blvd.x, blvd.y, 36 * scale, 440 * scale * tiltY);
      const rwy = project(meta.centerX - 120, meta.centerZ + 206);
      ctx.fillStyle = '#252a34';
      ctx.fillRect(rwy.x, rwy.y, 240 * scale, 32 * scale * tiltY);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1;
      ctx.strokeRect(rwy.x, rwy.y, 240 * scale, 32 * scale * tiltY);

      for (const poi of OTHER_CITY_MAP_POIS[city]) {
        draw3DBlock(
          meta.centerX + poi.lx,
          meta.centerZ + poi.lz,
          poi.w ?? 26,
          poi.d ?? 22,
          (poi.h ?? 20) * 0.4,
          poi.color,
          '#15253e'
        );
      }
    }

    // Google Maps–style road-following route line!
    const target = snap.waypoint ?? (snap.activeMission ? { x: snap.activeMission.targetX, z: snap.activeMission.targetZ } : null);
    let distLabel: string | null = null;
    if (target) {
      const worldRoute = computeNavRoute(
        { x: snap.playerX, z: snap.playerZ },
        { x: target.x, z: target.z },
        { x: Math.sin(snap.playerYaw), z: Math.cos(snap.playerYaw) },
        city
      );
      const totalM = Math.round(routeLength(worldRoute));
      distLabel = totalM >= 1000 ? `${(totalM / 1000).toFixed(1)} كم` : `${totalM} م`;
      const screenPts = worldRoute.map((pt) => project(pt.x, pt.z, 2));

      if (screenPts.length >= 2) {
        const strokeRoute = (color: string, width: number) => {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          screenPts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
          ctx.stroke();
          ctx.restore();
        };
        strokeRoute('rgba(5, 16, 36, 0.9)', 7.2);
        strokeRoute(snap.wantedLevel > 0 ? '#ef4444' : '#1a73e8', 4.6);
        strokeRoute(snap.wantedLevel > 0 ? '#fca5a5' : '#60a5fa', 2.0);
        drawRouteArrows(ctx, screenPts, 24);
      }

      const endPt = screenPts[screenPts.length - 1];
      const dx = endPt.x - cx;
      const dy = endPt.y - cy;
      const dist = Math.hypot(dx, dy);
      const maxR = size * 0.4;
      const px = dist > maxR ? cx + (dx / dist) * maxR : endPt.x;
      const py = dist > maxR ? cy + (dy / dist) * maxR : endPt.y;
      drawPin(ctx, px, py, snap.wantedLevel > 0 ? '#ef4444' : '#ea4335');
    }

    // Player Google Maps glowing arrow
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-snap.playerYaw);
    ctx.fillStyle = '#091020';
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1a73e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 7.6);
    ctx.lineTo(-5.5, -5.8);
    ctx.lineTo(0, -3.1);
    ctx.lineTo(5.5, -5.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (distLabel) {
      ctx.fillStyle = 'rgba(7, 15, 30, 0.92)';
      ctx.beginPath();
      ctx.roundRect(8, size - 25, 58, 18, 6);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(distLabel, 37, size - 16);
    }

    ctx.restore();

    ctx.beginPath();
    ctx.roundRect(2, 2, size - 4, size - 4, 14);
    ctx.strokeStyle = snap.wantedLevel > 0 ? '#ef4444' : 'rgba(226, 232, 240, 0.62)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }, [snap.playerX, snap.playerZ, snap.playerYaw, snap.activeMission, snap.waypoint, snap.wantedLevel, city]);

  return (
    <button
      onClick={onClick}
      aria-label="افتح خريطة المدينة"
      className="group relative flex flex-col items-center focus:outline-none touch-control cursor-pointer"
    >
      <div className="relative rounded-[14px] shadow-[0_12px_30px_rgba(0,0,0,0.7)] bg-[#141c2c] transition-transform group-hover:scale-[1.03]">
        <canvas ref={canvasRef} width={156} height={156} className="hud-minimap block w-[114px] h-[114px] sm:w-[144px] sm:h-[144px] rounded-[14px]" />
        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 h-5 rounded-full bg-[#090f1d] border border-sky-400/70 text-[9px] font-bold text-white flex items-center justify-center shadow whitespace-nowrap">
          {CITIES[city].name} · GPS
        </span>
      </div>
    </button>
  );
}
