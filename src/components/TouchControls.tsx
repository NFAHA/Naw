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
  const wheelStartXRef = useRef<number | null>(null);
  const wheelStartSteerRef = useRef(0);
  const wheelSteerRef = useRef(0);
  const wheelReturnRafRef = useRef<number | null>(null);
  const WHEEL_MAX_DEG = 105;
  const WHEEL_SLIDE_PX = 58;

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

  const applyWheelSteer = (raw: number) => {
    const clamped = Math.max(-1, Math.min(1, raw));
    const abs = Math.abs(clamped);
    // Tiny center deadzone + gentle response curve for effortless straight-line cruise & smooth corners
    const curved = abs < 0.04 ? 0 : Math.sign(clamped) * Math.pow((abs - 0.04) / 0.96, 1.15);
    wheelSteerRef.current = clamped;
    setWheelSteer(curved);
    setWheelAngle(curved * WHEEL_MAX_DEG);
    touchInput.steer = curved;
  };
  const onWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (wheelReturnRafRef.current) cancelAnimationFrame(wheelReturnRafRef.current);
    // Smooth horizontal sliding: no circular twisting required!
    wheelStartXRef.current = e.clientX;
    wheelStartSteerRef.current = wheelSteerRef.current * 0.4;
  };
  const onWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelStartXRef.current === null) return;
    e.stopPropagation();
    const dx = e.clientX - wheelStartXRef.current;
    applyWheelSteer(wheelStartSteerRef.current + dx / WHEEL_SLIDE_PX);
  };
  const onWheelUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    wheelStartXRef.current = null;
    // Smoothly spring back to center on release
    const step = () => {
      const cur = wheelSteerRef.current;
      if (Math.abs(cur) < 0.015) {
        applyWheelSteer(0);
        return;
      }
      applyWheelSteer(cur * 0.72);
      wheelReturnRafRef.current = requestAnimationFrame(step);
    };
    wheelReturnRafRef.current = requestAnimationFrame(step);
  };

  if (isDriving) {
    return (
      <div className="tc-root pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between pl-[max(0.85rem,env(safe-area-inset-left))] pr-[max(0.85rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {/* Bottom-Left: Sleek Circular Steering Buttons (or Smooth Slide Wheel) */}
        <div className="pointer-events-auto flex flex-col items-start gap-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={onHorn}
              aria-label="بوري"
              className="touch-control h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-[#091224]/88 border border-white/20 text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onToggleLights}
              aria-label="تشغيل أو إطفاء الأنوار"
              className={`touch-control h-8 w-8 sm:h-9 sm:w-9 rounded-full border flex items-center justify-center cursor-pointer active:scale-95 ${
                headlightsOn
                  ? 'bg-[#facc15]/90 border-[#fef08a] text-[#070f1e]'
                  : 'bg-[#091224]/88 border-white/20 text-slate-300'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
            </button>
          </div>

          {steeringStyle === 'wheel' ? (
            <div
              onPointerDown={onWheelDown}
              onPointerMove={onWheelMove}
              onPointerUp={onWheelUp}
              onPointerCancel={onWheelUp}
              role="slider"
              aria-label="دركسون ناعم — اسحب يمين أو يسار للتوجيه"
              aria-valuemin={-100}
              aria-valuemax={100}
              aria-valuenow={Math.round(wheelSteer * 100)}
              className="touch-control tc-wheel flex flex-col items-center gap-1.5 px-2 pt-1 pb-0.5 select-none"
            >
              <div
                style={{ transform: `translateX(${wheelSteer * 14}px)` }}
                className="relative w-[118px] h-[118px] sm:w-[132px] sm:h-[132px]"
              >
                <div
                  style={{ transform: `rotate(${wheelAngle}deg)` }}
                  className="absolute inset-0 rounded-full border-[11px] border-[#141d2e] ring-2 ring-[#facc15]/80 bg-[#081020]/60 shadow-[0_12px_30px_rgba(0,0,0,0.72)]"
                >
                  {/* Spokes */}
                  <div className="absolute left-1/2 top-1/2 h-[9px] w-[86%] -translate-x-1/2 -translate-y-1/2 rounded bg-[#141d2e]" />
                  <div className="absolute left-1/2 top-1/2 h-[46%] w-[9px] -translate-x-1/2 rounded-b bg-[#141d2e]" />
                  {/* Top-centre marker so rotation is unmistakable */}
                  <div className="absolute left-1/2 top-[-7px] h-4 w-2.5 -translate-x-1/2 rounded-full bg-[#facc15] shadow-[0_0_8px_rgba(250,204,21,0.7)]" />
                  {/* Grip marks */}
                  <div className="absolute left-[6%] top-[24%] h-2 w-2 rounded-full bg-white/35" />
                  <div className="absolute right-[6%] top-[24%] h-2 w-2 rounded-full bg-white/35" />
                  {/* Hub */}
                  <div className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#facc15] bg-[#0f1a2d]">
                    <CarFront className="w-5 h-5 text-[#facc15]" />
                  </div>
                </div>
              </div>
              {/* Subtle horizontal slide track so left/right steering feels instant & intuitive */}
              <div className="relative flex items-center justify-between w-[132px] sm:w-[148px] h-3.5 rounded-full bg-[#091224]/85 border border-white/25 px-1.5 shadow-md">
                <ChevronLeft className={`w-3 h-3 ${wheelSteer < -0.15 ? 'text-[#facc15]' : 'text-white/45'}`} />
                <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/30" />
                <div
                  style={{ left: `${50 + wheelSteer * 38}%` }}
                  className="absolute top-1/2 h-2.5 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#facc15] shadow-[0_0_8px_rgba(250,204,21,0.65)]"
                />
                <ChevronRight className={`w-3 h-3 ${wheelSteer > 0.15 ? 'text-[#facc15]' : 'text-white/45'}`} />
              </div>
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

        {/* Bottom-Right: Exit Pill above Ribbed Brake & Tall Accelerator Pedals */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <button
            onClick={onExitVehicle}
            className="touch-control h-8 sm:h-9 px-3.5 rounded-full bg-[#091224]/90 border-2 border-white/45 hover:border-[#facc15] text-white flex items-center gap-1.5 text-xs font-display font-bold cursor-pointer active:scale-95 shadow-lg"
          >
            <LogOut className="w-3.5 h-3.5 text-[#facc15]" />
            خروج
          </button>

          <div className="flex items-end gap-2.5">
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
              aria-label="فرامل أو رجوع"
              className="touch-control tc-brake w-[56px] h-[64px] sm:w-[66px] sm:h-[74px] rounded-xl bg-gradient-to-b from-[#2c3342]/92 to-[#141822]/96 border-2 border-white/55 active:border-rose-400 active:from-rose-700/80 flex flex-col items-center justify-between py-2 text-slate-200 shadow-[0_8px_24px_rgba(0,0,0,0.65)] cursor-pointer"
            >
              <span className="font-display text-[9px] font-bold tracking-wider opacity-85">فرامل</span>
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
              className="touch-control tc-gas w-[60px] h-[94px] sm:w-[70px] sm:h-[112px] rounded-xl bg-gradient-to-b from-[#2e384b]/95 to-[#121824]/96 border-2 border-[#facc15]/80 active:from-[#facc15] active:text-[#070f1e] flex flex-col items-center justify-between py-2.5 text-[#facc15] shadow-[0_10px_28px_rgba(0,0,0,0.7)] cursor-pointer"
            >
              <span className="font-display text-[10px] font-bold tracking-wider">بنزين</span>
              <div className="flex flex-col gap-2 w-9 sm:w-10">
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
