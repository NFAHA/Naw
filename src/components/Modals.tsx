import { useEffect, useRef, useState } from 'react';
import { Check, Coins, Crown, MapPin, Navigation, Lock, Minus, Plane, Plus, RotateCw, Shirt, X } from 'lucide-react';
import { MISSIONS } from '../game/missions';
import {
  CharacterHairStyle,
  CharacterHatId,
  CharacterOutfitId,
  CharacterStyle,
  CityId,
  GameSettings,
  HudSnapshot,
  SaveData,
  TimeMode,
  WaypointTarget,
} from '../game/types';
import { PAINT_SWATCHES, VEHICLE_SPECS } from '../game/vehicleSpecs';
import { BUSINESSES, HOME, LAKE, LANDMARKS, PARKS, PARKING_LOTS, ROADS, ROUNDABOUTS } from '../game/worldData';
import { CITIES, CITY_ORDER } from '../game/otherCities';
import { computeNavRoute, entrancePoint, OTHER_CITY_MAP_POIS, routeLength } from '../game/navigation';

/* ==================== GARAGE ==================== */
interface GarageModalProps {
  save: SaveData;
  coins: number;
  onSelectOrBuy: (vehicleId: string) => void;
  onPaint: (vehicleId: string, hex: string) => void;
  onDriveNow: (vehicleId: string) => void;
  onBuyUpgrade?: (id: string, price: number, label: string, xp: number) => void;
  onToggleDoors?: (vehicleId: string) => void;
  onClose: () => void;
}

const GARAGE_TUNING = [
  { id: 'upgrade_engine', label: 'محرك +12%', price: 3500, xp: 600 },
  { id: 'turbo_kit', label: 'تيربو +14%', price: 3200, xp: 520 },
  { id: 'upgrade_brakes', label: 'فرامل +25%', price: 2200, xp: 400 },
  { id: 'upgrade_tank', label: 'تانكي موفّر', price: 1800, xp: 350 },
];

