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
  const wheelCenterRef = useRef<{ x: number; y: number } | null>(null);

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

  const onWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    wheelCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateWheel(e.clientX, e.clientY);
  };
  const onWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!wheelCenterRef.current) return;
    e.stopPropagation();
    updateWheel(e.clientX, e.clientY);
  };
  const onWheelUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    wheelCenterRef.current = null;
    setWheelAngle(0);
    touchInput.steer = 0;
  };
  const updateWheel = (cx: number, cy: number) => {
    if (!wheelCenterRef.current) return;
    const dx = cx - wheelCenterRef.current.x;
    const clamped = Math.max(-72, Math.min(72, dx));
    const norm = clamped / 72;
    setWheelAngle(norm * 65);
    touchInput.steer = norm;
  };

  if (isDriving) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between pl-[max(0.85rem,env(safe-area-inset-left))] pr-[max(0.85rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {/* Bottom-Left: Sleek Circular Steering Buttons (or Wheel) */}
        <div className="pointer-events-auto flex flex-col items-start gap-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={onHorn}
              aria-label="Horn"
              className="touch-control h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-[#091224]/88 border border-white/20 text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onToggleLights}
              aria-label="Toggle Headlights"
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
              style={{ transform: `rotate(${wheelAngle}deg)` }}
              className="touch-control tc-wheel w-24 h-24 sm:w-32 sm:h-32 rounded-full border-[9px] border-[#1c283d] ring-2 ring-[#facc15]/65 bg-[#081020]/70 flex items-center justify-center relative shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
            >
              <div className="absolute inset-x-0 h-2.5 bg-[#1c283d]" />
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#0f1a2d] border-2 border-[#facc15] flex items-center justify-center">
                <CarFront className="w-3.5 h-3.5 text-[#facc15]" />
              </div>
              <div className="absolute top-0 w-2.5 h-2.5 rounded-full bg-[#facc15]" />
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
                aria-label="Steer Left"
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
                aria-label="Steer Right"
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
            Exit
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
              aria-label="Brake or Reverse"
              className="touch-control tc-brake w-[56px] h-[64px] sm:w-[66px] sm:h-[74px] rounded-xl bg-gradient-to-b from-[#2c3342]/92 to-[#141822]/96 border-2 border-white/55 active:border-rose-400 active:from-rose-700/80 flex flex-col items-center justify-between py-2 text-slate-200 shadow-[0_8px_24px_rgba(0,0,0,0.65)] cursor-pointer"
            >
              <span className="font-display text-[9px] font-bold tracking-wider opacity-85">BRK/R</span>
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
              aria-label="Gas Pedal"
              className="touch-control tc-gas w-[60px] h-[94px] sm:w-[70px] sm:h-[112px] rounded-xl bg-gradient-to-b from-[#2e384b]/95 to-[#121824]/96 border-2 border-[#facc15]/80 active:from-[#facc15] active:text-[#070f1e] flex flex-col items-center justify-between py-2.5 text-[#facc15] shadow-[0_10px_28px_rgba(0,0,0,0.7)] cursor-pointer"
            >
              <span className="font-display text-[10px] font-bold tracking-wider">GAS</span>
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
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between pl-[max(0.85rem,env(safe-area-inset-left))] pr-[max(0.85rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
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
          <span>Interact</span>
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
            aria-label="Sprint"
            className="touch-control tc-sprint w-[58px] h-[58px] sm:w-[70px] sm:h-[70px] rounded-full bg-slate-900/68 border-2 border-white/45 active:bg-white/25 text-white flex flex-col items-center justify-center shadow-[0_8px_22px_rgba(0,0,0,0.55)] cursor-pointer"
          >
            <Zap className="w-5 h-5 sm:w-6 sm:h-6" />
            <span className="text-[10px] font-display font-semibold leading-tight mt-0.5">Sprint</span>
          </button>

          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              touchInput.jump = true;
            }}
            aria-label="Jump"
            className="touch-control tc-jump w-[72px] h-[72px] sm:w-[86px] sm:h-[86px] rounded-full bg-slate-900/72 border-2 border-white/55 active:bg-white/30 text-white flex flex-col items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.6)] cursor-pointer"
          >
            <ArrowUp className="w-7 h-7 sm:w-8 sm:h-8" />
            <span className="text-[11px] font-display font-bold leading-tight">Jump</span>
          </button>
        </div>
      </div>
    </div>
  );
}
