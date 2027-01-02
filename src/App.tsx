/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Camera,
  CarFront,
  ClipboardList,
  Coins,
  Crosshair,
  Crown,
  MapPin,
  Menu,
  Eye,
  Moon,
  Pause,
  Plane,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Heart,
  LogOut,
  Save,
  Settings,
  ShieldAlert,
  Shirt,
  ShoppingCart,
  Star,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MiniMap } from './components/MiniMap';

// Version stamp shown in the menu footer so Le can confirm he is on the
// latest build (Safari sometimes serves a cached older copy).
export const GAME_VERSION = 'الإصدار ٣٠٫٠ — مدينة أكبر: قصة وشغل وتوصيل';
import {
  CityMapModal,
  GarageModal,
  MissionsModal,
  SettingsModal,
  ShopModal,
  StyleModal,
} from './components/Modals';
import { RadioPanel } from './components/RadioPanel';
import { TouchControls } from './components/TouchControls';
import { RADIO_STATIONS } from './game/audio';
import { GameEngine } from './game/GameEngine';
import { CITIES, CITY_ORDER } from './game/otherCities';
import { countVisit, reportVisitorName } from './game/visitors';
import { HudSnapshot, TimeMode } from './game/types';
import { loadSavedUsername, persistUsername } from './game/storage';

function ApexLogo() {
  return (
    <div className="hud-logo flex items-center gap-2 select-none">
      {/* Gleaming Gold Crown Crest */}
      <svg width="38" height="32" viewBox="0 0 40 34" className="shrink-0 drop-shadow-[0_3px_8px_rgba(0,0,0,0.85)]">
        <defs>
          <linearGradient id="apexCrownGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
        </defs>
        <path
          d="M5 25 L3 10 L13 17 L20 4 L27 17 L37 10 L35 25 Z"
          fill="url(#apexCrownGrad)"
          stroke="#78350f"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect x="6" y="26.5" width="28" height="4.5" rx="2" fill="url(#apexCrownGrad)" stroke="#78350f" strokeWidth="1.5" />
        <circle cx="3" cy="9" r="2.2" fill="#fef08a" />
        <circle cx="20" cy="3.5" r="2.5" fill="#fef08a" />
        <circle cx="37" cy="9" r="2.2" fill="#fef08a" />
      </svg>
      <div className="leading-[0.86]">
        <div
          className="hud-logo-a font-display font-bold text-[15px] sm:text-2xl tracking-tight text-white whitespace-nowrap"
          style={{ textShadow: '0 2px 0 #091224, 0 4px 12px rgba(0,0,0,0.9)' }}
        >
          OLD GAME
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className="hud-logo-b font-display font-bold text-base sm:text-[26px] tracking-tight text-[#facc15] whitespace-nowrap"
            style={{ textShadow: '0 2px 0 #451a03, 0 4px 12px rgba(0,0,0,0.9)' }}
          >
            اللعبة القديمة
          </span>
        </div>
      </div>
    </div>
  );
}