export function GarageModal({ save, coins, onSelectOrBuy, onPaint, onDriveNow, onBuyUpgrade, onToggleDoors, onClose }: GarageModalProps) {
  const selected = VEHICLE_SPECS.find((v) => v.id === save.selectedVehicleId) ?? VEHICLE_SPECS[0];
  const isUnlocked = save.unlockedVehicles.includes(selected.id);
  const currentHex = save.vehicleColors[selected.id] ?? selected.defaultColor;

  return (
    <div dir="rtl" className="fixed inset-0 z-50 pointer-events-none flex flex-col justify-between p-3 sm:p-5 px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
      {/* Top Header with Gold Crown GARAGE Emblem */}
      <div className="pointer-events-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 bg-[#070f1e]/92 border border-[#facc15]/50 rounded-xl px-3.5 py-2 shadow-xl">
          <div className="w-9 h-9 rounded-lg bg-[#facc15]/20 border border-[#facc15]/60 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5 text-[#facc15] fill-[#facc15]/40" />
          </div>
          <div className="leading-tight">
            <div className="font-display text-lg sm:text-xl font-bold text-[#facc15] tracking-wider uppercase flex items-center gap-2">
              الكراج
              <span className="text-[11px] font-medium text-white/90 normal-case tracking-normal hidden sm:inline">· {selected.name}</span>
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-300 truncate max-w-[180px] sm:max-w-none">{selected.name} — {selected.subtitle}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#070f1e]/92 border border-[#facc15]/50 rounded-xl px-3 py-1.5 font-mono-tech text-xs sm:text-sm font-bold text-[#facc15]">
            <Coins className="w-4 h-4 text-[#facc15]" />
            ${coins.toLocaleString()}
          </div>
          <button
            onClick={onClose}
            aria-label="إغلاق الكراج"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#070f1e]/92 border border-white/20 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Right-Side Sleek Showroom Roster + Bottom Paint/Stats Bar */}
      <div className="pointer-events-auto flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-2.5 mt-auto">
        {/* Right-side vertical car roster (collapsible horizontal strip on narrow portrait phones) */}
        <div className="bg-[#070f1e]/94 border border-[#facc15]/50 rounded-2xl p-2.5 shadow-2xl w-full lg:w-[248px] max-h-[46vh] lg:max-h-[58vh] flex flex-col">
          <div className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-y-auto pb-1 lg:pb-0 custom-scroll">
            {VEHICLE_SPECS.map((v) => {
              const owned = save.unlockedVehicles.includes(v.id);
              const active = v.id === selected.id;
              return (
                <button
                  key={v.id}
                  onClick={() => onSelectOrBuy(v.id)}
                  className={`min-w-[138px] lg:min-w-0 text-right px-3 py-2 rounded-xl border transition-colors shrink-0 cursor-pointer flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-[#facc15]/20 border-[#facc15] text-white'
                      : 'bg-[#0c162b] border-white/10 text-slate-200 hover:border-[#facc15]/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-display text-xs font-bold truncate">{v.name}</div>
                    <div className="text-[10px] font-mono-tech text-[#facc15] mt-0.5">
                      {owned ? 'مملوكة · تجيك عندك' : `$${v.price.toLocaleString()}`}
                    </div>
                  </div>
                  {owned ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Lock className="w-3 h-3 text-[#facc15] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-2 mt-2 border-t border-white/10">
            {isUnlocked ? (
              <button
                onClick={() => onDriveNow(selected.id)}
                className="w-full py-2 rounded-xl bg-[#facc15] hover:bg-[#fde047] text-[#070f1e] font-display font-bold text-sm tracking-wide cursor-pointer shadow-lg"
              >
                استدعها عندي وسُق 🚗
              </button>
            ) : (
              <button
                onClick={() => onSelectOrBuy(selected.id)}
                className="w-full py-2 rounded-xl bg-[#192842] hover:bg-[#facc15] hover:text-[#070f1e] border border-[#facc15]/70 text-[#facc15] font-display font-bold text-sm tracking-wide flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Coins className="w-4 h-4" />
                شراء · ${selected.price.toLocaleString()}
              </button>
            )}
          </div>
        </div>

        {/* Compact Paint, Performance & Tuning Bar */}
        <div className="bg-[#070f1e]/92 border border-[#facc15]/40 rounded-2xl p-2.5 sm:p-3 shadow-2xl flex flex-col gap-2 max-w-[680px]">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 ml-1 shrink-0">اللون</span>
              {PAINT_SWATCHES.map((sw) => (
                <button
                  key={sw.id}
                  onClick={() => onPaint(selected.id, sw.hex)}
                  title={sw.name}
                  className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full shrink-0 border-2 transition-transform cursor-pointer ${
                    currentHex.toLowerCase() === sw.hex.toLowerCase()
                      ? 'border-[#facc15] scale-110'
                      : 'border-white/25 hover:scale-105'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <StatBar label="السرعة" value={Math.min(100, Math.round((selected.topSpeed / 360) * 100))} text={`${selected.topSpeed}`} />
              <StatBar label="التسارع" value={selected.acceleration} />
              <StatBar label="الثبات" value={selected.handling} />
              {onToggleDoors && (
                <button
                  onClick={() => onToggleDoors(selected.id)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#14233d] hover:bg-[#1e3358] border border-sky-400/50 text-sky-200 text-[10px] font-display font-bold whitespace-nowrap cursor-pointer active:scale-95"
                >
                  الأبواب 🚪
                </button>
              )}
            </div>
          </div>
          {onBuyUpgrade && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1.5 border-t border-white/10">
              <span className="text-[10px] font-bold text-[#facc15] ml-1 shrink-0">التعديل:</span>
              {GARAGE_TUNING.map((u) => {
                const owned = save.ownedUpgrades.includes(u.id);
                return (
                  <button
                    key={u.id}
                    onClick={() => onBuyUpgrade(u.id, u.price, u.label, u.xp)}
                    className={`px-2.5 py-1 rounded-lg border text-[10px] font-display font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                      owned
                        ? 'bg-emerald-600/30 border-emerald-400/60 text-emerald-200'
                        : 'bg-[#0e1b33] hover:bg-[#facc15] hover:text-[#070f1e] border-[#facc15]/40 text-white'
                    }`}
                  >
                    {owned ? `✓ ${u.label}` : `${u.label} · $${u.price.toLocaleString()}`}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatBar({ label, value, text }: { label: string; value: number; text?: string }) {
  return (
    <div className="hidden md:flex flex-col w-20">
      <div className="flex justify-between text-[10px] text-slate-400">
        <span>{label}</span>
        <span className="font-mono-tech text-slate-200">{text ?? value}</span>
      </div>
      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden mt-0.5">
        <div className="h-full bg-[#d4a64a]" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

/* ==================== MISSIONS ==================== */
interface MissionsModalProps {
  completed: string[];
  onTrack: (target: WaypointTarget) => void;
  onFastTravel: (x: number, z: number, name: string) => void;
  onClose: () => void;
}

export function MissionsModal({ completed, onTrack, onFastTravel, onClose }: MissionsModalProps) {
  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-[680px] max-h-[85vh] flex flex-col bg-[#070f1e] border border-[#d4a64a]/45 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">مهام الرياض</h2>
            <p className="text-xs text-slate-400">
              أكملت {completed.length} من {MISSIONS.length}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="إغلاق المهام"
            className="w-9 h-9 rounded-xl bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-2.5 overflow-y-auto custom-scroll">
          {MISSIONS.map((m, idx) => {
            const done = completed.includes(m.id);
            return (
              <div
                key={m.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border ${
                  done
                    ? 'bg-emerald-950/25 border-emerald-500/35'
                    : 'bg-[#0d182d] border-white/10'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-mono-tech text-[#d4a64a]">0{idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span>{m.targetName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tech text-[#f3cf7a]">+{m.reward.toLocaleString()} عملة</span>
                    {m.chapter && (
                      <span className="rounded-full bg-[#facc15]/15 border border-[#facc15]/40 px-2 py-0.5 text-[10px] font-bold text-[#fde047]">{m.chapter}</span>
                    )}
                    {m.jobType && (
                      <span className="rounded-full bg-sky-400/15 border border-sky-400/40 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                        {m.jobType === 'delivery' ? '📦 توصيل' : m.jobType === 'taxi' ? '🚕 تاكسي' : m.jobType === 'job' ? '💼 شغل' : '🎬 قصة'}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-base font-bold text-white mt-0.5 flex items-center gap-2">
                    {m.title}
                    {done && <Check className="w-4 h-4 text-emerald-400" />}
                  </h3>
                  <p className="text-xs text-slate-300/85 mt-0.5">{m.description}</p>
                  {m.storyText && <p className="text-xs text-amber-200/90 mt-1 italic">«{m.storyText}»</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      onTrack({ id: m.id, name: m.targetName, x: m.targetX, z: m.targetZ, kind: 'mission' });
                      onClose();
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#d4a64a] text-[#070f1e] font-display font-bold text-xs whitespace-nowrap cursor-pointer"
                  >
                    تتبّع
                  </button>
                  <button
                    onClick={() => onFastTravel(m.targetX, m.targetZ + 8, m.targetName)}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium whitespace-nowrap cursor-pointer"
                  >
                    انتقل
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ==================== FULL INTERACTIVE 3D CITY MAP ==================== */
interface CityMapModalProps {
  snap: HudSnapshot;
  onSetWaypoint: (target: WaypointTarget | null) => void;
  onFastTravel: (x: number, z: number, name: string) => void;
  onFlyToCity?: (city: CityId) => void;
  onClose: () => void;
}

function drawMapPin(ctx: CanvasRenderingContext2D, x: number, y: number, fill: string) {
  ctx.save();
  ctx.translate(x, y);
  // Ground shadow dot
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 6, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Teardrop Google Maps pin
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-11, -13, -12, -25, 0, -25);
  ctx.bezierCurveTo(12, -25, 11, -13, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -16, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMapRouteArrows(ctx: CanvasRenderingContext2D, pts: Array<{ x: number; y: number }>, spacing = 34) {
  let carry = spacing * 0.45;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (seg < 2) continue;
    const dx = (b.x - a.x) / seg;
    const dy = (b.y - a.y) / seg;
    let d = carry;
    while (d < seg - 8) {
      ctx.save();
      ctx.translate(a.x + dx * d, a.y + dy * d);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.beginPath();
      ctx.moveTo(5.5, 0);
      ctx.lineTo(-3.5, -4.2);
      ctx.lineTo(-1.4, 0);
      ctx.lineTo(-3.5, 4.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      d += spacing;
    }
    carry = d - seg;
    if (carry < 6) carry = spacing * 0.45;
  }
  ctx.restore();
}

export function CityMapModal({ snap, onSetWaypoint, onFastTravel, onFlyToCity, onClose }: CityMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [is3D, setIs3D] = useState(true);
  const [yaw, setYaw] = useState(-0.42);
  const [zoom, setZoom] = useState(snap.currentCity === 'riyadh' ? 0.56 : 0.92);
  const dragRef = useRef<{ active: boolean; x: number; startYaw: number }>({ active: false, x: 0, startYaw: -0.42 });
  const city = snap.currentCity;
  const cityMeta = CITIES[city];

  useEffect(() => {
    setZoom(city === 'riyadh' ? 0.56 : 0.92);
  }, [city]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2 + (is3D ? 28 : 0);
    const tilt = is3D ? 0.56 : 1;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);

    // Center projection on active city's origin
    const ox = cityMeta.centerX;
    const oz = cityMeta.centerZ;
    const project = (wx: number, wz: number, wy = 0) => {
      const lx = wx - ox;
      const lz = wz - oz;
      const rx = lx * cos - lz * sin;
      const rz = lx * sin + lz * cos;
      return {
        x: cx + rx * zoom,
        y: cy + rz * zoom * tilt - wy * (is3D ? zoom * 1.1 : 0),
        depth: rz,
      };
    };

    const bg = ctx.createRadialGradient(cx, cy - 30, 40, cx, cy, W * 0.72);
    bg.addColorStop(0, '#132544');
    bg.addColorStop(1, '#060c1a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const drawFace = (pts: Array<{ x: number; y: number }>, fill: string, stroke?: string) => {
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    };

    interface PrismItem {
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      top: string;
      left: string;
      right: string;
      label?: string;
      depth: number;
    }
    const prisms: PrismItem[] = [];

    if (city === 'riyadh') {
      const plateCorners = [
        project(-580, -640),
        project(680, -640),
        project(680, 560),
        project(-580, 560),
      ];
      drawFace(plateCorners, '#0f1c33', 'rgba(212, 166, 74, 0.35)');

      for (const pk of PARKS) {
        drawFace([
          project(pk.x - pk.w / 2, pk.z - pk.d / 2),
          project(pk.x + pk.w / 2, pk.z - pk.d / 2),
          project(pk.x + pk.w / 2, pk.z + pk.d / 2),
          project(pk.x - pk.w / 2, pk.z + pk.d / 2),
        ], 'rgba(22, 101, 52, 0.6)');
      }

      // Lake
      const lp = project(LAKE.x, LAKE.z);
      ctx.save();
      ctx.translate(lp.x, lp.y);
      ctx.scale(1, tilt);
      ctx.beginPath();
      ctx.ellipse(0, 0, LAKE.rx * zoom, LAKE.rz * zoom, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(2, 132, 199, 0.72)';
      ctx.fill();
      ctx.restore();

      for (const r of ROADS) {
        const hw = (r.axis === 'z' ? r.width : r.length) / 2;
        const hd = (r.axis === 'z' ? r.length : r.width) / 2;
        drawFace([
          project(r.x - hw, r.z - hd),
          project(r.x + hw, r.z - hd),
          project(r.x + hw, r.z + hd),
          project(r.x - hw, r.z + hd),
        ], r.isHighway ? '#334663' : '#24334a');

        if (r.isHighway) {
          const a = r.axis === 'z' ? project(r.x, r.z - hd) : project(r.x - hw, r.z);
          const b = r.axis === 'z' ? project(r.x, r.z + hd) : project(r.x + hw, r.z);
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      for (const rb of ROUNDABOUTS) {
        const p = project(rb.x, rb.z);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(1, tilt);
        ctx.beginPath();
        ctx.arc(0, 0, rb.outerRadius * zoom, 0, Math.PI * 2);
        ctx.fillStyle = '#334663';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, rb.innerRadius * zoom, 0, Math.PI * 2);
        ctx.fillStyle = '#1d5e3a';
        ctx.fill();
        ctx.restore();
      }

      for (let bx = -380; bx <= 340; bx += 84) {
        for (let bz = -380; bz <= 340; bz += 84) {
          if (Math.abs(bx) < 62 && Math.abs(bz) < 110) continue;
          if (Math.hypot(bx - -250, bz - 82) < 75) continue;
          const p = project(bx, bz);
          prisms.push({
            x: bx, z: bz, w: 38, d: 38,
            h: 22 + (Math.abs(bx * 11 + bz * 7) % 34),
            top: '#2e456b', left: '#1c2c48', right: '#132036', depth: p.depth,
          });
        }
      }

      for (const lm of LANDMARKS) {
        const p = project(lm.x, lm.z);
        const h = lm.type === 'kingdom_centre' ? 128 : lm.type === 'al_faisaliah' ? 112 : lm.type === 'kafd' ? 98 : 42;
        prisms.push({
          x: lm.x, z: lm.z,
          w: Math.min(54, lm.width * 0.65),
          d: Math.min(46, lm.depth * 0.65),
          h, top: lm.color, left: '#233b63', right: '#152742',
          label: lm.name, depth: p.depth,
        });
      }

      for (const b of BUSINESSES) {
        const p = project(b.x, b.z);
        const col =
          b.category === 'shawarma' ? '#ef4444'
          : b.category === 'pharmacy' ? '#22c55e'
          : b.category === 'bank' ? '#3b82f6'
          : b.category === 'supermarket' ? '#f97316'
          : b.category === 'garage' ? '#facc15'
          : '#38bdf8';
        prisms.push({
          x: b.x, z: b.z, w: b.width * 1.15, d: b.depth * 1.15, h: 22,
          top: col, left: '#1e2c44', right: '#131d2e', depth: p.depth,
        });
      }
    } else {
      // Jeddah / Dubai / Kuwait base plate + coastline + boulevard + airport runway!
      drawFace([
        project(ox - 240, oz - 240),
        project(ox + 240, oz - 240),
        project(ox + 240, oz + 250),
        project(ox - 240, oz + 250),
      ], '#12223c', cityMeta.accent);

      // Coast / Gulf / Marina water
      drawFace([
        project(ox - 240, oz - 240),
        project(ox - 68, oz - 240),
        project(ox - 68, oz + 120),
        project(ox - 240, oz + 120),
      ], 'rgba(2, 132, 199, 0.72)');

      // Main coastal boulevard
      drawFace([
        project(ox - 20, oz - 220),
        project(ox + 20, oz - 220),
        project(ox + 20, oz + 185),
        project(ox - 20, oz + 185),
      ], '#334663');
      const a = project(ox, oz - 220);
      const b = project(ox, oz + 185);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Airport runway
      drawFace([
        project(ox - 120, oz + 208),
        project(ox + 120, oz + 208),
        project(ox + 120, oz + 236),
        project(ox - 120, oz + 236),
      ], '#1f2937', '#facc15');

      for (const poi of OTHER_CITY_MAP_POIS[city]) {
        const wx = ox + poi.lx;
        const wz = oz + poi.lz;
        const p = project(wx, wz);
        prisms.push({
          x: wx, z: wz,
          w: poi.w ?? 26,
          d: poi.d ?? 22,
          h: poi.h ?? 22,
          top: poi.color,
          left: '#233b63',
          right: '#152742',
          label: poi.kind === 'landmark' || poi.kind === 'airport' ? poi.name : undefined,
          depth: p.depth,
        });
      }
    }

    prisms.sort((a, b) => a.depth - b.depth);
    for (const item of prisms) {
      const hw = item.w / 2;
      const hd = item.d / 2;
      const b0 = project(item.x - hw, item.z - hd, 0);
      const b1 = project(item.x + hw, item.z - hd, 0);
      const b2 = project(item.x + hw, item.z + hd, 0);
      const b3 = project(item.x - hw, item.z + hd, 0);
      const t0 = project(item.x - hw, item.z - hd, item.h);
      const t1 = project(item.x + hw, item.z - hd, item.h);
      const t2 = project(item.x + hw, item.z + hd, item.h);
      const t3 = project(item.x - hw, item.z + hd, item.h);

      if (is3D) {
        const faces = [
          { pts: [b0, b1, t1, t0], col: item.right, d: (b0.depth + b1.depth) / 2 },
          { pts: [b1, b2, t2, t1], col: item.left, d: (b1.depth + b2.depth) / 2 },
          { pts: [b2, b3, t3, t2], col: item.left, d: (b2.depth + b3.depth) / 2 },
          { pts: [b3, b0, t0, t3], col: item.right, d: (b3.depth + b0.depth) / 2 },
        ].sort((a, b) => a.d - b.d);
        for (const f of faces.slice(2)) drawFace(f.pts, f.col);
      }
      drawFace([t0, t1, t2, t3], item.top, 'rgba(255,255,255,0.22)');

      if (item.label) {
        const topCenter = project(item.x, item.z, item.h + 14);
        ctx.font = 'bold 10px Arial';
        const tw = ctx.measureText(item.label).width;
        ctx.fillStyle = 'rgba(7, 15, 30, 0.9)';
        ctx.beginPath();
        ctx.roundRect(topCenter.x - tw / 2 - 5, topCenter.y - 9, tw + 10, 17, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.label, topCenter.x, topCenter.y - 0.5);
      }
    }

    // Google Maps–style road-following route line with directional arrows!
    const target = snap.waypoint ?? (snap.activeMission ? { x: snap.activeMission.targetX, z: snap.activeMission.targetZ } : null);
    if (target) {
      const worldRoute = computeNavRoute(
        { x: snap.playerX, z: snap.playerZ },
        { x: target.x, z: target.z },
        { x: Math.sin(snap.playerYaw), z: Math.cos(snap.playerYaw) },
        city
      );
      const distM = Math.round(routeLength(worldRoute));
      const distText = distM >= 1000 ? `${(distM / 1000).toFixed(1)} كم` : `${distM} م`;
      const screenPts = worldRoute.map((pt) => project(pt.x, pt.z, 10));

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
        strokeRoute('rgba(5, 16, 36, 0.92)', 10.5);
        strokeRoute(snap.wantedLevel > 0 ? '#ef4444' : '#1a73e8', 6.8);
        strokeRoute(snap.wantedLevel > 0 ? '#fca5a5' : '#60a5fa', 2.8);
        drawMapRouteArrows(ctx, screenPts, 34);
      }

      const endP = screenPts[screenPts.length - 1];
      drawMapPin(ctx, endP.x, endP.y, snap.wantedLevel > 0 ? '#ef4444' : '#ea4335');

      // Distance badge floating right near destination / route header
      const badgeText = `${snap.waypoint?.name ?? 'الوجهة'} · ${distText}`;
      ctx.font = 'bold 12px Arial';
      const bw = Math.max(92, ctx.measureText(badgeText).width + 20);
      ctx.fillStyle = 'rgba(7, 15, 30, 0.94)';
      ctx.beginPath();
      ctx.roundRect(W - bw - 14, 14, bw, 28, 10);
      ctx.fill();
      ctx.strokeStyle = '#1a73e8';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, W - bw / 2 - 14, 28);
    }

    // Player Google Maps glowing blue location dot
    const pp = project(snap.playerX, snap.playerZ, 12);
    ctx.fillStyle = 'rgba(26, 115, 232, 0.28)';
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a73e8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [snap.playerX, snap.playerZ, snap.playerYaw, snap.activeMission, snap.waypoint, snap.wantedLevel, is3D, yaw, zoom, city, cityMeta.centerX, cityMeta.centerZ, cityMeta.accent]);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { active: true, x: e.clientX, startYaw: yaw };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    setYaw(dragRef.current.startYaw + (e.clientX - dragRef.current.x) * 0.008);
  };
  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6">
      <div className="w-full max-w-[960px] max-h-[90vh] flex flex-col bg-[#070f1e] border border-[#d4a64a]/50 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
              خريطة {cityMeta.name} {cityMeta.emoji}
              <span className="text-[10px] font-mono-tech uppercase px-2 py-0.5 rounded bg-[#1a73e8]/30 border border-sky-400/40 text-sky-200">
                GPS · {is3D ? 'ثلاثي الأبعاد' : 'من الأعلى'}
              </span>
            </h2>
            <p className="text-xs text-slate-400">خط طريق زي قوقل ماب + أسهم أرضية زي فورزا هورايزن 5 · اسحب للتدوير</p>
          </div>
          <button
            onClick={onClose}
            aria-label="إغلاق الخريطة"
            className="w-9 h-9 rounded-xl bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_290px] flex-1 min-h-0 overflow-hidden">
          <div className="relative bg-[#060c1a] min-h-[300px] md:min-h-[440px] flex items-center justify-center overflow-hidden border-b md:border-b-0 md:border-r border-white/10">
            <canvas
              ref={canvasRef}
              width={680}
              height={480}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="w-full h-full object-contain cursor-grab active:cursor-grabbing touch-none"
            />
            <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
              <button
                onClick={() => setIs3D((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-[#0d182d]/92 border border-[#d4a64a]/50 text-[#fde047] font-display font-bold text-xs cursor-pointer"
              >
                {is3D ? '3D' : '2D'}
              </button>
              <button
                onClick={() => setYaw((y) => y + Math.PI / 6)}
                title="تدوير العرض"
                className="p-1.5 rounded-lg bg-[#0d182d]/92 border border-white/20 text-white hover:border-[#d4a64a] cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                onClick={() => setZoom((z) => Math.min(1.4, z + 0.14))}
                title="تكبير"
                className="p-1.5 rounded-lg bg-[#0d182d]/92 border border-white/20 text-white hover:border-[#d4a64a] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                onClick={() => setZoom((z) => Math.max(0.36, z - 0.14))}
                title="تصغير"
                className="p-1.5 rounded-lg bg-[#0d182d]/92 border border-white/20 text-white hover:border-[#d4a64a] cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>
            <div className="absolute top-3 left-3 hidden sm:flex items-center gap-3 px-2.5 py-1 rounded-lg bg-[#070f1e]/86 border border-white/10 text-[10px] text-slate-300">
              <span className="flex items-center gap-1"><i className="w-2.5 h-1 rounded bg-[#1a73e8]" />مسار GPS</span>
              <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-red-500" />وجهة / أكل</span>
              <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-blue-500" />بنك</span>
              <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-emerald-500" />بقالة</span>
            </div>
          </div>

          <div className="overflow-y-auto custom-scroll p-3 space-y-1.5 max-h-[260px] md:max-h-full">
            {snap.waypoint && (
              <button
                onClick={() => onSetWaypoint(null)}
                className="w-full px-3 py-2 rounded-lg bg-red-500/20 border border-red-400/40 text-red-200 text-xs font-bold cursor-pointer"
              >
                ✖ إلغاء الوجهة ({snap.waypoint.name})
              </button>
            )}

            {/* Quick Airport & City Flights (including Kuwait!) */}
            <div className="text-[10px] font-semibold tracking-wider uppercase text-sky-400 px-1 pt-1 flex items-center gap-1">
              <Plane className="w-3 h-3" /> السفر بالطيارة والمدن
            </div>
            <button
              onClick={() => {
                onSetWaypoint({ id: `airport_${city}`, name: `${cityMeta.airportName} ✈️`, x: cityMeta.gateX, z: cityMeta.gateZ, kind: 'custom' });
                onClose();
              }}
              className="w-full flex items-center justify-between gap-2 p-2 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-100 text-xs font-bold cursor-pointer hover:bg-sky-500/25"
            >
              <span>🧭 ودّني لبوابة {cityMeta.airportName}</span>
              <span className="text-[10px] text-sky-300">GPS</span>
            </button>
            {onFlyToCity && (
              <div className="grid grid-cols-3 gap-1 pt-0.5 pb-1">
                {CITY_ORDER.filter((id) => id !== city).map((id) => (
                  <button
                    key={id}
                    onClick={() => onFlyToCity(id)}
                    className="px-2 py-1.5 rounded-lg bg-[#0d182d] hover:bg-sky-500/25 border border-white/15 hover:border-sky-400 text-[11px] font-bold text-white cursor-pointer flex items-center justify-center gap-1"
                  >
                    <span>{CITIES[id].emoji}</span>
                    <span>{CITIES[id].name}</span>
                  </button>
                ))}
              </div>
            )}

            {city === 'riyadh' ? (
              <>
                <div className="text-[10px] font-semibold tracking-wider uppercase text-emerald-400 px-1 pt-2">بيتك وحي البحيرة 🏡</div>
                {[
                  { id: 'home', name: snap.ownedHouse ? 'بيتك 🏡' : 'بيت للبيع 🏠', sub: snap.ownedHouse ? 'نام واصحى · كراج سياراتك' : `${HOME.price.toLocaleString()} عملة · كراج ملتصق`, x: HOME.doorX, z: HOME.doorZ },
                  { id: 'lake', name: 'بحيرة الحي 🌊', sub: 'أشجار وجيران وتمشية', x: LAKE.x, z: 392 },
                ].map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#0d182d] border border-emerald-400/25">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{d.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">{d.sub}</div>
                    </div>
                    <button
                      onClick={() => { onSetWaypoint({ id: d.id, name: d.name, x: d.x, z: d.z, kind: 'custom' }); onClose(); }}
                      title="ودّني هناك بالسهم"
                      className="px-2.5 py-2 rounded-lg bg-emerald-400 text-[#070f1e] font-display font-bold text-[11px] cursor-pointer shrink-0"
                    >
                      🧭 ودّني
                    </button>
                    <button
                      onClick={() => onFastTravel(d.x, d.z, d.name)}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 cursor-pointer shrink-0"
                    >
                      روح
                    </button>
                  </div>
                ))}
                <div className="text-[10px] font-semibold tracking-wider uppercase text-[#d4a64a] px-1 pt-1">المعالم</div>
                {LANDMARKS.map((lm) => (
                  <div key={lm.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#0d182d] border border-white/5">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{lm.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">{lm.arabicHint}</div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        onClick={() => {
                          const dp = entrancePoint({ x: lm.x, z: lm.z }, 'riyadh');
                          onSetWaypoint({ id: lm.id, name: lm.name, x: dp.x, z: dp.z, kind: 'custom' });
                          onClose();
                        }}
                        title="حدد الوجهة"
                        className="p-1.5 rounded bg-[#1a73e8]/30 text-sky-200 hover:bg-[#1a73e8] hover:text-white cursor-pointer"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => { const dp = entrancePoint({ x: lm.x, z: lm.z }, 'riyadh'); onFastTravel(dp.x, dp.z, lm.name); }}
                        title="تنقل سريع"
                        className="p-1.5 rounded bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                <div className="text-[10px] font-semibold tracking-wider uppercase text-sky-400 px-1 pt-2">محلات وبنك وبقالة</div>
                {BUSINESSES.map((b) => (
                  <div key={b.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#0d182d] border border-white/5">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{b.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">{b.tagline}</div>
                    </div>
                    <button
                      onClick={() => { const dp = entrancePoint({ x: b.x, z: b.z }, 'riyadh'); onSetWaypoint({ id: b.id, name: b.name, x: dp.x, z: dp.z, kind: 'custom' }); onClose(); }}
                      title="حدد الوجهة عند المدخل"
                      className="p-1.5 rounded bg-[#1a73e8]/30 text-sky-200 hover:bg-[#1a73e8] hover:text-white cursor-pointer shrink-0"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => { const dp = entrancePoint({ x: b.x, z: b.z }, 'riyadh'); onFastTravel(dp.x, dp.z, b.name); }}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 cursor-pointer shrink-0"
                    >
                      روح
                    </button>
                  </div>
                ))}
                <div className="text-[10px] font-semibold tracking-wider uppercase text-emerald-400 px-1 pt-2">مواقف 🅿️</div>
                {PARKING_LOTS.map((lot) => (
                  <div key={lot.name} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#0d182d] border border-white/5">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{lot.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">مواقف واسعة للسيارات</div>
                    </div>
                    <button
                      onClick={() => { onSetWaypoint({ id: lot.name, name: lot.name, x: lot.x, z: lot.z, kind: 'custom' }); onClose(); }}
                      title="حدد الوجهة"
                      className="p-1.5 rounded bg-emerald-400/20 text-emerald-200 hover:bg-emerald-400 hover:text-[#070f1e] cursor-pointer shrink-0"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </>
            ) : (
              <>
                <div className="text-[10px] font-semibold tracking-wider uppercase text-[#d4a64a] px-1 pt-2">
                  معالم ومحلات {cityMeta.name} {cityMeta.emoji}
                </div>
                {OTHER_CITY_MAP_POIS[city].map((poi) => {
                  const wx = cityMeta.centerX + poi.lx;
                  const wz = cityMeta.centerZ + poi.lz;
                  return (
                    <div key={poi.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#0d182d] border border-white/10">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{poi.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">{poi.sub}</div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button
                          onClick={() => { onSetWaypoint({ id: poi.id, name: poi.name, x: wx, z: wz, kind: 'custom' }); onClose(); }}
                          title="ودّني بالأسهم على الطريق"
                          className="px-2 py-1.5 rounded bg-[#1a73e8] hover:bg-sky-400 text-white text-[11px] font-bold cursor-pointer"
                        >
                          🧭 ودّني
                        </button>
                        <button
                          onClick={() => onFastTravel(wx, wz, poi.name)}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 cursor-pointer"
                        >
                          روح
                        </button>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== SETTINGS ==================== */
interface SettingsModalProps {
  settings: GameSettings;
  hourOfDay: number;
  onUpdate: (partial: Partial<GameSettings>) => void;
  onSetTimeMode: (mode: TimeMode) => void;
  onSetManualHour: (h: number) => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  hourOfDay,
  onUpdate,
  onSetTimeMode,
  onSetManualHour,
  onClose,
}: SettingsModalProps) {
  const formatHour = (h: number) => {
    const hh = Math.floor(h) % 24;
    const mm = Math.floor((h % 1) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-black/68 p-4">
      <div className="w-full max-w-[520px] max-h-[88vh] flex flex-col bg-[#070f1e] border border-[#d4a64a]/45 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="font-display text-2xl font-bold text-white">الإعدادات</h2>
          <button
            onClick={onClose}
            aria-label="إغلاق الإعدادات"
            className="w-9 h-9 rounded-xl bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto custom-scroll text-sm">
          {/* Time of Day */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-display font-semibold text-[#d4a64a] uppercase text-xs tracking-wider">وقت اليوم</span>
              <span className="font-mono-tech text-xs text-slate-300">{formatHour(hourOfDay)}</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(['day', 'sunset', 'night', 'auto'] as TimeMode[]).map((mode) => (
                // display label only; enum value unchanged
                <button
                  key={mode}
                  onClick={() => onSetTimeMode(mode)}
                  className={`py-2 rounded-lg text-xs font-display font-semibold uppercase border cursor-pointer ${
                    settings.timeMode === mode
                      ? 'bg-[#d4a64a] text-[#070f1e] border-[#d4a64a]'
                      : 'bg-[#0d182d] text-slate-300 border-white/10 hover:border-white/25'
                  }`}
                >
                  {{ day: 'نهار', sunset: 'غروب', night: 'ليل', auto: 'تلقائي' }[mode]}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={24}
              step={0.25}
              value={hourOfDay}
              onChange={(e) => onSetManualHour(parseFloat(e.target.value))}
              className="gold-slider w-full"
            />
          </section>

          {/* Audio Mixing */}
          <section className="space-y-3 pt-2 border-t border-white/10">
            <span className="font-display font-semibold text-[#d4a64a] uppercase text-xs tracking-wider">الصوت والراديو</span>
            {[
              { key: 'masterVolume', label: 'مستوى الصوت العام' },
              { key: 'radioVolume', label: 'راديو السيارة والموسيقى' },
              { key: 'sfxVolume', label: 'المحرك والمؤثرات الصوتية' },
              { key: 'ambienceVolume', label: 'أجواء المدينة والرياح' },
            ].map((row) => {
              const val = settings.audio[row.key as keyof typeof settings.audio];
              return (
                <div key={row.key} className="flex items-center gap-3">
                  <span className="text-xs text-slate-300 w-40 shrink-0">{row.label}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={val}
                    onChange={(e) =>
                      onUpdate({
                        audio: {
                          ...settings.audio,
                          [row.key]: parseFloat(e.target.value),
                        },
                      })
                    }
                    className="gold-slider flex-1"
                  />
                  <span className="font-mono-tech text-xs text-slate-400 w-9 text-right">{Math.round(val * 100)}%</span>
                </div>
              );
            })}
          </section>

          {/* Controls */}
          <section className="space-y-2.5 pt-2 border-t border-white/10">
            <span className="font-display font-semibold text-[#d4a64a] uppercase text-xs tracking-wider">التحكم والعرض</span>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">إظهار أزرار اللمس</span>
              <button
                onClick={() => onUpdate({ showTouchControls: !settings.showTouchControls })}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  settings.showTouchControls
                    ? 'bg-[#d4a64a] text-[#070f1e] border-[#d4a64a]'
                    : 'bg-[#0d182d] text-slate-300 border-white/15'
                }`}
              >
                {settings.showTouchControls ? 'مشغّل' : 'مطفأ'}
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">إخفاء الواجهة 🙈</span>
              <button
                onClick={() => onUpdate({ showHud: !(settings.showHud ?? true) })}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  !(settings.showHud ?? true)
                    ? 'bg-[#d4a64a] text-[#070f1e] border-[#d4a64a]'
                    : 'bg-[#0d182d] text-slate-300 border-white/15'
                }`}
              >
                {!(settings.showHud ?? true) ? 'مخفية 🙈' : 'ظاهرة'}
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">التوجيه</span>
              <div className="flex gap-1.5">
                {(['buttons', 'wheel'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => onUpdate({ steeringStyle: st })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase border cursor-pointer ${
                      settings.steeringStyle === st
                        ? 'bg-[#d4a64a] text-[#070f1e] border-[#d4a64a]'
                        : 'bg-[#0d182d] text-slate-300 border-white/10'
                    }`}
                  >
                    {{ buttons: '⬅️ أسهم ➡️', wheel: '🛞 دركسون' }[st]}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">عكس عصا يد التحكم 🎮</span>
              <button
                onClick={() => onUpdate({ invertStickY: !settings.invertStickY })}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  settings.invertStickY
                    ? 'bg-[#d4a64a] text-[#070f1e] border-[#d4a64a]'
                    : 'bg-[#0d182d] text-slate-300 border-white/15'
                }`}
              >
                {settings.invertStickY ? 'مشغّل' : 'مطفأ'}
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">إظهار الخيزرانة والشبشب 🎋</span>
              <button
                onClick={() => onUpdate({ showWeapon: !(settings.showWeapon ?? true) })}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  (settings.showWeapon ?? true)
                    ? 'bg-[#d4a64a] text-[#070f1e] border-[#d4a64a]'
                    : 'bg-[#0d182d] text-slate-300 border-white/15'
                }`}
              >
                {(settings.showWeapon ?? true) ? 'مشغّل' : 'مخفي 🙈'}
              </button>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-300">حساسية يد سوني 🎮</span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">هادية</span>
                <input
                  type="range"
                  min={0.5}
                  max={1.5}
                  step={0.05}
                  value={settings.padSensitivity ?? 1}
                  onChange={(e) => onUpdate({ padSensitivity: Number(e.target.value) })}
                  className="w-28 accent-[#d4a64a]"
                />
                <span className="text-[11px] text-slate-400">سريعة</span>
                <span className="font-mono-tech text-xs text-slate-400 w-9 text-right">
                  {Math.round((settings.padSensitivity ?? 1) * 100)}%
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">جودة الرسوم</span>
              <div className="flex gap-1.5">
                {(['mobile', 'balanced', 'high'] as const).map((q) => (
                  <button
                    key={q}
                    onClick={() => onUpdate({ graphicsQuality: q })}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold uppercase border cursor-pointer ${
                      settings.graphicsQuality === q
                        ? 'bg-[#d4a64a] text-[#070f1e] border-[#d4a64a]'
                        : 'bg-[#0d182d] text-slate-300 border-white/10'
                    }`}
                  >
                    {{ mobile: 'جوال', balanced: 'متوازنة', high: 'عالية' }[q]}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ==================== SHOP ==================== */
const SHOP_ITEMS = [
  { id: 'upgrade_engine', name: 'ترقية المحرك والتيربو', desc: 'تزيد السرعة القصوى والتسارع بنسبة 12% فعلياً في كل السيارات.', price: 3500, xp: 600 },
  { id: 'turbo_kit', name: 'طقم تيربو مزدوج', desc: 'قوة دفع إضافية +14% على السرعة والتسارع في طريق الملك فهد.', price: 3200, xp: 520 },
  { id: 'upgrade_brakes', name: 'فرامل رياضية عالية', desc: 'تقوّي التوقف والتحكم بنسبة 25% للفرملة الآمنة داخل المدينة.', price: 2200, xp: 400 },
  { id: 'upgrade_tank', name: 'تانكي بنزين موفّر', desc: 'يقلل استهلاك الوقود بنسبة 42% لرحلات أطول بين المحطات.', price: 1800, xp: 350 },
  { id: 'shawarma_combo', name: 'كومبو شاورما بيج الملكي', desc: 'صاج مقرمش زيادة + ثوم + كرك نعناع يعطيك طاقة.', price: 150, xp: 180 },
  { id: 'gold_rims', name: 'جنوط ذهبية صحراوية', desc: 'جنوط فاخرة مصممة خصيصاً لشوارع الرياض.', price: 4500, xp: 650 },
  { id: 'vip_boulevard', name: 'بطاقة كبار الشخصيات لبوليفارد الرياض', desc: 'دخول فوري لأهم فعاليات المدينة.', price: 6000, xp: 900 },
  { id: 'najd_coffee', name: 'قهوة الدرعية الفاخرة', desc: 'علبة قهوة سعودية فاخرة لسواقة آخر الليل.', price: 350, xp: 240 },
  { id: 'xp_crate', name: 'صندوق المستكشف الفاخر', desc: 'ارتقِ بمستواك وزد شهرتك في الرياض.', price: 2500, xp: 1200 },
];

interface ShopModalProps {
  coins: number;
  ownedUpgrades: string[];
  onBuy: (id: string, price: number, label: string, xp: number) => void;
  onClose: () => void;
}

export function ShopModal({ coins, ownedUpgrades, onBuy, onClose }: ShopModalProps) {
  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-black/68 p-4">
      <div className="w-full max-w-[620px] max-h-[85vh] flex flex-col bg-[#070f1e] border border-[#d4a64a]/45 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">متجر الرياض</h2>
            <p className="text-xs text-slate-400">ترقيات وأغراض فاخرة وكومبوهات أكل</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d182d] border border-[#d4a64a]/40 text-xs font-mono-tech font-semibold text-[#f3cf7a]">
              <Coins className="w-3.5 h-3.5 text-[#d4a64a]" />${coins.toLocaleString()}
            </div>
            <button
              onClick={onClose}
              aria-label="إغلاق المتجر"
              className="w-9 h-9 rounded-xl bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 overflow-y-auto custom-scroll">
          {SHOP_ITEMS.map((item) => {
            const owned = ownedUpgrades.includes(item.id);
            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between p-4 rounded-xl border ${
                  owned ? 'bg-emerald-950/25 border-emerald-500/40' : 'bg-[#0d182d] border-white/10'
                }`}
              >
                <div>
                  <h3 className="font-display text-base font-bold text-white">{item.name}</h3>
                  <p className="text-xs text-slate-300/85 mt-1">{item.desc}</p>
                  <div className="text-[11px] font-mono-tech text-[#f3cf7a] mt-2">+{item.xp} نقطة خبرة</div>
                </div>
                <button
                  onClick={() => onBuy(item.id, item.price, item.name, item.xp)}
                  className={`mt-3 w-full py-2 rounded-lg font-display font-bold text-xs cursor-pointer transition ${
                    owned
                      ? 'bg-emerald-700/40 text-emerald-200 border border-emerald-500/40'
                      : 'bg-[#d4a64a] hover:bg-[#e5be67] text-[#070f1e]'
                  }`}
                >
                  {owned ? 'تم شراؤه' : `شراء · $${item.price.toLocaleString()}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ==================== CHARACTER STYLE / WARDROBE ==================== */
const OUTFITS: Array<{ id: CharacterOutfitId; name: string; color: string }> = [
  { id: 'crown_black', name: 'تيشيرت التاج', color: '#11151d' },
  { id: 'saudi_thobe', name: 'ثوب سعودي', color: '#f1f5f9' },
  { id: 'royal_navy', name: 'كحلي ملكي', color: '#1e3a5f' },
  { id: 'desert_sand', name: 'رملي صحراوي', color: '#c29b6c' },
  { id: 'emerald_ksa', name: 'أخضر زمردي', color: '#065f46' },
  { id: 'crimson_drift', name: 'أحمر قرمزي', color: '#7f1d1d' },
];

const HATS: Array<{ id: CharacterHatId; name: string }> = [
  { id: 'none', name: 'بدون قبعة' },
  { id: 'shemagh', name: 'شماغ أحمر' },
  { id: 'ghutra', name: 'غترة بيضاء' },
  { id: 'cap_black', name: 'كاب أسود' },
  { id: 'cap_gold', name: 'كاب ذهبي' },
  { id: 'bucket_hat', name: 'قبعة باكت' },
];

const HAIR_STYLES: Array<{ id: CharacterHairStyle; name: string }> = [
  { id: 'spiky', name: 'شائك' },
  { id: 'short', name: 'قصير' },
  { id: 'wavy', name: 'مموج' },
  { id: 'buzz', name: 'قصير جداً' },
];

const HAIR_COLORS = [
  { name: 'كستنائي', hex: '#452414' },
  { name: 'أسود فاحم', hex: '#141519' },
  { name: 'بني غامق', hex: '#2a1810' },
  { name: 'بني محمر', hex: '#7c2d12' },
  { name: 'رملي', hex: '#b48a54' },
  { name: 'فضي', hex: '#94a3b8' },
];

interface StyleModalProps {
  style: CharacterStyle;
  onChange: (partial: Partial<CharacterStyle>) => void;
  onClose: () => void;
}

export function StyleModal({ style, onChange, onClose }: StyleModalProps) {
  return (
    <div dir="rtl" className="fixed inset-0 z-50 pointer-events-none flex flex-col justify-between p-3 sm:p-5 px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
      {/* Top Bar */}
      <div className="pointer-events-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5 bg-[#070f1e]/92 border border-[#facc15]/50 rounded-xl px-3.5 py-2 shadow-xl">
          <Shirt className="w-5 h-5 text-[#facc15]" />
          <div>
            <h2 className="font-display text-lg font-bold text-white leading-none">الملابس والستايل</h2>
            <p className="text-[10px] text-slate-300 mt-0.5">اسحب الشاشة لتدوير الشخصية</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="px-4 py-2 rounded-xl bg-[#facc15] hover:bg-[#fde047] text-[#070f1e] font-display font-bold text-sm shadow-lg cursor-pointer"
        >
          تم
        </button>
      </div>

      {/* Bottom/Right Compact Customizer Deck so 3D Character stays clearly visible! */}
      <div className="pointer-events-auto self-start lg:self-start w-full lg:w-[340px] max-h-[48vh] lg:max-h-[76vh] overflow-y-auto custom-scroll bg-[#070f1e]/94 border border-[#facc15]/50 rounded-2xl p-3.5 shadow-2xl space-y-3">
        {/* Outfits */}
        <div>
          <div className="text-[10px] font-display font-bold uppercase tracking-wider text-[#facc15] mb-1.5">الملابس</div>
          <div className="grid grid-cols-3 lg:grid-cols-2 gap-1.5">
            {OUTFITS.map((o) => {
              const active = style.outfitId === o.id;
              return (
                <button
                  key={o.id}
                  onClick={() => onChange({ outfitId: o.id })}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs font-display font-semibold cursor-pointer transition ${
                    active
                      ? 'bg-[#facc15]/20 border-[#facc15] text-white'
                      : 'bg-[#0d182d] border-white/10 text-slate-300 hover:border-[#facc15]/50'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0" style={{ backgroundColor: o.color }} />
                  <span className="truncate">{o.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Headwear / Hats */}
        <div>
          <div className="text-[10px] font-display font-bold uppercase tracking-wider text-[#facc15] mb-1.5">غطاء الرأس</div>
          <div className="grid grid-cols-3 lg:grid-cols-2 gap-1.5">
            {HATS.map((h) => {
              const active = style.hatId === h.id;
              return (
                <button
                  key={h.id}
                  onClick={() => onChange({ hatId: h.id })}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-display font-semibold cursor-pointer transition truncate ${
                    active
                      ? 'bg-[#facc15] border-[#fef08a] text-[#070f1e]'
                      : 'bg-[#0d182d] border-white/10 text-slate-200 hover:border-[#facc15]/50'
                  }`}
                >
                  {h.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Hair Style */}
        <div>
          <div className="text-[10px] font-display font-bold uppercase tracking-wider text-[#facc15] mb-1.5">تسريحة الشعر</div>
          <div className="grid grid-cols-4 gap-1.5">
            {HAIR_STYLES.map((hs) => {
              const active = style.hairStyle === hs.id;
              return (
                <button
                  key={hs.id}
                  onClick={() => onChange({ hairStyle: hs.id })}
                  className={`px-2 py-1.5 rounded-xl border text-xs font-display font-semibold cursor-pointer transition ${
                    active
                      ? 'bg-[#facc15] border-[#fef08a] text-[#070f1e]'
                      : 'bg-[#0d182d] border-white/10 text-slate-200 hover:border-[#facc15]/50'
                  }`}
                >
                  {hs.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Hair Color */}
        <div>
          <div className="text-[10px] font-display font-bold uppercase tracking-wider text-[#facc15] mb-1.5">لون الشعر</div>
          <div className="flex items-center gap-2 flex-wrap">
            {HAIR_COLORS.map((hc) => {
              const active = style.hairColor.toLowerCase() === hc.hex.toLowerCase();
              return (
                <button
                  key={hc.hex}
                  title={hc.name}
                  onClick={() => onChange({ hairColor: hc.hex })}
                  className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                    active ? 'border-[#facc15] scale-110' : 'border-white/30 hover:scale-105'
                  }`}
                  style={{ backgroundColor: hc.hex }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

