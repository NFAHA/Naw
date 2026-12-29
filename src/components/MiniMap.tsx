import { useEffect, useRef } from 'react';
import { HudSnapshot } from '../game/types';
import { BUSINESSES, HOME, LAKE, LANDMARKS, PARKS, PARKING_LOTS, ROADS, ROUNDABOUTS } from '../game/worldData';

interface MiniMapProps {
  snap: HudSnapshot;
  onClick: () => void;
}

export function MiniMap({ snap, onClick }: MiniMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 156;
    const cx = size / 2;
    const cy = size / 2 + 8;
    const scale = 0.31;

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(2, 2, size - 4, size - 4, 14);
    ctx.clip();

    // Rich deep twilight gradient ground with subtle depth
    const bgGrad = ctx.createLinearGradient(0, 0, 0, size);
    bgGrad.addColorStop(0, '#0f1c34');
    bgGrad.addColorStop(1, '#192a46');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // 3D tilted radar projection (foreshortens Z for a crisp pseudo-3D navigation deck!)
    const tiltY = 0.66;
    const project = (wx: number, wz: number, h = 0) => ({
      x: cx + (wx - snap.playerX) * scale,
      y: cy + (wz - snap.playerZ) * scale * tiltY - h * 0.45,
    });

    // Subtle parks
    for (const pk of PARKS) {
      const p = project(pk.x - pk.w / 2, pk.z - pk.d / 2);
      ctx.fillStyle = 'rgba(22, 101, 52, 0.55)';
      ctx.fillRect(p.x, p.y, pk.w * scale, pk.d * scale * tiltY);
    }

    // Crowd heat glow zones (Boulevard City & hero promenade!)
    const hotspots = [
      { x: -250, z: 82, r: 34 },
      { x: 24, z: 18, r: 22 },
      { x: 24, z: -68, r: 16 },
    ];
    for (const hs of hotspots) {
      const p = project(hs.x, hs.z);
      const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, hs.r * scale);
      grad.addColorStop(0, 'rgba(251, 146, 60, 0.32)');
      grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, hs.r * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // حي البحيرة: lake + your house marker
    {
      const lp = project(LAKE.x, LAKE.z);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.beginPath();
      ctx.ellipse(lp.x, lp.y, LAKE.rx * scale, LAKE.rz * scale * tiltY, 0, 0, Math.PI * 2);
      ctx.fill();
      const hp = project(HOME.x, HOME.z);
      // Always visible: clamp to the minimap edge when the house is far,
      // so 🏡 points the way to حي البحيرة from anywhere in the city
      const hx = Math.max(14, Math.min(size - 14, hp.x));
      const hy = Math.max(16, Math.min(size - 12, hp.y));
      ctx.beginPath();
      ctx.arc(hx, hy, 10, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(5,46,34,0.92)';
      ctx.fill();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🏡', hx, hy + 4);
    }

    // Parking lots (مواقف) with gold P marker
    for (const lot of PARKING_LOTS) {
      const p = project(lot.x - lot.w / 2, lot.z - lot.d / 2);
      ctx.fillStyle = 'rgba(16, 60, 48, 0.85)';
      ctx.fillRect(p.x, p.y, lot.w * scale, lot.d * scale * tiltY);
      ctx.strokeStyle = 'rgba(212, 166, 74, 0.8)';
      ctx.strokeRect(p.x, p.y, lot.w * scale, lot.d * scale * tiltY);
      const c = project(lot.x, lot.z);
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('P', c.x, c.y + 3);
    }

    // Roads
    for (const r of ROADS) {
      const rw = (r.axis === 'z' ? r.width : r.length) * scale;
      const rh = (r.axis === 'z' ? r.length : r.width) * scale * tiltY;
      const p = project(r.x - (r.axis === 'z' ? r.width : r.length) / 2, r.z - (r.axis === 'z' ? r.length : r.width) / 2);
      ctx.fillStyle = r.isHighway ? '#4e5f7a' : '#33435c';
      ctx.fillRect(p.x, p.y, rw, rh);
      if (r.isHighway) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.6)';
        if (r.axis === 'z') ctx.fillRect(p.x + rw / 2 - 0.8, p.y, 1.6, rh);
        else ctx.fillRect(p.x, p.y + rh / 2 - 0.8, rw, 1.6);
      }
    }

    // Roundabouts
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

    // Draw 3D-extruded building block helper
    const draw3DBlock = (wx: number, wz: number, w: number, d: number, h: number, topCol: string, sideCol: string) => {
      const x1 = cx + (wx - w / 2 - snap.playerX) * scale;
      const x2 = cx + (wx + w / 2 - snap.playerX) * scale;
      const y1 = cy + (wz - d / 2 - snap.playerZ) * scale * tiltY;
      const y2 = cy + (wz + d / 2 - snap.playerZ) * scale * tiltY;
      if (x2 < -15 || x1 > size + 15 || y2 < -15 || y1 > size + 30) return;
      const eh = h * 0.42;
      // Front vertical wall
      ctx.fillStyle = sideCol;
      ctx.fillRect(x1, y2 - eh, x2 - x1, eh);
      // Roof cap
      ctx.fillStyle = topCol;
      ctx.fillRect(x1, y1 - eh, x2 - x1, y2 - y1);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(x1, y1 - eh, x2 - x1, y2 - y1);
    };

    // Ambient skyline 3D blocks
    for (let bx = -400; bx <= 340; bx += 84) {
      for (let bz = -400; bz <= 340; bz += 84) {
        if (Math.abs(bx) < 65 && Math.abs(bz) < 110) continue;
        draw3DBlock(bx, bz, 36, 36, 12 + (Math.abs(bx * 7 + bz * 3) % 18), '#2e4163', '#1c2942');
      }
    }

    // Landmarks as tall glowing 3D towers!
    for (const lm of LANDMARKS) {
      const h = lm.type === 'kingdom_centre' ? 42 : lm.type === 'al_faisaliah' ? 36 : lm.type === 'kafd' ? 32 : 18;
      draw3DBlock(lm.x, lm.z, Math.min(34, lm.width * 0.52), Math.min(28, lm.depth * 0.52), h, lm.color, '#1d2f4d');
    }

    // Businesses as crisp extruded kiosks with category colors
    for (const b of BUSINESSES) {
      const col =
        b.category === 'shawarma'
          ? '#ef4444'
          : b.category === 'pharmacy'
          ? '#22c55e'
          : b.category === 'bank'
          ? '#3b82f6'
          : b.category === 'supermarket'
          ? '#f97316'
          : b.category === 'workshop'
          ? '#fb923c'
          : b.category === 'garage'
          ? '#f5b041'
          : '#38bdf8';
      draw3DBlock(b.x, b.z, b.width * 0.9, b.depth * 0.9, 10, col, '#152033');
    }

    // Glowing dashed GPS line to active mission or custom waypoint
    const target = snap.waypoint ?? (snap.activeMission ? { x: snap.activeMission.targetX, z: snap.activeMission.targetZ } : null);
    if (target) {
      const pTarget = project(target.x, target.z);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = snap.wantedLevel > 0 ? '#f87171' : '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(pTarget.x, pTarget.y);
      ctx.stroke();
      ctx.restore();

      const dx = pTarget.x - cx;
      const dz = pTarget.y - cy;
      const dist = Math.hypot(dx, dz);
      const maxR = size * 0.4;
      const px = dist > maxR ? cx + (dx / dist) * maxR : pTarget.x;
      const pz = dist > maxR ? cy + (dz / dist) * maxR : pTarget.y;

      ctx.fillStyle = snap.wantedLevel > 0 ? '#ef4444' : '#facc15';
      ctx.strokeStyle = '#090f1d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, pz, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Crisp White 3D Directional Player Chevron
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-snap.playerYaw);
    ctx.fillStyle = '#091020';
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 7.6);
    ctx.lineTo(-5.5, -5.8);
    ctx.lineTo(0, -3.1);
    ctx.lineTo(5.5, -5.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Subtle 3D radar bezel with wanted alert tint if active
    ctx.beginPath();
    ctx.roundRect(2, 2, size - 4, size - 4, 14);
    ctx.strokeStyle = snap.wantedLevel > 0 ? '#ef4444' : 'rgba(226, 232, 240, 0.58)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }, [snap.playerX, snap.playerZ, snap.playerYaw, snap.activeMission, snap.waypoint, snap.wantedLevel]);

  return (
    <button
      onClick={onClick}
      aria-label="افتح خريطة المدينة ثلاثية الأبعاد"
      className="group relative flex flex-col items-center focus:outline-none touch-control cursor-pointer"
    >
      <div className="relative rounded-[14px] shadow-[0_12px_30px_rgba(0,0,0,0.7)] bg-[#141c2c] transition-transform group-hover:scale-[1.03]">
        <canvas ref={canvasRef} width={156} height={156} className="hud-minimap block w-[114px] h-[114px] sm:w-[144px] sm:h-[144px] rounded-[14px]" />
        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-1.5 h-5 rounded-full bg-[#090f1d] border border-white/50 text-[9px] font-bold text-white flex items-center justify-center shadow">
          3D · ش
        </span>
      </div>
    </button>
  );
}