// The username is kept in the progress save and mirrored to the key the
// multiplayer client and visitor-name reporter use, so the name typed
// here is the online name above the player's head and (on the GitHub
// Pages build) the private visitor name Le is told about.
function cleanUsername(raw: string): string {
  return raw
    .replace(/[<>&"'`\\]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 16);
}

function savedUsername(): string {
  // Either stored copy counts: the standalone key or the username kept
  // inside the progress save (survives if one copy is cleared).
  return cleanUsername(loadSavedUsername());
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [showOnline, setShowOnline] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [jailMsg, setJailMsg] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [copied, setCopied] = useState('');
  const [botVoiceMuted, setBotVoiceMuted] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  // Username gate: nobody enters the game (or online) without a name.
  // A name already saved on this device skips the prompt next time.
  const [needsUsername, setNeedsUsername] = useState(() => savedUsername().length < 2);
  const [usernameInput, setUsernameInput] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const [initError, setInitError] = useState<string | null>(null);
  const [initRetry, setInitRetry] = useState(0);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [radioToast, setRadioToast] = useState('');
  const [chatInput, setChatInput] = useState('');
  const prevStationRef = useRef<number | null>(null);
  const justSubmittedUsernameRef = useRef(false);

  const submitUsername = () => {
    const name = cleanUsername(usernameInput);
    if (name.length < 2) {
      setUsernameError('اكتب اسم مستخدم من حرفين على الأقل');
      return;
    }
    // Writes the name into the progress save + the standalone key.
    persistUsername(name);
    setUsernameError('');
    justSubmittedUsernameRef.current = true;
    setNeedsUsername(false);
    // If the engine somehow already exists, apply the name to it too.
    engineRef.current?.setPlayerName(name);
  };

  useEffect(() => {
    // Do not start the engine / online / visitor counting until a
    // username exists, so the typed name is used from the first moment.
    if (needsUsername || !mountRef.current) return;
    setInitError(null);
    let engine: GameEngine | null = null;
    try {
      engine = new GameEngine(mountRef.current, (nextSnap) => {
        setSnap(nextSnap);
      });
      engineRef.current = engine;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تشغيل محرك الرسومات ثلاثية الأبعاد (WebGL).';
      setInitError(msg);
      return;
    }
    // Disclosed visitor counting/name alert for Le (privacy note on the
    // username gate + menu). Starts only AFTER player interaction —
    // submitting the username, or the first tap/key for returning
    // players — never silently on page load (PlayDrop review rule).
    let reported = false;
    const reportOnce = () => {
      if (reported) return;
      reported = true;
      void countVisit().catch(() => {});
      reportVisitorName();
    };
    if (justSubmittedUsernameRef.current) {
      reportOnce();
    } else {
      window.addEventListener('pointerdown', reportOnce, { once: true });
      window.addEventListener('keydown', reportOnce, { once: true });
    }
    return () => {
      window.removeEventListener('pointerdown', reportOnce);
      window.removeEventListener('keydown', reportOnce);
      engine?.dispose();
      engineRef.current = null;
    };
  }, [needsUsername, initRetry]);

  const engine = engineRef.current;
  const save = engine?.getSaveData();

  const cycleTimeQuick = () => {
    if (!engine || !snap) return;
    const order: TimeMode[] = ['night', 'sunset', 'day', 'auto'];
    const next = order[(order.indexOf(snap.timeMode) + 1) % order.length];
    engine.setTimeMode(next);
  };

  const activeStation = snap ? RADIO_STATIONS[snap.radio.stationIndex] : RADIO_STATIONS[0];
  const xpPct = snap ? Math.min(100, Math.round((snap.xp / Math.max(1, snap.xpNextLevel)) * 100)) : 40;
  const hudVisible = save?.settings.showHud !== false;

  // Radio: brief toast only when the station changes (no permanent radio card)
  useEffect(() => {
    if (!snap?.isDriving) { prevStationRef.current = snap?.radio.stationIndex ?? null; return; }
    const idx = snap.radio.stationIndex;
    if (prevStationRef.current !== null && prevStationRef.current !== idx && snap.radio.poweredOn) {
      const st = RADIO_STATIONS[idx];
      setRadioToast(`📻 ${st.freqLabel} · ${st.name}`);
      const t = window.setTimeout(() => setRadioToast(''), 2600);
      prevStationRef.current = idx;
      return () => window.clearTimeout(t);
    }
    prevStationRef.current = idx;
  }, [snap?.radio.stationIndex, snap?.isDriving, snap?.radio.poweredOn]);

  const lookPointerRef = useRef<number | null>(null);
  const onLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerRef.current !== null) return;
    lookPointerRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    engine?.onLookStart(e.clientX, e.clientY);
  };
  const onLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerRef.current !== e.pointerId) return;
    engine?.onLookMove(e.clientX, e.clientY);
  };
  const onLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerRef.current !== e.pointerId) return;
    lookPointerRef.current = null;
    engine?.onLookEnd();
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#060b14]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="w-full h-full touch-control" />
      {/* Camera-look drag surface: empty-screen swipe rotates the camera
          (on foot + driving). Sits above canvas, below HUD/buttons, so
          joystick and buttons keep their own touches. */}
      <div
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        className="fixed inset-0 z-10 touch-none"
        aria-hidden="true"
      />

      {/* ==================== USERNAME GATE (before entering the game) ==================== */}
      {needsUsername && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-gradient-to-b from-[#050a18] via-[#0a1428] to-[#050a18] p-4"
        >
          <div className="w-full max-w-[380px] bg-[#070f1e]/96 border-2 border-[#facc15]/60 rounded-3xl p-6 shadow-2xl text-center">
            <div className="flex justify-center mb-3">
              <ApexLogo />
            </div>
            <div className="text-5xl mb-2" aria-hidden="true">👤</div>
            <h1 className="font-display text-2xl font-black text-white">اكتب اسم المستخدم</h1>
            <p className="text-slate-300 text-sm font-semibold mt-2 leading-relaxed">
              هذا اسمك اللي بيظهر فوق راسك للاعبين، زي فورتنايت. اكتبه عشان تدخل اللعبة.
            </p>
            <label htmlFor="apex-username" className="block text-right text-sm font-black text-[#facc15] mt-5 mb-1.5">
              اسم المستخدم
            </label>
            <input
              id="apex-username"
              value={usernameInput}
              onChange={(e) => {
                setUsernameInput(e.target.value.slice(0, 16));
                setUsernameError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitUsername();
              }}
              maxLength={16}
              autoFocus
              autoComplete="username"
              placeholder="مثال: لي"
              className="w-full bg-[#0e1b33] border-2 border-white/25 rounded-2xl px-4 py-3.5 text-white text-center font-display font-black text-xl outline-none focus:border-[#facc15] placeholder:text-slate-500 placeholder:text-base"
            />
            {usernameError && (
              <div className="text-red-400 text-sm font-bold mt-2">{usernameError}</div>
            )}
            <button
              onClick={submitUsername}
              disabled={cleanUsername(usernameInput).length < 2}
              className="mt-4 w-full py-4 rounded-2xl bg-[#facc15] hover:bg-[#fde047] disabled:opacity-40 disabled:cursor-not-allowed text-[#070f1e] font-display font-black text-xl shadow-[0_12px_32px_rgba(250,204,21,0.35)] cursor-pointer active:scale-[0.98] transition"
            >
              دخول اللعبة ▶
            </button>
            <div className="text-[11px] text-slate-400 mt-3">
              ينحفظ بجهازك، وما بنسألك عنه مرة ثانية. تقدر تغيّره بعدين من «أونلاين».
              <br />
              خصوصية: اسم المستخدم اللي تكتبه وعدد مرات الدخول توصل لصاحب اللعبة عشان يعرف مين دخل. ما نرسل موقعك ولا أي معلومة ثانية.
            </div>
            <div className="text-[11px] font-display font-semibold text-white/50 mt-2">{GAME_VERSION}</div>
          </div>
        </div>
      )}

      {/* ==================== LOADING OVERLAY (Prevents blank black screen) ==================== */}
      {!needsUsername && !snap && !initError && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[55] flex flex-col items-center justify-center bg-gradient-to-b from-[#050a18] via-[#0a1428] to-[#050a18] p-6 text-center"
        >
          <ApexLogo />
          <div className="mt-6 w-12 h-12 rounded-full border-4 border-[#facc15]/25 border-t-[#facc15] animate-spin" />
          <p className="mt-4 font-display font-bold text-white text-lg">جاري تحميل المدينة والسيارات…</p>
          <p className="mt-1 text-slate-400 text-xs">يتم تجهيز الرياض وجدة ودبي والكويت</p>
        </div>
      )}

      {/* ==================== ENGINE INIT ERROR CARD (No silent freeze) ==================== */}
      {!needsUsername && initError && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[65] flex items-center justify-center bg-[#050a18]/95 p-6 text-center"
        >
          <div className="w-full max-w-[380px] bg-[#091224] border-2 border-red-500/60 rounded-3xl p-6 shadow-2xl">
            <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
            <h2 className="font-display text-xl font-black text-white">تعذر بدء تشغيل اللعبة</h2>
            <p className="text-slate-300 text-xs mt-2 leading-relaxed">{initError}</p>
            <button
              onClick={() => {
                setSnap(null);
                setInitError(null);
                setInitRetry((c) => c + 1);
              }}
              className="mt-5 w-full py-3 rounded-2xl bg-[#facc15] hover:bg-[#fde047] text-[#070f1e] font-display font-black text-base cursor-pointer"
            >
              إعادة المحاولة 🔄
            </button>
          </div>
        </div>
      )}

      {/* ==================== MAIN MENU (Floating Cleanly Over Live Boulevard Shot!) ==================== */}
      {snap?.screen === 'menu' && (
        <div className="hud-mainmenu pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-5 sm:p-8 bg-gradient-to-t from-[#050a18]/75 via-transparent to-[#050a18]/35">
          <div className="flex items-start justify-between">
            <ApexLogo />
            <div className="flex items-center gap-2 bg-[#0b1222]/88 border border-white/25 rounded-full px-3.5 py-1.5 font-mono-tech text-sm font-bold text-white shadow-xl">
              <Banknote className="w-4 h-4 text-emerald-400" />
              ${snap.coins.toLocaleString()}
            </div>
          </div>

          <div className="pointer-events-auto flex flex-col items-center sm:items-start gap-3 mb-4">
            <button
              onClick={() => {
                setShowExitConfirm(false);
                engine?.startGame();
              }}
              className="w-full max-w-[290px] py-3.5 px-6 rounded-2xl bg-[#facc15] hover:bg-[#fde047] active:scale-[0.98] text-[#0b1222] font-display font-black text-xl tracking-wide flex items-center justify-center gap-2.5 shadow-[0_12px_32px_rgba(250,204,21,0.45)] cursor-pointer transition"
            >
              <Play className="w-5 h-5 fill-current" />
              العب · PLAY
            </button>

            {/* Primary Menu Actions: GARAGE, MAP, SETTINGS, EXIT */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full max-w-[290px] sm:max-w-none justify-center sm:justify-start">
              <button
                onClick={() => engine?.setScreen('garage')}
                className="px-4 py-2.5 rounded-xl bg-[#091224]/92 hover:bg-[#142342] border border-white/25 text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
              >
                <CarFront className="w-4 h-4 text-[#facc15]" />
                القراج · GARAGE
              </button>
              <button
                onClick={() => engine?.setScreen('map')}
                className="px-4 py-2.5 rounded-xl bg-[#091224]/92 hover:bg-[#142342] border border-white/25 text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
              >
                <MapPin className="w-4 h-4 text-[#facc15]" />
                الخريطة · MAP
              </button>
              <button
                onClick={() => engine?.setScreen('settings')}
                className="px-4 py-2.5 rounded-xl bg-[#091224]/92 hover:bg-[#142342] border border-white/25 text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
              >
                <Settings className="w-4 h-4 text-[#facc15]" />
                الإعدادات · SETTINGS
              </button>
              <button
                onClick={() => setShowExitConfirm(true)}
                className="px-4 py-2.5 rounded-xl bg-[#2a0a0e]/85 hover:bg-[#3f1016] border border-red-400/40 text-red-100 font-display font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-red-300" />
                خروج · EXIT
              </button>
            </div>

            {/* Extra Existing Features */}
            <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
              {[
                { label: 'اللبس', icon: Shirt, screen: 'style' as const },
                { label: 'المهام', icon: ClipboardList, screen: 'missions' as const },
                { label: 'المتجر', icon: ShoppingCart, screen: 'shop' as const },
              ].map((item) => (
                <button
                  key={item.label}
                  onClick={() => engine?.setScreen(item.screen)}
                  className="px-3.5 py-2 rounded-xl bg-[#091224]/82 hover:bg-[#142342] border border-white/15 text-white font-display font-semibold text-xs flex items-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <item.icon className="w-3.5 h-3.5 text-[#facc15]" />
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
              <div className="text-[11px] font-display font-semibold text-white/70 bg-[#091224]/70 border border-white/15 rounded-full px-3 py-1">
                {GAME_VERSION}
              </div>
              <div className="text-[11px] font-semibold text-white/60 bg-[#091224]/70 border border-white/15 rounded-full px-3 py-1">
                خصوصية: اسم المستخدم وعدد مرات الدخول توصل لصاحب اللعبة لتنبيه الدخول
              </div>
            </div>
          </div>

          {showExitConfirm && (
            <div dir="rtl" className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <div className="w-full max-w-[330px] bg-[#070f1e] border border-white/25 rounded-3xl p-6 text-center shadow-2xl">
                <h3 className="font-display text-xl font-black text-white">الخروج من الجلسة</h3>
                <p className="text-slate-300 text-xs mt-2">تم حفظ تقدمك تلقائياً على جهازك. وش تبي تسوي؟</p>
                <div className="flex flex-col gap-2.5 mt-5">
                  <button
                    onClick={() => {
                      engine?.saveNow();
                      setShowExitConfirm(false);
                      engine?.startGame();
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#facc15] text-[#070f1e] font-display font-black cursor-pointer"
                  >
                    رجوع للعب
                  </button>
                  <button
                    onClick={() => {
                      engine?.saveNow();
                      setShowExitConfirm(false);
                      setNeedsUsername(true);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#0e1b33] border border-white/15 text-white font-display font-bold cursor-pointer"
                  >
                    تغيير اسم المستخدم
                  </button>
                  <button
                    onClick={() => setShowExitConfirm(false)}
                    className="w-full py-2 rounded-xl bg-transparent border border-white/15 text-slate-300 font-display text-xs cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== ACTIVE GAMEPLAY HUD (Matching Reference + Landscape iPhone Support!) ==================== */}
      {snap?.screen === 'playing' && (
        <>
          {/* ===== GTA-minimal HUD: one compact status card + one menu button ===== */}
          {hudVisible && (
          <>
          <div className="hud-left pointer-events-none fixed top-0 left-0 z-20 p-2.5 sm:p-4 pl-[max(0.65rem,env(safe-area-inset-left))] pt-[max(0.5rem,env(safe-area-inset-top))] flex flex-col items-start gap-1.5">
            {/* Money + level + name + weather + health + fines in ONE compact card */}
            <div className="hud-status pointer-events-auto bg-[#0a101d]/82 border border-white/15 rounded-xl px-2.5 py-1.5 shadow-lg w-[144px] sm:w-[164px]">
              <div className="flex items-center justify-between gap-1 text-[10px] font-display font-bold text-slate-200 border-b border-white/10 pb-0.5 mb-1">
                <span className="truncate max-w-[82px]" title={snap.playerName}>{snap.playerName}</span>
                <span className="text-[9px] text-sky-300 shrink-0 whitespace-nowrap">{snap.weatherLabel}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 font-display font-bold text-[13px] sm:text-sm text-[#fde047] font-mono-tech">
                  <Banknote className="w-3.5 h-3.5 text-emerald-400" />
                  ${snap.coins.toLocaleString()}
                </span>
                <span className="flex items-center gap-0.5 text-[11px] font-display font-bold text-white">
                  <Star className="w-3.5 h-3.5 fill-[#facc15] text-[#f59e0b]" />
                  {snap.level}
                </span>
              </div>
              <div className="h-1 bg-slate-800 rounded-full overflow-hidden mt-1" title={`المستوى ${snap.level}`}>
                <div className="h-full bg-gradient-to-r from-[#f59e0b] to-[#fde047]" style={{ width: `${xpPct}%` }} />
              </div>
              <div className="flex items-center gap-1.5 mt-1.5">
                <Heart className={`w-3.5 h-3.5 shrink-0 ${snap.playerHp > 35 ? 'fill-red-500 text-red-400' : 'fill-red-700 text-red-300 animate-pulse'}`} />
                <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${snap.playerHp > 35 ? 'bg-gradient-to-r from-red-600 to-red-400' : 'bg-red-500'}`}
                    style={{ width: `${Math.max(0, Math.min(100, snap.playerHp))}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono-tech text-white/90">{snap.playerHp}</span>
              </div>
              {snap.vehicleDamage > 0 && (
                <div className="flex items-center gap-1.5 mt-1 text-[10px] font-display font-bold text-orange-200">
                  <span aria-hidden="true">🔧</span>
                  <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${snap.vehicleDamage > 65 ? 'bg-red-500' : 'bg-gradient-to-r from-orange-600 to-amber-400'}`}
                      style={{ width: `${Math.max(0, Math.min(100, snap.vehicleDamage))}%` }}
                    />
                  </div>
                  <span className="font-mono-tech">{snap.vehicleDamage}%</span>
                </div>
              )}
              {snap.trafficFines > 0 && (
                <div className="mt-1 px-1.5 py-0.5 rounded-md bg-red-950/90 border border-red-500/50 text-[10px] font-display font-bold text-red-200 flex items-center justify-between">
                  <span>مخالفات</span>
                  <span className="font-mono-tech">${snap.trafficFines.toLocaleString()}</span>
                </div>
              )}
            </div>

            {/* ONE menu button instead of the 8-icon column */}
            <button
              onClick={() => setShowMenu((v) => !v)}
              aria-label="القائمة"
              className={`hud-menubtn pointer-events-auto flex items-center gap-1.5 px-3 py-2 rounded-xl border shadow-lg cursor-pointer transition active:scale-95 font-display font-bold text-xs ${
                showMenu ? 'bg-[#facc15] text-[#0a101d] border-[#fef08a]' : 'bg-[#0a101d]/85 text-white border-white/20'
              }`}
            >
              <Menu className="w-4 h-4" />
              القائمة
            </button>

            {showMenu && (
              <div className="hud-menu-panel pointer-events-auto grid grid-cols-3 gap-1.5 bg-[#070f1e]/94 border border-white/20 rounded-2xl p-2 shadow-2xl w-[228px]">
                {[
                  { label: 'القراج', icon: CarFront, onClick: () => { setShowMenu(false); engine?.setScreen('garage'); } },
                  { label: 'اللبس', icon: Shirt, onClick: () => { setShowMenu(false); engine?.setScreen('style'); } },
                  { label: 'المهام', icon: ClipboardList, onClick: () => { setShowMenu(false); engine?.setScreen('missions'); } },
                  { label: 'المتجر', icon: ShoppingCart, onClick: () => { setShowMenu(false); engine?.setScreen('shop'); } },
                  { label: 'الخريطة', icon: MapPin, onClick: () => { setShowMenu(false); engine?.setScreen('map'); } },
                  { label: 'الإعدادات', icon: Settings, onClick: () => { setShowMenu(false); engine?.setScreen('settings'); } },
                  { label: 'استدعي سيارتي', icon: CarFront, onClick: () => { setShowMenu(false); engine?.summonCar(); } },
                  { label: 'بيتي 🏡', icon: MapPin, onClick: () => { setShowMenu(false); engine?.setCustomWaypoint({ id: 'home', name: snap.ownedHouse ? 'بيتك 🏡' : 'بيت حي البحيرة 🏠', x: 600, z: 436.5, kind: 'custom' }); } },
                  { label: 'المطار ✈️', icon: Plane, onClick: () => { setShowMenu(false); engine?.setWaypointToAirport(); } },
                  { label: 'حفظ', icon: Save, onClick: () => { setShowMenu(false); engine?.saveNow(); } },
                  { label: 'ريسباون', icon: RotateCcw, onClick: () => { setShowMenu(false); engine?.respawnPlayer(); } },
                  { label: snap.timeMode === 'night' ? 'الليل' : snap.timeMode === 'sunset' ? 'الغروب' : snap.timeMode === 'day' ? 'النهار' : 'تلقائي', icon: snap.timeMode === 'night' ? Moon : snap.timeMode === 'sunset' ? Sunset : Sun, onClick: cycleTimeQuick },
                  { label: 'الكاميرا', icon: Camera, onClick: () => engine?.cycleCameraMode() },
                  { label: 'توسيط', icon: Crosshair, onClick: () => { setShowMenu(false); engine?.recenterCamera(); } },
                  { label: botVoiceMuted ? 'البوتات 🔇' : 'البوتات 🔊', icon: botVoiceMuted ? VolumeX : Volume2, onClick: () => { const n = !botVoiceMuted; setBotVoiceMuted(n); engine?.setBotVoiceMuted(n); } },
                  { label: 'إيقاف', icon: Pause, onClick: () => { setShowMenu(false); engine?.setScreen('paused'); } },
                  { label: 'للقائمة', icon: LogOut, onClick: () => { setShowMenu(false); engine?.setScreen('menu'); } },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    onClick={btn.onClick}
                    className="flex flex-col items-center gap-1 py-2.5 rounded-xl bg-[#0e1b33] hover:bg-[#16223b] border border-white/10 text-white cursor-pointer transition active:scale-95"
                  >
                    <btn.icon className="w-5 h-5 text-[#facc15]" />
                    <span className="font-display font-semibold text-[11px] leading-none">{btn.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* TOP-RIGHT: minimap + small wanted stars + one-line mission */}
          <div className="hud-right pointer-events-none fixed top-0 right-0 z-20 p-2.5 sm:p-4 pr-[max(0.65rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))] flex flex-col items-end gap-1.5">
            <div className="pointer-events-auto">
              <MiniMap snap={snap} onClick={() => engine?.setScreen('map')} />
            </div>

            {snap.wantedLevel > 0 && (
              <div className="hud-wanted bg-[#2a0a0e]/88 border border-red-500/70 rounded-full px-2.5 py-1 shadow-lg flex items-center gap-1.5" aria-label={`نجوم الشرطة ${snap.wantedLevel}`}>
                <span className="text-[12px] leading-none tracking-[1px]">
                  {'⭐'.repeat(snap.wantedLevel)}
                  <span className="opacity-30">{'⭐'.repeat(5 - snap.wantedLevel)}</span>
                </span>
                {snap.wantedTimer > 0 && (
                  <span className="text-[10px] font-display text-red-200">تنقص بعد {snap.wantedTimer}</span>
                )}
              </div>
            )}

            {snap.activeMission && (
              <button
                dir="rtl"
                onClick={() => engine?.setScreen('missions')}
                className="hud-mission pointer-events-auto max-w-[220px] sm:max-w-[280px] bg-gradient-to-l from-[#1a1405]/92 via-[#0a101d]/90 to-[#0a101d]/85 backdrop-blur-md border border-[#facc15]/60 rounded-2xl px-3 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(250,204,21,0.35)] cursor-pointer flex flex-wrap items-center gap-1.5 text-[10.5px] font-display font-bold text-white text-right"
              >
                <span aria-hidden="true" className="shrink-0">🎯</span>
                {snap.activeMission.chapter && (
                  <span className="w-full text-[9px] font-bold tracking-wide text-[#facc15]/90">{snap.activeMission.chapter}</span>
                )}
                <span className="min-w-0 leading-tight">{snap.activeMission.title}</span>
                <span className="font-mono-tech text-slate-300 shrink-0 text-[10px]">{snap.activeMissionDistance}م</span>
                <span className="text-[#facc15] font-mono-tech shrink-0 text-[10px]">${snap.activeMission.reward}</span>
              </button>
            )}

            {snap.insideBusinessName && (
              <div className="bg-[#21150a]/88 border border-[#facc15]/50 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#fde047]">
                داخل: {snap.insideBusinessName}
              </div>
            )}
          </div>
          </>
          )}

          {/* HUD hidden: one tiny eye button to bring it back */}
          {!hudVisible && (
            <button
              onClick={() => engine?.updateSettings({ showHud: true })}
              aria-label="إظهار الواجهة"
              className="pointer-events-auto fixed top-[max(0.5rem,env(safe-area-inset-top))] left-[max(0.65rem,env(safe-area-inset-left))] z-30 w-10 h-10 rounded-full bg-[#0a101d]/70 border border-white/25 text-white flex items-center justify-center shadow-lg cursor-pointer active:scale-90"
            >
              <Eye className="w-5 h-5" />
            </button>
          )}


          {/* Weapon hidden: one small button to bring it back (بدون زحمة) */}
          {hudVisible && !snap.isDriving && !snap.weaponVisible && (
            <button
              onClick={() => engine?.toggleWeaponVisible()}
              aria-label="إظهار الخيزرانة"
              className="hud-weapon-show pointer-events-auto fixed right-[max(0.65rem,env(safe-area-inset-right))] top-1/2 -translate-y-1/2 z-30 w-12 h-12 rounded-full bg-[#0a101d]/88 border border-white/25 text-xl shadow-xl cursor-pointer transition active:scale-90"
              title="إظهار الخيزرانة والشبشب"
            >
              🎋
            </button>
          )}
          {/* خيزرانة / شبشب side selector + اضرب button (on foot only) */}
          {hudVisible && !snap.isDriving && snap.weaponVisible && (
            <div className="hud-weapon pointer-events-auto fixed right-[max(0.65rem,env(safe-area-inset-right))] top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-2">
              <div className="hud-weapon-btns flex flex-col gap-1.5 bg-[#0a101d]/88 border border-white/20 rounded-2xl p-1.5 shadow-xl">
                <button
                  onClick={() => engine?.selectWeapon('cane')}
                  aria-label="خيزرانة"
                  className={`px-3 py-2 rounded-xl font-display font-bold text-sm cursor-pointer transition active:scale-95 ${
                    snap.weapon === 'cane'
                      ? 'bg-[#facc15] text-[#0a101d]'
                      : 'bg-[#14233d] text-white hover:bg-[#1c2f52]'
                  }`}
                >
                  🎋 خيزرانة
                </button>
                <button
                  onClick={() => engine?.selectWeapon('slipper')}
                  aria-label="شبشب"
                  className={`px-3 py-2 rounded-xl font-display font-bold text-sm cursor-pointer transition active:scale-95 ${
                    snap.weapon === 'slipper'
                      ? 'bg-[#facc15] text-[#0a101d]'
                      : 'bg-[#14233d] text-white hover:bg-[#1c2f52]'
                  }`}
                >
                  🩴 شبشب
                </button>
              </div>
              <button
                onClick={() => engine?.swingWeapon()}
                aria-label="اضرب"
                className="hud-hit-btn w-[74px] h-[74px] rounded-full bg-red-600 hover:bg-red-500 border-4 border-red-300/70 text-white font-display font-bold text-lg shadow-[0_10px_28px_rgba(220,38,38,0.55)] cursor-pointer transition active:scale-90"
              >
                اضرب
              </button>
              <button
                onClick={() => engine?.toggleWeaponVisible()}
                aria-label="إخفاء السلاح"
                className="px-3 py-1.5 rounded-full bg-[#0a101d]/88 border border-white/20 text-white text-xs font-display font-bold shadow-lg cursor-pointer transition active:scale-95"
              >
                🙈 إخفاء
              </button>
              {snap.hitCount > 0 && (
                <div className="bg-[#0a101d]/88 border border-red-400/50 rounded-full px-3 py-1 text-xs font-display font-bold text-red-200 shadow-lg">
                  الضربات: {snap.hitCount}
                </div>
              )}
            </div>
          )}

          {/* Center Toast Notification */}
          {snap.toast && (
            <div className="hud-toast pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-40">
              <div
                className={`px-5 py-2.5 rounded-xl border shadow-2xl text-center ${
                  snap.toast.tone === 'gold'
                    ? 'bg-[#1a1407]/95 border-[#facc15] text-[#fef08a]'
                    : 'bg-[#070f1e]/94 border-white/25 text-white'
                }`}
              >
                <div className="font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2">
                  <span>{snap.toast.title}</span>
                  {snap.toast.amount && (
                    <span className="text-[#facc15] font-mono-tech">+${snap.toast.amount.toLocaleString()}</span>
                  )}
                </div>
                {snap.toast.subtitle && (
                  <div className="text-xs text-slate-300 mt-0.5">{snap.toast.subtitle}</div>
                )}
              </div>
            </div>
          )}

          {/* Ride-along banner when passenger in a friend's car */}
          {snap.ridingWithName && (
            <div className="pointer-events-auto fixed bottom-44 sm:bottom-24 left-1/2 -translate-x-1/2 z-30">
              <button
                onClick={() => engine?.triggerInteract()}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-950/95 border-2 border-emerald-400 text-white font-display font-bold text-xs sm:text-sm shadow-2xl cursor-pointer active:scale-95"
              >
                <span>🚗 راكب مع {snap.ridingWithName}</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-[#070f1e] text-[11px]">E للنزول</span>
              </button>
            </div>
          )}

          {/* Dynamic Context Prompt when near car / shop door / bank / gas / hospital / police station / friend car */}
          {snap.interactPrompt && (!snap.isDriving || ['fuel', 'hospital_heal', 'police_fines', 'repair', 'airport_gate', 'ride_friend', 'city_shop'].includes(snap.interactPrompt.type)) && (
            <div className="hud-interact pointer-events-auto fixed bottom-36 sm:bottom-20 left-1/2 -translate-x-1/2 z-30">
              <button
                onClick={() => engine?.triggerInteract()}
                className={`flex items-center gap-3 px-4 py-2 rounded-full border-2 shadow-2xl cursor-pointer active:scale-95 transition ${
                  snap.interactPrompt.type === 'rob_store'
                    ? 'bg-[#2a0c0e]/95 border-red-500 hover:bg-[#3d1115]'
                    : snap.interactPrompt.type === 'bank_action' || snap.interactPrompt.type === 'hospital_heal' || snap.interactPrompt.type === 'ride_friend'
                    ? 'bg-[#08241d]/95 border-emerald-400 hover:bg-[#0c352a]'
                    : snap.interactPrompt.type === 'police_fines'
                    ? 'bg-[#0b1936]/95 border-sky-400 hover:bg-[#102652]'
                    : 'bg-[#0a101d]/94 border-[#facc15] hover:bg-[#16233d]'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full font-display font-bold text-xs flex items-center justify-center ${
                    snap.interactPrompt.type === 'rob_store'
                      ? 'bg-red-500 text-white'
                      : snap.interactPrompt.type === 'bank_action' || snap.interactPrompt.type === 'hospital_heal' || snap.interactPrompt.type === 'ride_friend'
                      ? 'bg-emerald-400 text-[#070f1e]'
                      : snap.interactPrompt.type === 'police_fines'
                      ? 'bg-sky-400 text-[#070f1e]'
                      : 'bg-[#facc15] text-[#070f1e]'
                  }`}
                >
                  E
                </span>
                <div className="text-left">
                  <div className="font-display font-bold text-sm text-white leading-tight whitespace-nowrap">
                    {snap.interactPrompt.label}
                  </div>
                  {snap.interactPrompt.sublabel && (
                    <div
                      className={`text-[10px] leading-tight whitespace-nowrap ${
                        snap.interactPrompt.type === 'rob_store'
                          ? 'text-red-300'
                          : snap.interactPrompt.type === 'bank_action' || snap.interactPrompt.type === 'hospital_heal' || snap.interactPrompt.type === 'ride_friend'
                          ? 'text-emerald-300'
                          : snap.interactPrompt.type === 'police_fines'
                          ? 'text-sky-300'
                          : 'text-[#fde047]'
                      }`}
                    >
                      {snap.interactPrompt.sublabel}
                    </div>
                  )}
                </div>
              </button>
            </div>
          )}

          {/* Compact speedometer + fuel gauge + radio + camera angle */}
          {hudVisible && snap.isDriving && (
            <div
              className={`hud-dashboard pointer-events-none fixed left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 ${
                save?.settings.showTouchControls ? 'bottom-[152px] sm:bottom-5' : 'bottom-3 sm:bottom-5'
              }`}
            >
              <button
                onClick={() => engine?.setRadioOpen(!snap.radio.isOpen)}
                aria-label="الراديو"
                className={`pointer-events-auto w-9 h-9 rounded-full border shadow-xl cursor-pointer flex items-center justify-center transition active:scale-90 shrink-0 ${
                  snap.radio.isOpen
                    ? 'bg-[#facc15] text-[#070f1e] border-[#fef08a]'
                    : 'bg-[#070f1e]/90 text-[#facc15] border-white/25'
                }`}
              >
                <Radio className="w-4 h-4" />
              </button>
              <div className="bg-[#070f1e]/92 border border-white/20 rounded-2xl px-3 py-1.5 shadow-2xl min-w-[136px]">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-1">
                    <span className="font-mono-tech text-[22px] font-bold text-white leading-none">{snap.speedKmh}</span>
                    <span className="text-[9px] font-display text-[#facc15] font-semibold">كم/س</span>
                  </div>
                  <span className="font-display font-bold text-[11px] px-1.5 py-0.5 rounded bg-[#14233d] text-[#fde047] leading-none">{snap.gear}</span>
                </div>
                <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden mt-1">
                  <div
                    className="h-full transition-all duration-75"
                    style={{ width: `${Math.round(snap.rpmRatio * 100)}%`, backgroundColor: snap.rpmRatio > 0.85 ? '#ef4444' : '#facc15' }}
                  />
                </div>
                <div className="flex items-center gap-1 mt-1" title={`الوقود ${Math.round(snap.fuel)}%`}>
                  <span className={`text-[9px] leading-none ${snap.fuel < 20 ? 'animate-pulse' : ''}`}>⛽</span>
                  <div className="h-1.5 flex-1 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        snap.fuel < 20 ? 'bg-red-500' : snap.fuel < 45 ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, Math.round(snap.fuel)))}%` }}
                    />
                  </div>
                  <span className={`text-[9px] font-mono-tech font-bold ${snap.fuel < 20 ? 'text-red-300' : 'text-slate-300'}`}>
                    {Math.round(snap.fuel)}%
                  </span>
                </div>
              </div>
              <button
                onClick={() => engine?.cycleCameraMode()}
                aria-label="تغيير زاوية الكاميرا"
                className="pointer-events-auto w-9 h-9 rounded-full bg-[#070f1e]/90 border border-sky-400/50 text-sky-300 shadow-xl cursor-pointer flex items-center justify-center transition active:scale-90 shrink-0"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>
          )}
          {radioToast && snap.isDriving && (
            <div className="pointer-events-none fixed bottom-[190px] sm:bottom-24 left-1/2 -translate-x-1/2 z-40 bg-[#070f1e]/92 border border-[#facc15]/50 rounded-full px-4 py-1.5 text-sm font-display font-bold text-white shadow-2xl whitespace-nowrap">
              {radioToast}
            </div>
          )}


          {/* In-Vehicle Radio Deck Panel */}
          {snap.isDriving && snap.radio.isOpen && engine && (
            <RadioPanel
              radio={snap.radio}
              getSpectrum={(out) => engine.getRadioSpectrum(out)}
              onTogglePower={() => engine.toggleRadioPower()}
              onTogglePlay={() => engine.toggleRadioPlay()}
              onNext={() => engine.nextRadioStation()}
              onPrev={() => engine.prevRadioStation()}
              onSelectStation={(idx) => engine.selectRadioStation(idx)}
              onVolumeChange={(v) => engine.setRadioVolume(v)}
              onClose={() => engine.setRadioOpen(false)}
            />
          )}

          {/* Mobile Touch Controls */}
          {save?.settings.showTouchControls && engine && (
            <TouchControls
              isDriving={snap.isDriving}
              steeringStyle={save.settings.steeringStyle}
              touchInput={engine.touchInput}
              headlightsOn={snap.headlightsOn}
              hasInteractPrompt={!!snap.interactPrompt}
              interactLabel={snap.interactPrompt?.label}
              onExitVehicle={() => engine.triggerInteract()}
              onInteract={() => engine.triggerInteract()}
              onHorn={() => engine.playHorn()}
              onToggleLights={() => engine.toggleHeadlights()}
            />
          )}
        </>
      )}


      {/* ==================== ONLINE MULTIPLAYER CHIP + PANEL ==================== */}
      {snap && (snap.screen === 'menu' || (snap.screen === 'playing' && hudVisible)) && (
        <div className="hud-online pointer-events-auto fixed top-[max(0.5rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-1.5">
          <button
            onClick={() => {
              setNameInput(snap.playerName);
              setShowOnline((v) => !v);
            }}
            className="flex items-center justify-center gap-1 bg-[#0a101d]/82 border border-emerald-400/40 rounded-full px-2.5 py-1 shadow-lg cursor-pointer active:scale-95 transition"
            aria-label="أونلاين"
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                snap.onlineStatus === 'online'
                  ? 'bg-emerald-400'
                  : snap.onlineStatus === 'connecting'
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-red-500'
              }`}
            />
            <span className="font-display font-bold text-[11px] text-white whitespace-nowrap">
              {snap.onlineStatus === 'online'
                ? snap.roomCode
                  ? `🏠 ${snap.roomCode} • ${snap.onlineCount}`
                  : `أونلاين: ${snap.onlineCount}`
                : snap.onlineStatus === 'connecting'
                ? 'يتصل بالأونلاين…'
                : 'الأونلاين مقطوع'}
            </span>
          </button>


          {/* Party voice mic button (always visible under the online chip) */}
          <button
            onClick={() => {
              if (snap.voice.status === 'on') engine?.toggleVoiceMute();
              else if (snap.voice.status !== 'joining') engine?.toggleVoice();
            }}
            className={`flex items-center justify-center gap-1 rounded-full px-2.5 py-1 shadow-lg cursor-pointer active:scale-95 transition border font-display font-bold text-[11px] whitespace-nowrap ${
              snap.voice.status === 'on'
                ? snap.voice.muted
                  ? 'bg-red-600/95 border-red-300/60 text-white'
                  : 'bg-emerald-500/95 border-emerald-200/70 text-white'
                : 'bg-[#0a101d]/90 border-[#facc15]/60 text-white'
            }`}
            aria-label="المايكروفون"
          >
            <span className="text-base leading-none">
              {snap.voice.status === 'on' ? (snap.voice.muted ? '🔇' : '🎙️') : '🎤'}
            </span>
            <span>
              {snap.voice.status === 'joining'
                ? 'يشغّل…'
                : snap.voice.status === 'on'
                ? snap.voice.muted
                  ? 'مكتوم'
                  : `الصوت (${snap.voice.peerCount + 1})`
                : 'الصوت'}
            </span>
          </button>
          {snap.voice.status === 'on' && snap.voice.talkingNames.length > 0 && (
            <div className="bg-[#070f1e]/90 border border-emerald-400/50 rounded-full px-3 py-1 text-xs font-bold text-emerald-300 shadow-xl">
              🔊 {snap.voice.talkingNames.join('، ')} يتكلم
            </div>
          )}
          {snap.voice.status === 'error' && snap.voice.error && (
            <div className="max-w-[300px] bg-red-950/95 border border-red-400/50 rounded-2xl px-3 py-2 text-xs font-bold text-red-200 text-center shadow-xl">
              {snap.voice.error}
            </div>
          )}

          {showOnline && (
            <div className="hud-online-panel w-[280px] bg-[#070f1e]/96 border border-emerald-400/40 rounded-2xl p-4 shadow-2xl text-center">
              <div className="font-display font-bold text-white text-base mb-1">سيرفر الأخويا 🟢</div>

              {snap.roomCode ? (
                <>
                  <div className="text-[11px] text-slate-300">أنت بغرفة خاصة. ارسل الكود لأخوياك:</div>
                  <div
                    dir="ltr"
                    className="font-display font-black text-4xl tracking-[0.25em] text-[#facc15] my-2 select-all"
                  >
                    {snap.roomCode}
                  </div>
                  <div className="flex gap-2 mb-2">
                    <button
                      onClick={() => {
                        const code = snap.roomCode ?? '';
                        navigator.clipboard?.writeText(code).catch(() => undefined);
                        setCopied('code');
                        window.setTimeout(() => setCopied(''), 2000);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-[#facc15] text-[#070f1e] font-display font-bold text-sm cursor-pointer active:scale-95"
                    >
                      {copied === 'code' ? 'تم النسخ ✅' : '📋 نسخ الكود'}
                    </button>
                    <button
                      onClick={() => {
                        const link = `${window.location.origin}${window.location.pathname}?room=${snap.roomCode}`;
                        navigator.clipboard?.writeText(link).catch(() => undefined);
                        setCopied('link');
                        window.setTimeout(() => setCopied(''), 2000);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-white font-display font-bold text-sm cursor-pointer active:scale-95"
                    >
                      {copied === 'link' ? 'تم النسخ ✅' : '🔗 نسخ رابط الدعوة'}
                    </button>
                  </div>
                  <button
                    onClick={() => engine?.leaveRoom()}
                    className="w-full py-2 rounded-xl bg-[#0e1b33] border border-white/20 text-white font-display font-bold text-sm cursor-pointer active:scale-95 mb-3"
                  >
                    🌍 خروج للعب العام
                  </button>
                </>
              ) : (
                <>
                  <div className="text-[11px] text-slate-300 mb-3">
                    أنت باللعب العام. سوّ غرفة خاصة بكود وارسله لأخوياك، أو ادخل بكودهم.
                  </div>
                  <button
                    onClick={() => {
                      setCodeError('');
                      engine?.createRoom();
                    }}
                    className="w-full py-3 rounded-xl bg-[#facc15] text-[#070f1e] font-display font-black text-base cursor-pointer active:scale-95 mb-2"
                  >
                    🏠 إنشاء غرفة
                  </button>
                  <div className="flex gap-2 mb-1">
                    <input
                      value={codeInput}
                      onChange={(e) => {
                        setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
                        setCodeError('');
                      }}
                      maxLength={6}
                      dir="ltr"
                      placeholder="ABC123"
                      className="flex-1 min-w-0 bg-[#0e1b33] border border-white/20 rounded-xl px-3 py-2.5 text-white text-center font-display font-black text-lg tracking-[0.3em] outline-none focus:border-[#facc15]"
                    />
                    <button
                      onClick={() => {
                        if (engine?.joinRoom(codeInput)) {
                          setCodeInput('');
                          setCodeError('');
                        } else {
                          setCodeError('الكود لازم 6 حروف وأرقام. تأكد منه.');
                        }
                      }}
                      className="px-4 py-2.5 rounded-xl bg-emerald-500 text-white font-display font-black text-sm cursor-pointer active:scale-95"
                    >
                      دخول بكود
                    </button>
                  </div>
                  {codeError && <div className="text-[11px] text-red-400 mb-2">{codeError}</div>}
                  <div className="mb-3" />
                </>
              )}


              <div className="text-right text-xs font-bold text-[#facc15] mb-1">الصوت (بارتي) 🎙️</div>
              {snap.voice.status === 'on' ? (
                <div className="flex gap-2 mb-3">
                  <button
                    onClick={() => engine?.toggleVoiceMute()}
                    className={`flex-1 py-3 rounded-xl font-display font-black text-sm cursor-pointer active:scale-95 ${
                      snap.voice.muted ? 'bg-red-600 text-white' : 'bg-emerald-500 text-white'
                    }`}
                  >
                    {snap.voice.muted ? '🔇 فك الكتم' : '🎙️ اكتم المايك'}
                  </button>
                  <button
                    onClick={() => engine?.toggleVoice()}
                    className="flex-1 py-3 rounded-xl bg-[#0e1b33] border border-white/20 text-white font-display font-black text-sm cursor-pointer active:scale-95"
                  >
                    خروج من الصوت
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => engine?.toggleVoice()}
                  className="w-full py-3 rounded-xl bg-emerald-500 text-white font-display font-black text-base cursor-pointer active:scale-95 mb-3"
                >
                  {snap.voice.status === 'joining' ? 'يشغّل…' : '🎙️ ادخل الصوت مع أخوياك'}
                </button>
              )}
              <div className="text-[11px] text-slate-400 mb-3">
                الصوت بين اللي بنفس الغرفة بس. المتصفح بيطلب إذن المايك أول مرة.
              </div>
              <div className="text-right text-xs font-bold text-[#facc15] mb-1">اسم المستخدم</div>
              <div className="flex gap-2 mb-3">
                <input
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  maxLength={16}
                  placeholder="اكتب اسمك"
                  className="flex-1 min-w-0 bg-[#0e1b33] border border-white/20 rounded-xl px-3 py-2 text-white text-sm outline-none focus:border-[#facc15]"
                />
                <button
                  onClick={() => {
                    const name = cleanUsername(nameInput);
                    if (name.length >= 2) {
                      setNameInput(name);
                      engine?.setPlayerName(name);
                    }
                  }}
                  disabled={cleanUsername(nameInput).length < 2}
                  className="px-3 py-2 rounded-xl bg-[#facc15] disabled:opacity-40 text-[#070f1e] font-display font-bold text-sm cursor-pointer active:scale-95"
                >
                  حفظ
                </button>
              </div>
              <div className="text-right text-xs font-bold text-[#facc15] mb-1">
                داخلين معك الحين ({snap.onlineCount})
              </div>
              <ul className="text-right text-sm text-white space-y-1.5 max-h-40 overflow-y-auto">
                <li className="px-2 py-1 rounded-lg bg-white/5">🟢 {snap.playerName} (أنت)</li>
                {snap.onlineNames.map((n, i) => (
                  <li
                    key={`${n}-${i}`}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white/5 border border-white/10"
                  >
                    <span className="truncate">🟢 {n}</span>
                    <button
                      onClick={() => {
                        engine?.teleportToPlayer(n);
                        setShowOnline(false);
                      }}
                      className="shrink-0 px-2.5 py-1 rounded-lg bg-[#facc15] hover:bg-[#fde047] text-[#070f1e] font-display font-bold text-[11px] cursor-pointer active:scale-95"
                    >
                      اذهب إليه
                    </button>
                  </li>
                ))}
              </ul>
              {snap.onlineNames.length === 0 && (
                <div className="text-[11px] text-slate-400 mt-2">
                  {snap.roomCode
                    ? 'ما فيه أحد بغرفتك الحين. ارسل الكود لأخوياك.'
                    : 'ما فيه أحد غيرك الحين. سوّ غرفة وارسل الكود لأخوياك.'}
                </div>
              )}

              {/* Safe Chat Section */}
              <div className="mt-3 pt-3 border-t border-white/10 text-right">
                <div className="text-xs font-bold text-[#facc15] mb-1.5">المحادثة الآمنة 💬</div>
                <div className="flex flex-wrap gap-1 mb-2 justify-end">
                  {['سلام!', 'وينك؟', 'اركب معي!', 'سباق؟', 'كفو!'].map((phrase) => (
                    <button
                      key={phrase}
                      onClick={() => engine?.sendChatMessage(phrase)}
                      className="px-2 py-1 rounded-lg bg-[#0e1b33] hover:bg-emerald-500/30 border border-white/15 text-[10px] font-bold text-slate-100 cursor-pointer active:scale-95"
                    >
                      {phrase}
                    </button>
                  ))}
                </div>
                <div className="max-h-24 overflow-y-auto space-y-1 mb-2 px-1">
                  {snap.chatMessages.slice(-8).map((msg) => (
                    <div
                      key={msg.id}
                      className={`text-[11px] px-2 py-1 rounded-lg ${
                        msg.isSelf ? 'bg-emerald-950/60 border border-emerald-500/30 text-emerald-100' : 'bg-white/5 text-slate-100'
                      }`}
                    >
                      <span className="font-bold text-[#facc15] ml-1">{msg.fromName}:</span>
                      <span>{msg.text}</span>
                    </div>
                  ))}
                  {snap.chatMessages.length === 0 && (
                    <div className="text-[10px] text-slate-500 text-center py-1">لا توجد رسائل بعد</div>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value.slice(0, 80))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && chatInput.trim()) {
                        engine?.sendChatMessage(chatInput);
                        setChatInput('');
                      }
                    }}
                    maxLength={80}
                    placeholder="رسالة قصيرة آمنة..."
                    className="flex-1 min-w-0 bg-[#0e1b33] border border-white/20 rounded-xl px-2.5 py-1.5 text-white text-xs outline-none focus:border-emerald-400"
                  />
                  <button
                    onClick={() => {
                      if (chatInput.trim()) {
                        engine?.sendChatMessage(chatInput);
                        setChatInput('');
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#070f1e] font-display font-bold text-xs cursor-pointer active:scale-95"
                  >
                    إرسال
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Compact live chat bubble preview while playing */}
          {!showOnline && snap.screen === 'playing' && hudVisible && snap.chatMessages.length > 0 && (
            <div className="pointer-events-none fixed left-[max(0.65rem,env(safe-area-inset-left))] top-[148px] sm:top-[164px] z-20 flex flex-col gap-1 max-w-[210px]" dir="rtl">
              {snap.chatMessages
                .filter((m) => Date.now() - m.time < 12000)
                .slice(-2)
                .map((m) => (
                  <div
                    key={m.id}
                    className="bg-[#070f1e]/82 border border-white/15 rounded-xl px-2.5 py-1 text-[11px] text-white shadow-lg"
                  >
                    <span className="font-bold text-[#facc15] ml-1">{m.fromName}:</span>
                    <span className="break-words">{m.text}</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== PAUSE MENU ==================== */}
      {snap?.screen === 'paused' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/68 p-4">
          <div className="w-full max-w-[360px] bg-[#070f1e] border border-[#facc15]/45 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-2xl font-bold text-white">إيقاف مؤقت</h2>
              <button
                onClick={() => engine?.setScreen('playing')}
                aria-label="كمّل لعب"
                className="w-9 h-9 rounded-xl bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => engine?.setScreen('playing')}
                className="w-full py-3 rounded-xl bg-[#facc15] text-[#070f1e] font-display font-bold tracking-wider cursor-pointer"
              >
                كمّل لعب
              </button>
              <button
                onClick={() => engine?.respawnPlayer()}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06281a] font-display font-bold tracking-wider cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> ريسباون
              </button>
              <div className="text-center text-[11px] text-slate-400 -mt-1">علّقت اللعبة أو السيارة؟ هذا يرجعك للطريق</div>
              <button
                onClick={() => engine?.setScreen('garage')}
                className="w-full py-2.5 rounded-xl bg-[#0e1b33] border border-white/10 text-white font-display font-semibold cursor-pointer"
              >
                القراج
              </button>
              <button
                onClick={() => engine?.setScreen('style')}
                className="w-full py-2.5 rounded-xl bg-[#0e1b33] border border-white/10 text-white font-display font-semibold cursor-pointer"
              >
                اللبس
              </button>
              <button
                onClick={() => engine?.setScreen('shop')}
                className="w-full py-2.5 rounded-xl bg-[#0e1b33] border border-white/10 text-white font-display font-semibold cursor-pointer"
              >
                المتجر
              </button>
              <button
                onClick={() => engine?.setScreen('missions')}
                className="w-full py-2.5 rounded-xl bg-[#0e1b33] border border-white/10 text-white font-display font-semibold cursor-pointer"
              >
                المهام
              </button>
              <button
                onClick={() => engine?.setScreen('map')}
                className="w-full py-2.5 rounded-xl bg-[#0e1b33] border border-white/10 text-white font-display font-semibold cursor-pointer"
              >
                الخريطة
              </button>
              <button
                onClick={() => engine?.setScreen('settings')}
                className="w-full py-2.5 rounded-xl bg-[#0e1b33] border border-white/10 text-white font-display font-semibold cursor-pointer"
              >
                الإعدادات
              </button>
              <button
                onClick={() => engine?.setScreen('menu')}
                className="w-full py-2.5 rounded-xl bg-transparent border border-white/15 text-slate-300 font-display text-sm cursor-pointer hover:text-white mt-1"
              >
                خروج للقائمة الرئيسية
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GARAGE MODAL ==================== */}
      {snap?.screen === 'garage' && save && engine && (
        <GarageModal
          save={save}
          coins={snap.coins}
          onSelectOrBuy={(id) => engine.buyOrSelectVehicle(id)}
          onPaint={(id, hex) => engine.paintVehicle(id, hex)}
          onDriveNow={(id) => engine.spawnAndDriveSelected(id)}
          onBuyUpgrade={(id, price, label, xp) => engine.buyUpgrade(id, price, label, xp)}
          onToggleDoors={(id) => engine.toggleDoors(id)}
          onClose={() => engine.setScreen('playing')}
        />
      )}

      {/* ==================== WARDROBE / STYLE MODAL ==================== */}
      {snap?.screen === 'style' && save && engine && (
        <StyleModal
          style={save.characterStyle}
          onChange={(partial) => engine.updateCharacterStyle(partial)}
          onClose={() => engine.setScreen('playing')}
        />
      )}

      {/* ==================== SHOP MODAL ==================== */}
      {snap?.screen === 'shop' && save && engine && (
        <ShopModal
          coins={snap.coins}
          ownedUpgrades={save.ownedUpgrades}
          onBuy={(id, price, label, xp) => engine.buyUpgrade(id, price, label, xp)}
          onClose={() => engine.setScreen('playing')}
        />
      )}

      {/* ==================== MISSIONS MODAL ==================== */}
      {snap?.screen === 'missions' && engine && (
        <MissionsModal
          completed={snap.completedMissions}
          onTrack={(t) => engine.setCustomWaypoint(t)}
          onFastTravel={(x, z, name) => engine.fastTravelTo(x, z, name)}
          onClose={() => engine.setScreen('playing')}
        />
      )}

      {/* ==================== CITY MAP MODAL ==================== */}
      {snap?.screen === 'map' && engine && (
        <CityMapModal
          snap={snap}
          onSetWaypoint={(t) => engine.setCustomWaypoint(t)}
          onFastTravel={(x, z, name) => engine.fastTravelTo(x, z, name)}
          onFlyToCity={(cityId) => {
            engine.setScreen('playing');
            engine.flyToCity(cityId);
          }}
          onClose={() => engine.setScreen('playing')}
        />
      )}

      {/* ==================== SETTINGS MODAL ==================== */}
      {snap?.screen === 'settings' && save && engine && (
        <SettingsModal
          settings={save.settings}
          hourOfDay={snap.hourOfDay}
          onUpdate={(p) => engine.updateSettings(p)}
          onSetTimeMode={(m) => engine.setTimeMode(m)}
          onSetManualHour={(h) => engine.setManualHour(h)}
          onClose={() => engine.setScreen('playing')}
        />
      )}

      {/* Gamepad connected indicator */}
      {snap?.gamepad.connected && snap.screen === 'playing' && hudVisible && (
        <div className="hud-gamepad fixed bottom-3 left-3 z-40 bg-[#0a101d]/90 border border-sky-400/50 rounded-full px-3 py-1.5 text-white text-xs font-bold shadow-xl pointer-events-none">
          {snap.gamepad.name} متصلة
        </div>
      )}

      {/* ==================== INTERIOR MISSION PUZZLE ==================== */}
      {snap?.puzzle && snap.screen === 'playing' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" dir="rtl">
          <div className="w-full max-w-[380px] bg-gradient-to-b from-[#171d2c] to-[#0a101d] border-2 border-sky-400 rounded-2xl p-6 text-center shadow-2xl">
            <div className="text-4xl">🧩</div>
            <h2 className="font-display text-xl font-bold text-sky-300 mt-2">{snap.puzzle.title}</h2>
            <p className="text-white font-semibold mt-3 leading-relaxed">{snap.puzzle.question}</p>
            <div className="flex flex-col gap-2.5 mt-5">
              {snap.puzzle.choices.map((c, i) => (
                <button
                  key={i}
                  onClick={() => engine?.answerPuzzle(i)}
                  className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-display font-bold text-lg shadow cursor-pointer active:scale-95 transition"
                >
                  {c}
                </button>
              ))}
              <button
                onClick={() => engine?.closePuzzle()}
                className="w-full py-2 rounded-xl bg-white/10 text-slate-300 font-bold cursor-pointer active:scale-95 transition"
              >
                بعدين
              </button>
            </div>
          </div>
        </div>
      )}


      {/* ==================== JAIL: pay bail or escape ==================== */}
      {snap?.jailed && snap.screen === 'playing' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" dir="rtl">
          <div className="w-full max-w-[380px] bg-gradient-to-b from-[#1c1c22] to-[#0a101d] border-2 border-red-500 rounded-2xl p-6 text-center shadow-2xl">
            <div className="text-5xl">🚔</div>
            <h2 className="font-display text-2xl font-bold text-red-400 mt-2">أنت بسجن الرياض!</h2>
            <p className="text-white font-semibold mt-2">الشرطة قبضت عليك. ادفع الكفالة أو اهرب بالمفتاح الصحيح.</p>
            <button onClick={() => engine?.payBail()} className="mt-4 w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-lg shadow cursor-pointer active:scale-95 transition">
              ادفع الكفالة {snap.bailCost.toLocaleString()} عملة
            </button>
            <p className="text-slate-300 text-sm mt-4">🔑 جرّب مفاتيح الحارس: واحد بس يفتح الزنزانة</p>
            <div className="flex gap-2.5 mt-2">
              {[0, 1, 2].map((i) => (
                <button key={i} onClick={() => {
                  if (i === snap.bailCost % 3) { setJailMsg(''); engine?.escapeJail(); }
                  else setJailMsg('المفتاح غلط! الحارس سمعك، جرّب غيره');
                }} className="flex-1 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-display font-bold text-xl shadow cursor-pointer active:scale-95 transition">
                  🔑 {i + 1}
                </button>
              ))}
            </div>
            {jailMsg && <p className="text-red-300 font-bold mt-3">{jailMsg}</p>}
          </div>
        </div>
      )}
      {snap && !snap.jailed && snap.arrestProgress > 0.15 && snap.screen === 'playing' && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-40 bg-red-700/95 text-white font-display font-bold px-4 py-2 rounded-full shadow-xl pointer-events-none" dir="rtl">
          🚔 الشرطة بتعتقلك! تحرك بسرعة
        </div>
      )}

      {/* ==================== CELEBRATORY خلصت المهمة! 🎉 OVERLAY CARD ==================== */}
      {snap?.missionCompleteCard && snap.screen === 'playing' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="relative w-full max-w-[380px] bg-gradient-to-b from-[#171d2c] to-[#0a101d] border-2 border-[#facc15] rounded-2xl p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
            <div className="absolute -top-7 left-1/2 -translate-x-1/2 w-14 h-14 rounded-2xl bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#b45309] border-2 border-[#78350f] flex items-center justify-center shadow-[0_6px_20px_rgba(250,204,21,0.55)]">
              <Crown className="w-8 h-8 text-[#451a03] fill-[#451a03]/30" />
            </div>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold text-[#facc15] tracking-wider mt-4"
              style={{ textShadow: '0 2px 12px rgba(250,204,21,0.4)' }}
            >
              خلصت المهمة! 🎉
            </h2>
            <p className="text-sm sm:text-base font-semibold text-white mt-2">
              {snap.missionCompleteCard.title}
            </p>
            <div className="flex items-center justify-center gap-4 mt-4 bg-[#070f1e]/85 border border-white/10 rounded-xl py-2.5 px-4">
              <span className="text-xs text-slate-300 font-medium">المكافأة:</span>
              <span className="flex items-center gap-1 font-mono-tech font-bold text-[#facc15] text-sm">
                <Coins className="w-4 h-4" />
                +${snap.missionCompleteCard.reward.toLocaleString()}
              </span>
              <span className="flex items-center gap-1 font-mono-tech font-bold text-[#fde047] text-sm">
                <Star className="w-4 h-4 fill-[#facc15]" />
                +{snap.missionCompleteCard.xp} خبرة
              </span>
            </div>
            <button
              onClick={() => engine?.dismissMissionComplete()}
              className="mt-5 w-full py-3 rounded-xl bg-gradient-to-b from-[#fde047] to-[#eab308] hover:from-[#fef08a] hover:to-[#facc15] text-[#0b1222] font-display font-bold text-lg tracking-wide shadow-[0_8px_24px_rgba(250,204,21,0.4)] cursor-pointer active:scale-95 transition"
            >
              كمّل اللعب
            </button>
          </div>
        </div>
      )}

      {/* ==================== AIRPORT FLIGHT DESTINATION PICKER ==================== */}
      {snap?.flightMenuOpen && !snap.flightState?.active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4" dir="rtl">
          <div className="w-full max-w-[440px] bg-gradient-to-b from-[#0b1930] to-[#060e1d] border-2 border-[#38bdf8]/75 rounded-2xl p-5 shadow-[0_24px_70px_rgba(0,0,0,0.85)]">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#38bdf8]/20 border border-[#38bdf8]/50 flex items-center justify-center">
                  <Plane className="w-5 h-5 text-[#38bdf8]" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-white leading-tight">بوابة المغادرة</h2>
                  <p className="text-[11px] text-sky-300 font-semibold">أنت الحين في {CITIES[snap.currentCity].name} — اختر وجهتك</p>
                </div>
              </div>
              <button
                onClick={() => engine?.closeFlightMenu()}
                aria-label="إغلاق"
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-2.5">
              {CITY_ORDER.filter((id) => id !== snap.currentCity).map((id) => {
                const c = CITIES[id];
                return (
                  <button
                    key={id}
                    onClick={() => engine?.flyToCity(id)}
                    className="w-full text-right p-4 rounded-xl bg-[#0f223f] hover:bg-[#153159] border border-white/15 hover:border-[#38bdf8] transition cursor-pointer active:scale-[0.98] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-lg font-bold text-white flex items-center gap-2">
                        <span>{c.emoji}</span>
                        <span>{c.name}</span>
                        <span className="text-[11px] font-semibold text-sky-300">({c.airportName})</span>
                      </div>
                      <div className="text-xs text-slate-300 mt-1">{c.tagline}</div>
                    </div>
                    <span className="shrink-0 px-3 py-1.5 rounded-lg bg-[#38bdf8] text-[#061224] font-display font-bold text-xs">
                      اركب الطيارة
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== LIVE 3D FLIGHT CINEMATIC OVERLAY ==================== */}
      {snap?.flightState?.active && (
        <div
          className={`fixed inset-0 z-50 pointer-events-none flex flex-col justify-between p-6 transition-opacity duration-500 ${
            snap.flightState.progress > 0.44 && snap.flightState.progress < 0.54
              ? 'bg-sky-100/85'
              : 'bg-transparent'
          }`}
          dir="rtl"
        >
          <div className="mx-auto mt-4 bg-[#070f1e]/85 border border-[#38bdf8]/60 rounded-2xl px-5 py-3 text-center shadow-2xl">
            <div className="font-display text-lg sm:text-xl font-bold text-white flex items-center justify-center gap-2">
              <span>{CITIES[snap.flightState.from].emoji} {CITIES[snap.flightState.from].name}</span>
              <Plane className="w-5 h-5 text-[#38bdf8]" />
              <span>{CITIES[snap.flightState.to].emoji} {CITIES[snap.flightState.to].name}</span>
            </div>
            <div className="text-xs text-sky-300 font-semibold mt-0.5">
              {snap.flightState.phase === 'takeoff'
                ? 'جاري الإقلاع من المدرج…'
                : snap.flightState.phase === 'cruise'
                  ? 'في الأجواء باتجاه المدينة الجديدة…'
                  : `جاري الهبوط في ${CITIES[snap.flightState.to].airportName}…`}
            </div>
            <div className="mt-2.5 h-2 w-60 sm:w-72 rounded-full bg-white/15 overflow-hidden relative">
              <div
                style={{ width: `${Math.round(snap.flightState.progress * 100)}%` }}
                className="h-full bg-gradient-to-l from-[#38bdf8] to-[#facc15] rounded-full transition-all duration-100"
              />
            </div>
          </div>
          <div />
        </div>
      )}
    </div>
  );
}
