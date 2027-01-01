import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CarFront,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Hand,
  Lightbulb,
  LogOut,
  Volume2,
  Zap,
} from 'lucide-react';
import { SteeringStyle, TouchInputState } from '../game/types';

interface TouchControlsProps {
  isDriving: boolean;
  steeringStyle: SteeringStyle;
  touchInput: TouchInputState;
  headlightsOn: boolean;
  hasInteractPrompt: boolean;
  interactLabel?: string;
  onExitVehicle: () => void;
  onInteract: () => void;
  onHorn: () => void;
  onToggleLights: () => void;
}

export function TouchControls({
  isDriving,
  steeringStyle,
  touchInput,
  headlightsOn,
  hasInteractPrompt,
  onExitVehicle,
  onInteract,
  onHorn,
  onToggleLights,
}: TouchControlsProps) {
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [wheelSteer, setWheelSteer] = useState(0);
  const wheelCenterRef = useRef<{ x: number; y: number } | null>(null);
  const wheelGrabAngleRef = useRef(0);
  const wheelLastAngleRef = useRef(0);
  const wheelStartAngleRef = useRef(0);
  const wheelAngleRef = useRef(0);
  const wheelReturnRafRef = useRef<number | null>(null);
  const WHEEL_FULL_LOCK_DEG = 170; // steer saturates here; wheel itself turns a full 360°+

  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };
  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOriginRef.current) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };
  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    joyOriginRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    touchInput.moveX = 0;
    touchInput.moveY = 0;
  };
  const updateJoy = (cx: number, cy: number) => {
    if (!joyOriginRef.current) return;
    const maxR = 46;
    let dx = cx - joyOriginRef.current.x;
    let dy = cy - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    touchInput.moveX = dx / maxR;
    touchInput.moveY = -dy / maxR;
  };

  const applyWheelAngle = (deg: number) => {
    const clamped = Math.max(-540, Math.min(540, deg)); // 1.5 turns each way, full 360 rotation
    wheelAngleRef.current = clamped;
    const raw = Math.max(-1, Math.min(1, clamped / WHEEL_FULL_LOCK_DEG));
    const abs = Math.abs(raw);
    const curved = abs < 0.03 ? 0 : Math.sign(raw) * Math.pow((abs - 0.03) / 0.97, 1.12);
    setWheelSteer(curved);
    setWheelAngle(clamped);
    touchInput.steer = curved;
  };
  const pointerAngle = (e: React.PointerEvent<HTMLDivElement>) => {
    const c = wheelCenterRef.current!;
    return Math.atan2(e.clientY - c.y, e.clientX - c.x) * 180 / Math.PI;
  };
  const onWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (wheelReturnRafRef.current) cancelAnimationFrame(wheelReturnRafRef.current);
    const r = e.currentTarget.getBoundingClientRect();
    wheelCenterRef.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    wheelGrabAngleRef.current = pointerAngle(e);
    wheelLastAngleRef.current = wheelGrabAngleRef.current;
    wheelStartAngleRef.current = wheelAngleRef.current;
  };
  const onWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!wheelCenterRef.current) return;
    e.stopPropagation();
    const c = wheelCenterRef.current;
    if (Math.hypot(e.clientX - c.x, e.clientY - c.y) < 16) return; // hub: angle unstable
    const now = pointerAngle(e);
    let delta = now - wheelLastAngleRef.current;
    while (delta > 180) delta -= 360;
    while (delta < -180) delta += 360;
    wheelLastAngleRef.current = now;
    applyWheelAngle(wheelAngleRef.current + delta); // accumulate: full 360° turns
  };
  const onWheelUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    wheelCenterRef.current = null;
    let vel = 0;
    const step = () => {
      const cur = wheelAngleRef.current;
      vel = vel * 0.78 - cur * 0.20; // spring to centre
      const next = cur + vel;
      if (Math.abs(next) < 0.6 && Math.abs(vel) < 0.6) { applyWheelAngle(0); return; }
      applyWheelAngle(next);
      wheelReturnRafRef.current = requestAnimationFrame(step);
    };
    wheelReturnRafRef.current = requestAnimationFrame(step);
  };

  if (isDriving) {
    return (
      <div className="tc-root pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between pl-[max(0.65rem,env(safe-area-inset-left))] pr-[max(0.65rem,env(safe-area-inset-right))] pb-[max(0.65rem,env(safe-area-inset-bottom))]">
        {/* Bottom-Left: Utility row (Horn / Lights / Camera) + Wheel or Steer Buttons */}
        <div className="pointer-events-auto flex flex-col items-start gap-1.5">
          <div className="flex items-center gap-1.5">
            <button
              onClick={onHorn}
              aria-label="بوري"
              className="touch-control tc-util h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-[#091224]/90 border border-white/25 text-slate-200 flex items-center justify-center cursor-pointer active:scale-95 shadow-md"
            >
              <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              onClick={onToggleLights}
              aria-label="تشغيل أو إطفاء الأنوار"
              className={`touch-control tc-util h-8 w-8 sm:h-9 sm:w-9 rounded-full border flex items-center justify-center cursor-pointer active:scale-95 shadow-md ${
                headlightsOn
                  ? 'bg-[#facc15]/95 border-[#fef08a] text-[#070f1e]'
                  : 'bg-[#091224]/90 border-white/25 text-slate-300'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>

          {steeringStyle === 'wheel' ? (
            <div
              onPointerDown={onWheelDown}
              onPointerMove={onWheelMove}
              onPointerUp={onWheelUp}
              onPointerCancel={onWheelUp}
              role="slider"
              aria-label="دركسون — لفّه بإصبعك للتوجيه"
              aria-valuemin={-100}
              aria-valuemax={100}
              aria-valuenow={Math.round(wheelSteer * 100)}
              className="touch-control tc-wheel-wrap flex flex-col items-center gap-1 select-none"
            >
              <div className="tc-wheel relative w-[150px] h-[150px] sm:w-[168px] sm:h-[168px]">
                <div
                  style={{ transform: `rotate(${wheelAngle}deg)` }}
                  className="absolute inset-0 rounded-full border-[12px] sm:border-[14px] border-[#141d2e] ring-2 ring-[#facc15]/80 bg-[#081020]/58 shadow-[0_10px_26px_rgba(0,0,0,0.68)]"
                >
                  {/* Spokes */}
                  <div className="absolute left-1/2 top-1/2 h-[8px] w-[86%] -translate-x-1/2 -translate-y-1/2 rounded bg-[#141d2e]" />
                  <div className="absolute left-1/2 top-1/2 h-[46%] w-[8px] -translate-x-1/2 rounded-b bg-[#141d2e]" />
                  {/* Top-centre marker so rotation is unmistakable */}
                  <div className="absolute left-1/2 top-[-6px] h-3.5 w-2 -translate-x-1/2 rounded-full bg-[#facc15] shadow-[0_0_8px_rgba(250,204,21,0.7)]" />
                  {/* Grip marks */}
                  <div className="absolute left-[6%] top-[24%] h-1.5 w-1.5 rounded-full bg-white/35" />
                  <div className="absolute right-[6%] top-[24%] h-1.5 w-1.5 rounded-full bg-white/35" />
                  {/* Hub */}
                  <div className="absolute left-1/2 top-1/2 flex h-9 w-9 sm:h-10 sm:w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#facc15] bg-[#0f1a2d]">
                    <CarFront className="w-4 h-4 sm:w-5 sm:h-5 text-[#facc15]" />
                  </div>
                </div>
              </div>
              <div className="text-[9px] font-display font-bold text-white/65 leading-none">دركسون</div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  touchInput.steer = -1;
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  if (touchInput.steer < 0) touchInput.steer = 0;
                }}
                onPointerLeave={() => {
                  if (touchInput.steer < 0) touchInput.steer = 0;
                }}
                onPointerCancel={() => (touchInput.steer = 0)}
                aria-label="انعطف يسار"
                className="touch-control tc-steer w-[58px] h-[58px] sm:w-[70px] sm:h-[70px] rounded-full bg-[#0b111e]/82 border-2 border-white/55 active:bg-[#facc15] active:text-[#070f1e] text-white flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.6)] cursor-pointer"
              >
                <ArrowLeft className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.5]" />
              </button>
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  touchInput.steer = 1;
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  if (touchInput.steer > 0) touchInput.steer = 0;
                }}
                onPointerLeave={() => {
                  if (touchInput.steer > 0) touchInput.steer = 0;
                }}
                onPointerCancel={() => (touchInput.steer = 0)}
                aria-label="انعطف يمين"
                className="touch-control tc-steer w-[58px] h-[58px] sm:w-[70px] sm:h-[70px] rounded-full bg-[#0b111e]/82 border-2 border-white/55 active:bg-[#facc15] active:text-[#070f1e] text-white flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.6)] cursor-pointer"
              >
                <ArrowRight className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.5]" />
              </button>
            </div>
          )}
        </div>

        {/* Bottom-Right: Exit Pill cleanly above uniform Brake/Reverse & Accelerator Pedals */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <button
            onClick={onExitVehicle}
            className="touch-control h-8 sm:h-9 px-3 rounded-full bg-[#091224]/92 border border-white/40 hover:border-[#facc15] text-white flex items-center gap-1.5 text-[11px] sm:text-xs font-display font-bold cursor-pointer active:scale-95 shadow-lg"
          >
            <LogOut className="w-3.5 h-3.5 text-[#facc15]" />
            خروج
          </button>

          <div className="flex items-center gap-2">
            <button onPointerDown={(e)=>{e.stopPropagation();touchInput.handbrake=true;}} onPointerUp={()=>touchInput.handbrake=false} onPointerLeave={()=>touchInput.handbrake=false} onPointerCancel={()=>touchInput.handbrake=false} aria-label="فرامل يد" className="touch-control h-11 px-3 rounded-full bg-[#091224]/92 border-2 border-white/45 text-white font-display font-black text-xs active:bg-white active:text-black shadow-lg">فرامل يد</button>
            <button onPointerDown={(e)=>{e.stopPropagation();touchInput.nitro=true;}} onPointerUp={()=>touchInput.nitro=false} onPointerLeave={()=>touchInput.nitro=false} onPointerCancel={()=>touchInput.nitro=false} aria-label="نيترو" className="touch-control h-11 px-4 rounded-full bg-cyan-500/90 border-2 border-cyan-200 text-white font-display font-black text-sm active:bg-cyan-300 active:text-black shadow-[0_0_18px_rgba(34,211,238,0.65)]">نيترو ⚡</button>
          </div>
          <div className="flex items-end gap-2">
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                touchInput.brake = true;
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                touchInput.brake = false;
              }}
              onPointerLeave={() => (touchInput.brake = false)}
              onPointerCancel={() => (touchInput.brake = false)}
              aria-label="فرامل أو رجوع للخلف"
              className="touch-control tc-brake w-[54px] h-[64px] sm:w-[64px] sm:h-[76px] rounded-xl bg-gradient-to-b from-[#2c3342]/92 to-[#141822]/96 border-2 border-white/50 active:border-rose-400 active:from-rose-700/85 flex flex-col items-center justify-between py-2 text-slate-100 shadow-[0_8px_22px_rgba(0,0,0,0.62)] cursor-pointer"
            >
              <span className="font-display text-[8.5px] sm:text-[9.5px] font-bold leading-none whitespace-nowrap">فرامل · R</span>
              <div className="flex flex-col gap-1.5 w-8 sm:w-9">
                <div className="h-1 bg-white/75 rounded" />
                <div className="h-1 bg-white/75 rounded" />
                <div className="h-1 bg-white/75 rounded" />
              </div>
            </button>

            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                touchInput.throttle = true;
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                touchInput.throttle = false;
              }}
              onPointerLeave={() => (touchInput.throttle = false)}
              onPointerCancel={() => (touchInput.throttle = false)}
              aria-label="دواسة البنزين"
              className="touch-control tc-gas w-[58px] h-[88px] sm:w-[68px] sm:h-[108px] rounded-xl bg-gradient-to-b from-[#2e384b]/95 to-[#121824]/96 border-2 border-[#facc15]/85 active:from-[#facc15] active:text-[#070f1e] flex flex-col items-center justify-between py-2 text-[#facc15] shadow-[0_10px_24px_rgba(0,0,0,0.68)] cursor-pointer"
            >
              <span className="font-display text-[9.5px] sm:text-[10.5px] font-bold leading-none">بنزين</span>
              <div className="flex flex-col gap-1.5 w-9 sm:w-10">
                <div className="h-1.5 bg-current opacity-85 rounded" />
                <div className="h-1.5 bg-current opacity-85 rounded" />
                <div className="h-1.5 bg-current opacity-85 rounded" />
                <div className="h-1.5 bg-current opacity-85 rounded" />
                <div className="h-1.5 bg-current opacity-85 rounded" />
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Walking mobile controls (responsive for both portrait AND horizontal landscape iPhone!)
  return (
    <div className="tc-root pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between pl-[max(0.85rem,env(safe-area-inset-left))] pr-[max(0.85rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {/* Bottom-Left: Translucent Circular Joystick */}
      <div
        onPointerDown={onJoyDown}
        onPointerMove={onJoyMove}
        onPointerUp={onJoyUp}
        onPointerCancel={onJoyUp}
        className="pointer-events-auto touch-control tc-joy relative w-[108px] h-[108px] sm:w-[130px] sm:h-[130px] rounded-full bg-slate-900/58 border-2 border-white/40 flex items-center justify-center shadow-[0_10px_30px_rgba(0,0,0,0.55)]"
      >
        <ChevronUp className="absolute top-2 w-4 h-4 text-white/55 pointer-events-none" />
        <ChevronDown className="absolute bottom-2 w-4 h-4 text-white/55 pointer-events-none" />
        <ChevronLeft className="absolute left-2 w-4 h-4 text-white/55 pointer-events-none" />
        <ChevronRight className="absolute right-2 w-4 h-4 text-white/55 pointer-events-none" />
        <div
          style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
          className="w-11 h-11 sm:w-13 sm:h-13 rounded-full bg-slate-200/35 border-2 border-white/55 shadow-inner"
        />
      </div>

      {/* Bottom-Right: Interact pill above Sprint & Jump circles */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        <button
          onClick={onInteract}
          className={`touch-control flex items-center gap-2 px-3.5 py-1.5 rounded-full border-2 shadow-[0_8px_24px_rgba(0,0,0,0.55)] font-display font-semibold text-xs sm:text-sm cursor-pointer active:scale-95 transition ${
            hasInteractPrompt
              ? 'bg-[#1a1f2e]/95 border-[#facc15] text-white'
              : 'bg-slate-900/68 border-white/40 text-slate-200'
          }`}
        >
          <span className="w-6 h-6 rounded-full bg-white/15 flex items-center justify-center">
            <Hand className="w-3.5 h-3.5 text-white" />
          </span>
          <span>تفاعل</span>
        </button>

        <div className="flex items-end gap-2.5">
          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              touchInput.sprint = true;
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              touchInput.sprint = false;
            }}
            onPointerLeave={() => (touchInput.sprint = false)}
            onPointerCancel={() => (touchInput.sprint = false)}
            aria-label="ركض"
            className="touch-control tc-sprint w-[58px] h-[58px] sm:w-[70px] sm:h-[70px] rounded-full bg-slate-900/68 border-2 border-white/45 active:bg-white/25 text-white flex flex-col items-center justify-center shadow-[0_8px_22px_rgba(0,0,0,0.55)] cursor-pointer"
          >
            <Zap className="w-5 h-5 sm:w-6 sm:h-6" />
            <span className="text-[10px] font-display font-semibold leading-tight mt-0.5">ركض</span>
          </button>

          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              touchInput.jump = true;
            }}
            aria-label="اقفز"
            className="touch-control tc-jump w-[72px] h-[72px] sm:w-[86px] sm:h-[86px] rounded-full bg-slate-900/72 border-2 border-white/55 active:bg-white/30 text-white flex flex-col items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.6)] cursor-pointer"
          >
            <ArrowUp className="w-7 h-7 sm:w-8 sm:h-8" />
            <span className="text-[11px] font-display font-bold leading-tight">اقفز</span>
          </button>
        </div>
      </div>
    </div>
  );
}
