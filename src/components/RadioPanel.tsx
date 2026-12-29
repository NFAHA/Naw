import { useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Power,
  Radio,
  Volume2,
  X,
} from 'lucide-react';
import { RADIO_STATIONS } from '../game/audio';
import { RadioState } from '../game/types';

interface RadioPanelProps {
  radio: RadioState;
  getSpectrum: (out: number[]) => void;
  onTogglePower: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSelectStation: (idx: number) => void;
  onVolumeChange: (v: number) => void;
  onClose: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function RadioPanel({
  radio,
  getSpectrum,
  onTogglePower,
  onTogglePlay,
  onNext,
  onPrev,
  onSelectStation,
  onVolumeChange,
  onClose,
}: RadioPanelProps) {
  const barsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const station = RADIO_STATIONS[radio.stationIndex];

  // Live audio frequency visualizer tied to real Web Audio AnalyserNode
  useEffect(() => {
    let raf = 0;
    const bars = new Array(20).fill(0);
    const draw = () => {
      const canvas = barsCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          getSpectrum(bars);
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);
          const count = 20;
          const gap = 3;
          const bw = (w - gap * (count - 1)) / count;
          for (let i = 0; i < count; i++) {
            const val = radio.poweredOn && radio.isPlaying ? Math.max(0.08, bars[i] ?? 0) : 0.05;
            const bh = Math.max(3, val * h);
            ctx.fillStyle = radio.poweredOn && radio.isPlaying ? station.accentColor : '#334155';
            ctx.fillRect(i * (bw + gap), h - bh, bw, bh);
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [getSpectrum, radio.poweredOn, radio.isPlaying, station.accentColor]);

  return (
    <div
      dir="rtl"
      className="fixed bottom-[218px] sm:bottom-28 left-1/2 -translate-x-1/2 w-[min(430px,92vw)] z-40 rounded-2xl bg-[#070f1e]/95 border border-[#d4a64a]/45 shadow-[0_20px_50px_rgba(0,0,0,0.7)] text-slate-100 overflow-hidden"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <Radio className="w-4 h-4 text-[#d4a64a] shrink-0" />
          <span className="font-display font-semibold tracking-wider text-sm uppercase text-[#d4a64a] whitespace-nowrap">
            راديو السيارة
          </span>
          <span className="text-xs text-slate-400 font-mono-tech whitespace-nowrap">
            {station.freqLabel}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onTogglePower}
            title={radio.poweredOn ? 'أطفئ الراديو' : 'شغّل الراديو'}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              radio.poweredOn
                ? 'bg-[#d4a64a] text-[#070f1e]'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Power className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            aria-label="إغلاق الراديو"
            className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-800/80 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active Station Display + Live Equalizer */}
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
              <span>{station.genre}</span>
              <span aria-hidden="true">·</span>
              <span>{station.scale}</span>
            </div>
            <h3 className="font-display text-xl font-bold text-white truncate mt-0.5">
              {radio.poweredOn ? station.name : 'الراديو مطفأ'}
            </h3>
            <p className="text-xs text-slate-300/85 mt-1 line-clamp-2">
              {station.description}
            </p>
          </div>
          <div className="text-left shrink-0">
            <div className="font-mono-tech text-xs text-[#d4a64a]">
              {formatTime(radio.trackElapsed)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 font-mono-tech">
              {station.bpm} نبضة/دقيقة
            </div>
          </div>
        </div>

        {/* Live frequency bars */}
        <canvas
          ref={barsCanvasRef}
          width={380}
          height={34}
          className="w-full h-[34px] mt-3 rounded-md bg-black/35 px-1"
        />

        {/* Transport controls */}
        <div className="flex items-center justify-center gap-4 mt-3">
          <button
            onClick={onPrev}
            aria-label="المحطة السابقة"
            className="w-11 h-11 rounded-full bg-slate-800/90 hover:bg-slate-700 border border-white/10 flex items-center justify-center text-white cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <button
            onClick={onTogglePlay}
            aria-label={radio.isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            className="w-14 h-14 rounded-full bg-[#d4a64a] hover:bg-[#e2b95f] text-[#070f1e] flex items-center justify-center shadow-[0_6px_20px_rgba(212,166,74,0.4)] cursor-pointer"
          >
            {radio.poweredOn && radio.isPlaying ? (
              <Pause className="w-6 h-6 fill-current" />
            ) : (
              <Play className="w-6 h-6 fill-current ml-0.5" />
            )}
          </button>
          <button
            onClick={onNext}
            aria-label="المحطة التالية"
            className="w-11 h-11 rounded-full bg-slate-800/90 hover:bg-slate-700 border border-white/10 flex items-center justify-center text-white cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        {/* Volume Slider */}
        <div className="flex items-center gap-3 mt-3.5 px-1">
          <Volume2 className="w-4 h-4 text-[#d4a64a] shrink-0" />
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={radio.volume}
            onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
            className="gold-slider flex-1"
            aria-label="مستوى صوت الراديو"
          />
          <span className="font-mono-tech text-xs text-slate-300 w-9 text-right">
            {Math.round(radio.volume * 100)}%
          </span>
        </div>
      </div>

      {/* Station Presets Grid */}
      <div className="grid grid-cols-2 gap-1.5 px-3 pb-3 pt-1 max-h-[146px] overflow-y-auto custom-scroll border-t border-white/10">
        {RADIO_STATIONS.map((st, idx) => {
          const active = idx === radio.stationIndex && radio.poweredOn;
          return (
            <button
              key={st.id}
              onClick={() => onSelectStation(idx)}
              className={`text-right px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#d4a64a]/18 border-[#d4a64a] text-white'
                  : 'bg-slate-900/75 border-white/5 text-slate-300 hover:bg-slate-800/90'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-xs font-semibold truncate">{st.name}</span>
                <span className="font-mono-tech text-[10px] text-[#d4a64a] shrink-0">{st.freqLabel.replace(' FM', '')}</span>
              </div>
              <div className="text-[10px] text-slate-400 truncate mt-0.5">{st.genre}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
