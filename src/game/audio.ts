import { AudioSettings, RadioState, RadioStation, VehicleSpec } from './types';

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: 'samri_najd',
    name: 'صوت نجد',
    genre: 'سامري نجدي',
    origin: 'من الدرعية',
    bpm: 96,
    scale: 'مقام حجاز',
    description: 'عود ودف على إيقاع سامري دافي.',
    accentColor: '#d4a64a',
    freqLabel: '92.4 FM',
  },
  {
    id: 'ardah_drums',
    name: 'عرضة التراث',
    genre: 'عرضة نجدية',
    origin: 'إذاعة الرياض الثقافية',
    bpm: 108,
    scale: 'مقام بياتي',
    description: 'طبول عرضة وتصفيق نجدية.',
    accentColor: '#e08b43',
    freqLabel: '95.8 FM',
  },
  {
    id: 'khaleeji_lofi',
    name: 'عود غروب الرياض',
    genre: 'عود خليجي هادي',
    origin: 'من التحلية',
    bpm: 78,
    scale: 'مقام راست',
    description: 'عود هادي وقت الغروب.',
    accentColor: '#c084fc',
    freqLabel: '98.1 FM',
  },
  {
    id: 'olaya_nights',
    name: 'ليالي العليا',
    genre: 'هاوس ليلي',
    origin: 'ميكس طريق الملك فهد',
    bpm: 122,
    scale: 'ري صغير',
    description: 'إيقاع ليلي للسواقة بالليل.',
    accentColor: '#38bdf8',
    freqLabel: '101.5 FM',
  },
  {
    id: 'boulevard_drift',
    name: 'درفت البوليفارد',
    genre: 'تراب وباس',
    origin: 'موسم الرياض',
    bpm: 136,
    scale: 'مقام كرد',
    description: 'باس ثقيل وإيقاع سريع للسرعة.',
    accentColor: '#f97316',
    freqLabel: '104.2 FM',
  },
  {
    id: 'kafd_synth',
    name: 'أفق كافد',
    genre: 'سينث سينمائي',
    origin: 'إذاعة المركز المالي',
    bpm: 112,
    scale: 'لا صغير',
    description: 'أصوات واسعة بين أبراج كافد.',
    accentColor: '#22d3ee',
    freqLabel: '107.9 FM',
  },
  {
    id: 'tarab_songs',
    name: 'أغاني الطرب',
    genre: 'طرب خليجي',
    origin: 'إذاعة الأغاني',
    bpm: 104,
    scale: 'مقام حجاز',
    description: 'لحن طربي خليجي بإيقاع راقص.',
    accentColor: '#fb7185',
    freqLabel: '89.7 FM',
  },
  {
    id: 'riyadh_news',
    name: 'أخبار الرياض',
    genre: 'نشرة أخبار',
    origin: 'استوديو العاصمة',
    bpm: 72,
    scale: 'خلفية هادية',
    description: 'خلفية نشرة أخبار مع تنبيهات.',
    accentColor: '#60a5fa',
    freqLabel: '94.1 FM',
  },
  {
    id: 'stadium_sports',
    name: 'رياضة الملاعب',
    genre: 'حماس رياضي',
    origin: 'من المملكة أرينا',
    bpm: 140,
    scale: 'ري صغير',
    description: 'إيقاع حماسي سريع زي أجواء المباريات.',
    accentColor: '#4ade80',
    freqLabel: '99.9 FM',
  },
  {
    id: 'calm_nasheed',
    name: 'أناشيد هادئة',
    genre: 'إنشاد هادي',
    origin: 'إذاعة الهدوء',
    bpm: 66,
    scale: 'مقام راست',
    description: 'لحن هادي بدون كلمات للاسترخاء.',
    accentColor: '#a7f3d0',
    freqLabel: '106.3 FM',
  },
  {
    id: 'shukran_pop',
    name: 'شكرًا لكم',
    genre: 'بوب عربي حماسي',
    origin: 'إذاعة الفرح',
    bpm: 118,
    scale: 'مقام حجاز',
    description: 'لحن بوب عربي أصلي مبهج بدربكة وتصفيق، مولّد داخل اللعبة.',
    accentColor: '#facc15',
    freqLabel: '103.3 FM',
  },
];


// Scale frequency helpers (in Hz)
const HIJAZ_D = [146.83, 155.56, 185.0, 196.0, 220.0, 233.08, 277.18, 293.66, 311.13, 369.99, 392.0, 440.0];
const BAYATI_D = [146.83, 160.0, 174.61, 196.0, 220.0, 233.08, 261.63, 293.66, 320.0, 349.23, 392.0];
const RAST_C = [130.81, 146.83, 160.0, 174.61, 196.0, 220.0, 240.0, 261.63, 293.66, 320.0, 349.23];
const D_MINOR = [146.83, 164.81, 174.61, 196.0, 220.0, 233.08, 261.63, 293.66, 329.63, 349.23, 440.0];
const PHRYGIAN_E = [82.41, 87.31, 103.83, 110.0, 123.47, 130.81, 146.83, 164.81, 207.65, 220.0, 246.94, 329.63];
const A_MINOR = [110.0, 130.81, 146.83, 164.81, 174.61, 196.0, 220.0, 261.63, 293.66, 329.63, 440.0];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private radioGain: GainNode | null = null;
  private radioFilter: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(32));

  // Engine synth nodes
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Tire screech node
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;

  // Ambience nodes
  private windGain: GainNode | null = null;
  private restaurantGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private trafficHumGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Music sequencer
  private stepTimer = 0;
  private stepIndex = 0;
  private settings: AudioSettings;
  private footstepCooldown = 0;

  public radioState: RadioState = {
    poweredOn: true,
    isPlaying: true,
    stationIndex: 0,
    volume: 0.65,
    trackElapsed: 0,
    isOpen: false,
  };

  constructor(initialSettings: AudioSettings) {
    this.settings = { ...initialSettings };
    this.radioState.volume = initialSettings.radioVolume;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupGraph();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private setupGraph(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.settings.masterVolume;
    this.masterGain.connect(ctx.destination);

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.settings.sfxVolume;
    this.sfxGain.connect(this.masterGain);

    this.ambienceGain = ctx.createGain();
    this.ambienceGain.gain.value = this.settings.ambienceVolume;
    this.ambienceGain.connect(this.masterGain);

    // Radio bus -> Lowpass (for subtle outside-car muffling) -> Analyser -> Master
    this.radioFilter = ctx.createBiquadFilter();
    this.radioFilter.type = 'lowpass';
    this.radioFilter.frequency.value = 18000;

    this.radioGain = ctx.createGain();
    this.radioGain.gain.value = this.radioState.volume;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

    this.radioFilter.connect(this.radioGain);
    this.radioGain.connect(this.analyser);
    this.analyser.connect(this.masterGain);

    // Create reusable white noise buffer
    const sampleRate = ctx.sampleRate;
    const buf = ctx.createBuffer(1, sampleRate * 2, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    // Continuous Engine Synth
    this.engineOsc1 = ctx.createOscillator();
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2.type = 'triangle';
    this.engineOsc1.frequency.value = 55;
    this.engineOsc2.frequency.value = 110;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);
    this.engineOsc1.start();
    this.engineOsc2.start();

    // Tire screech loop
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = buf;
    screechSrc.loop = true;
    this.screechFilter = ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 1400;
    this.screechFilter.Q.value = 6;
    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0;
    screechSrc.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.sfxGain);
    screechSrc.start();

    // City & wind ambience loop
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 340;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.08;
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.ambienceGain);
    windSrc.start();

    // Restaurant cozy ambience loop (warm mid-band murmur/sizzle)
    const restSrc = ctx.createBufferSource();
    restSrc.buffer = buf;
    restSrc.loop = true;
    const restFilter = ctx.createBiquadFilter();
    restFilter.type = 'bandpass';
    restFilter.frequency.value = 780;
    restFilter.Q.value = 1.4;
    this.restaurantGain = ctx.createGain();
    this.restaurantGain.gain.value = 0;
    restSrc.connect(restFilter);
    restFilter.connect(this.restaurantGain);
    this.restaurantGain.connect(this.ambienceGain);
    restSrc.start();

    // Rain patter loop (brighter filtered noise activated during rain)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 2100;
    rainFilter.Q.value = 0.7;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.ambienceGain);
    rainSrc.start();

    // Subtle distant city traffic rumble
    const humSrc = ctx.createBufferSource();
    humSrc.buffer = buf;
    humSrc.loop = true;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 140;
    this.trafficHumGain = ctx.createGain();
    this.trafficHumGain.gain.value = 0;
    humSrc.connect(humFilter);
    humFilter.connect(this.trafficHumGain);
    this.trafficHumGain.connect(this.ambienceGain);
    humSrc.start();
  }

  public applySettings(s: AudioSettings): void {
    this.settings = { ...s };
    this.radioState.volume = s.radioVolume;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.setTargetAtTime(s.masterVolume, now, 0.05);
    this.sfxGain?.gain.setTargetAtTime(s.sfxVolume, now, 0.05);
    this.ambienceGain?.gain.setTargetAtTime(s.ambienceVolume, now, 0.05);
    this.radioGain?.gain.setTargetAtTime(
      this.radioState.poweredOn && this.radioState.isPlaying ? s.radioVolume : 0,
      now,
      0.05
    );
  }

  public setRadioVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.radioState.volume = clamped;
    this.settings.radioVolume = clamped;
    if (this.ctx && this.radioGain) {
      this.radioGain.gain.setTargetAtTime(
        this.radioState.poweredOn && this.radioState.isPlaying ? clamped : 0,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public setStation(index: number): void {
    this.unlock();
    const n = RADIO_STATIONS.length;
    this.radioState.stationIndex = ((index % n) + n) % n;
    this.radioState.trackElapsed = 0;
    this.stepIndex = 0;
    this.stepTimer = 0;
    if (!this.radioState.poweredOn) this.radioState.poweredOn = true;
    this.radioState.isPlaying = true;
    this.playButtonClick();
    this.updateRadioGain();
  }

  public nextStation(): void {
    this.setStation(this.radioState.stationIndex + 1);
  }

  public prevStation(): void {
    this.setStation(this.radioState.stationIndex - 1);
  }

  public toggleRadioPower(): void {
    this.unlock();
    this.radioState.poweredOn = !this.radioState.poweredOn;
    if (this.radioState.poweredOn) this.radioState.isPlaying = true;
    this.playButtonClick();
    this.updateRadioGain();
  }

  public toggleRadioPlay(): void {
    this.unlock();
    if (!this.radioState.poweredOn) {
      this.radioState.poweredOn = true;
      this.radioState.isPlaying = true;
    } else {
      this.radioState.isPlaying = !this.radioState.isPlaying;
    }
    this.playButtonClick();
    this.updateRadioGain();
  }

  public setRadioOpen(open: boolean): void {
    this.radioState.isOpen = open;
    if (open) this.playButtonClick();
  }

  private updateRadioGain(): void {
    if (!this.ctx || !this.radioGain) return;
    const target = this.radioState.poweredOn && this.radioState.isPlaying ? this.radioState.volume : 0;
    this.radioGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
  }

  public getSpectrumBars(outBars: number[]): void {
    if (!this.analyser || !this.radioState.poweredOn || !this.radioState.isPlaying) {
      for (let i = 0; i < outBars.length; i++) outBars[i] *= 0.85;
      return;
    }
    this.analyser.getByteFrequencyData(this.analyserData);
    const len = Math.min(outBars.length, this.analyserData.length);
    for (let i = 0; i < len; i++) {
      outBars[i] = this.analyserData[i] / 255;
    }
  }

  public update(
    dt: number,
    isDriving: boolean,
    vehicle: VehicleSpec | null,
    speedNorm: number,
    slipAmount: number,
    isMovingOnFoot: boolean,
    isSprinting: boolean,
    insideBusiness: boolean,
    isPaused: boolean,
    rainIntensity = 0
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Update engine synth
    if (this.engineGain && this.engineOsc1 && this.engineOsc2 && this.engineFilter) {
      if (isDriving && !isPaused && vehicle) {
        let baseFreq = 50;
        let harm = 2.0;
        if (vehicle.engineType === 'v12') {
          baseFreq = 72;
          harm = 2.5;
          this.engineOsc1.type = 'sawtooth';
        } else if (vehicle.engineType === 'v8') {
          baseFreq = 44;
          harm = 1.5;
          this.engineOsc1.type = 'sawtooth';
        } else if (vehicle.engineType === 'electric_hybrid') {
          baseFreq = 85;
          harm = 2.0;
          this.engineOsc1.type = 'sine';
        } else if (vehicle.engineType === 'turbo') {
          baseFreq = 62;
          harm = 2.0;
          this.engineOsc1.type = 'sawtooth';
        } else {
          baseFreq = 48;
          harm = 1.5;
          this.engineOsc1.type = 'triangle';
        }
        const rpmFreq = baseFreq + speedNorm * (baseFreq * 2.7);
        this.engineOsc1.frequency.setTargetAtTime(rpmFreq, now, 0.05);
        this.engineOsc2.frequency.setTargetAtTime(rpmFreq * harm, now, 0.05);
        this.engineFilter.frequency.setTargetAtTime(220 + speedNorm * 1100, now, 0.06);
        this.engineGain.gain.setTargetAtTime(0.055 + speedNorm * 0.075, now, 0.06);
      } else {
        this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    // 2. Tire screech
    if (this.screechGain) {
      const screechLevel = isDriving && !isPaused ? Math.min(0.16, slipAmount * 0.14) : 0;
      this.screechGain.gain.setTargetAtTime(screechLevel, now, 0.04);
    }

    // 3. Wind, city traffic hum, rain patter & Restaurant ambience
    if (this.windGain && this.restaurantGain) {
      const targetWind = isPaused ? 0 : insideBusiness ? 0.02 : 0.055 + speedNorm * 0.085;
      const targetRest = isPaused ? 0 : insideBusiness ? 0.16 : 0;
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.15);
      this.restaurantGain.gain.setTargetAtTime(targetRest, now, 0.25);
    }
    if (this.rainGain) {
      const targetRain = isPaused ? 0 : Math.max(0, Math.min(1, rainIntensity)) * (insideBusiness ? 0.04 : 0.18);
      this.rainGain.gain.setTargetAtTime(targetRain, now, 0.25);
    }
    if (this.trafficHumGain) {
      const targetHum = isPaused || insideBusiness ? 0 : 0.075;
      this.trafficHumGain.gain.setTargetAtTime(targetHum, now, 0.25);
    }

    // 4. Footsteps
    if (!isDriving && isMovingOnFoot && !isPaused) {
      this.footstepCooldown -= dt;
      if (this.footstepCooldown <= 0) {
        this.playFootstep(isSprinting);
        this.footstepCooldown = isSprinting ? 0.27 : 0.42;
      }
    }

    // 5. Radio bus muffling outside car + live sequencer
    if (this.radioFilter) {
      const targetCutoff = isDriving ? 18000 : insideBusiness ? 900 : 1200;
      this.radioFilter.frequency.setTargetAtTime(targetCutoff, now, 0.2);
    }
    if (this.radioGain) {
      const baseVol = this.radioState.poweredOn && this.radioState.isPlaying && !isPaused ? this.radioState.volume : 0;
      const mult = isDriving ? 1.0 : 0.24; // Audible softly outside if left running!
      this.radioGain.gain.setTargetAtTime(baseVol * mult, now, 0.08);
    }

    if (this.radioState.poweredOn && this.radioState.isPlaying && !isPaused) {
      this.radioState.trackElapsed += dt;
      const station = RADIO_STATIONS[this.radioState.stationIndex];
      const sixteenth = 60 / station.bpm / 4;
      this.stepTimer += dt;
      if (this.stepTimer >= sixteenth) {
        this.stepTimer -= sixteenth;
        this.triggerRadioStep(station.id, this.stepIndex);
        this.stepIndex = (this.stepIndex + 1) % 32;
      }
    }
  }

  private triggerRadioStep(stationId: string, step: number): void {
    if (!this.ctx || !this.radioFilter) return;
    const now = this.ctx.currentTime;
    const s = step % 16;

    if (stationId === 'samri_najd') {
      // Traditional Saudi Samri: hypnotic Daf dum-tek groove + Hijaz Oud melody
      if (s === 0 || s === 6 || s === 10) this.playDafDum(now, 0.34);
      if (s === 4 || s === 8 || s === 12 || s === 14) this.playDafTek(now, s === 12 ? 0.16 : 0.1);
      if (s === 4 || s === 12) this.playClap(now, 0.08);
      const pat = [4, -1, 5, 4, 3, -1, 2, 1, 2, -1, 4, 5, 7, 5, 4, -1];
      const idx = pat[(step) % 16];
      if (idx >= 0) {
        const oct = step >= 16 ? 1.0 : 1.0;
        const note = HIJAZ_D[(idx + (step >= 16 ? 2 : 0)) % HIJAZ_D.length] * oct;
        this.playOudPluck(now, note, 0.19, 0.38);
      }
      if (s === 0) this.playOudPluck(now, HIJAZ_D[0], 0.14, 0.7);
    } else if (stationId === 'ardah_drums') {
      // Ceremonial Najdi Ardah drums + deep resonant rhythm + Bayati motif
      if (s === 0 || s === 3 || s === 6 || s === 8 || s === 11) this.playDafDum(now, s === 0 || s === 8 ? 0.42 : 0.25);
      if (s === 2 || s === 4 || s === 10 || s === 14) this.playDafTek(now, 0.15);
      if (s === 4 || s === 12) this.playClap(now, 0.14);
      const melody = [0, -1, 2, 3, 4, -1, 3, 2, 3, -1, 5, 4, 2, -1, 0, -1];
      const m = melody[step % 16];
      if (m >= 0) {
        this.playReed(now, BAYATI_D[m + (step >= 16 ? 3 : 0)] ?? BAYATI_D[m], 0.12, 0.32);
      }
    } else if (stationId === 'khaleeji_lofi') {
      // Relaxed Sunset Khaleeji Oud Lo-Fi
      if (s === 0 || s === 10) this.playKick(now, 0.22, 62);
      if (s === 4 || s === 12) this.playSoftSnare(now, 0.09);
      if (s % 2 === 0) this.playHat(now, s % 4 === 2 ? 0.05 : 0.025);
      if (s === 0) {
        const chordRoots = [RAST_C[0], RAST_C[3], RAST_C[4], RAST_C[1]];
        const root = chordRoots[Math.floor(step / 8) % chordRoots.length];
        this.playPad(now, root, 0.06, 1.4);
        this.playPad(now, root * 1.25, 0.045, 1.4);
        this.playPad(now, root * 1.5, 0.045, 1.4);
      }
      const oudPat = [4, -1, -1, 6, -1, 5, -1, 4, 2, -1, -1, 3, -1, 2, 1, -1];
      const idx = oudPat[s];
      if (idx >= 0) {
        this.playOudPluck(now, RAST_C[idx + 2] ?? RAST_C[idx], 0.13, 0.55);
      }
    } else if (stationId === 'olaya_nights') {
      // Sleek Deep House
      if (s % 4 === 0) this.playKick(now, 0.36, 52);
      if (s % 4 === 2) this.playHat(now, 0.075);
      if (s === 4 || s === 12) this.playClap(now, 0.11);
      const bassIdx = [0, -1, 0, -1, -1, 0, 2, -1, 3, -1, 3, -1, -1, 4, 2, -1][s];
      if (bassIdx >= 0) this.playSubBass(now, D_MINOR[bassIdx] * 0.5, 0.22, 0.22);
      const arp = [7, -1, 9, 8, -1, 7, -1, 5, 7, -1, 10, -1, 9, -1, 7, -1][s];
      if (arp >= 0) this.playSynthPluck(now, D_MINOR[arp], 0.09, 0.22);
      if (s === 0 && step === 0) this.playPad(now, D_MINOR[0] * 2, 0.04, 1.8);
    } else if (stationId === 'boulevard_drift') {
      // Urban Trap / Drift Bass
      if (s === 0 || s === 7 || s === 10) this.play808(now, PHRYGIAN_E[s === 7 ? 1 : 0], 0.34, 0.42);
      if (s === 4 || s === 12) this.playSoftSnare(now, 0.16);
      if (s % 2 === 0 || (s >= 13 && s <= 15)) this.playHat(now, 0.055);
      const stab = [0, -1, -1, 1, -1, -1, 4, -1, 0, -1, 5, -1, 4, -1, 1, -1][s];
      if (stab >= 0) this.playSynthPluck(now, PHRYGIAN_E[stab + 4] ?? PHRYGIAN_E[stab] * 2, 0.1, 0.16);
    } else if (stationId === 'kafd_synth') {
      // Cinematic Synthwave
      if (s === 0 || s === 8) this.playKick(now, 0.32, 58);
      if (s === 4 || s === 12) this.playSoftSnare(now, 0.14);
      const arpIdx = step % 8;
      const rootShift = step < 16 ? 0 : 2;
      this.playSynthPluck(now, A_MINOR[(arpIdx % 4) + rootShift], 0.075, 0.18);
      if (s === 0) {
        const chord = A_MINOR[rootShift];
        this.playPad(now, chord * 2, 0.055, 1.6);
        this.playPad(now, chord * 2.5, 0.04, 1.6);
      }
      if (s === 6 || s === 14) {
        this.playSubBass(now, A_MINOR[rootShift] * 0.5, 0.2, 0.25);
      }
    } else if (stationId === 'tarab_songs') {
      // Khaliji tarab pop: daf groove + oud lead + warm bass
      if (s === 0 || s === 6 || s === 10) this.playDafDum(now, 0.3);
      if (s === 4 || s === 12) this.playClap(now, 0.12);
      if (s % 2 === 0) this.playHat(now, 0.035);
      const lead = [7, -1, 8, 7, 5, -1, 4, 5, 7, -1, 9, 8, 7, 5, 4, -1][s];
      if (lead >= 0) this.playOudPluck(now, HIJAZ_D[lead % HIJAZ_D.length] * 1.5, 0.15, 0.4);
      if (s === 0 || s === 8) this.playSubBass(now, HIJAZ_D[0] * 0.5, 0.18, 0.4);
      if (s === 0 && step === 0) this.playPad(now, HIJAZ_D[0] * 2, 0.04, 1.6);
    } else if (stationId === 'riyadh_news') {
      // News bed: soft pad, gentle pulse, bulletin beeps at bar start
      if (s === 0) {
        this.playPad(now, RAST_C[0] * 2, 0.05, 2.2);
        this.playPad(now, RAST_C[4] * 2, 0.035, 2.2);
        if (step === 0) {
          this.playSynthPluck(now, 880, 0.1, 0.18);
          this.playSynthPluck(now + 0.22, 880, 0.1, 0.18);
          this.playSynthPluck(now + 0.44, 1174.66, 0.12, 0.3);
        }
      }
      if (s % 4 === 0) this.playKick(now, 0.1, 70);
      if (s === 8) this.playSynthPluck(now, RAST_C[7] * 2, 0.05, 0.3);
    } else if (stationId === 'stadium_sports') {
      // Stadium hype: driving beat + synth stabs + crowd-like claps
      if (s % 4 === 0 || s === 14) this.playKick(now, 0.38, 54);
      if (s === 4 || s === 12) { this.playClap(now, 0.16); this.playSoftSnare(now, 0.12); }
      if (s % 2 === 0) this.playHat(now, s % 4 === 2 ? 0.08 : 0.04);
      const stab = [0, -1, -1, 0, -1, 3, -1, -1, 0, -1, -1, 5, -1, 3, 2, -1][s];
      if (stab >= 0) this.playSynthPluck(now, D_MINOR[stab + 4] * 1.5, 0.11, 0.18);
      if (s === 0 && step === 16) this.playReed(now, 1567.98, 0.06, 0.35); // referee-whistle-ish chirp
    } else if (stationId === 'calm_nasheed') {
      // Calm wordless nasheed-style: slow pad + soft reed melody + gentle daf
      if (s === 0 || s === 8) this.playDafDum(now, 0.14);
      if (s === 0) {
        const roots = [RAST_C[0], RAST_C[3], RAST_C[4], RAST_C[1]];
        const root = roots[Math.floor(step / 8) % roots.length];
        this.playPad(now, root * 2, 0.055, 2.6);
        this.playPad(now, root * 3, 0.03, 2.6);
      }
      const mel = [4, -1, -1, -1, 5, -1, -1, 4, 2, -1, -1, -1, 3, -1, 2, -1][s];
      if (mel >= 0) this.playReed(now, RAST_C[mel + 3] * 1.5, 0.09, 0.9);
    } else if (stationId === 'shukran_pop') {
      // Original cheerful Arabic pop loop composed for the game:
      // darbuka dum/tek groove, claps, bright synth lead, warm bass.
      // Dum on the beat, tek fills between, claps on 2 and 4.
      if (s === 0 || s === 8) this.playDafDum(now, 0.4);
      if (s === 6 || s === 10 || s === 14) this.playDafDum(now, 0.24);
      if (s === 2 || s === 4 || s === 7 || s === 12 || s === 15) this.playDafTek(now, s === 4 || s === 12 ? 0.17 : 0.11);
      if (s === 4 || s === 12) this.playClap(now, 0.15);
      if (s % 2 === 0) this.playHat(now, s % 4 === 2 ? 0.055 : 0.03);
      if (s === 0 || s === 8) this.playKick(now, 0.26, 56);
      // Two-bar original melody (Hijaz colour), second bar answers the first.
      const leadA = [7, -1, 8, 9, -1, 8, 7, -1, 5, -1, 7, 8, -1, 7, 5, -1];
      const leadB = [9, -1, 10, 9, 8, -1, 7, 8, 7, -1, 5, 4, 5, -1, 4, -1];
      const lead = (step >= 16 ? leadB : leadA)[s];
      if (lead >= 0) {
        const freq = HIJAZ_D[lead % HIJAZ_D.length] * 2;
        this.playSynthPluck(now, freq, 0.13, 0.3);
        this.playOudPluck(now, freq * 0.5, 0.07, 0.35);
      }
      // Bass follows a simple I–VI–III–VII pop movement under the loop.
      if (s === 0 || s === 8) {
        const roots = [HIJAZ_D[0], HIJAZ_D[5], HIJAZ_D[2], HIJAZ_D[4]];
        const root = roots[Math.floor(step / 8) % roots.length];
        this.playSubBass(now, root * 0.5, 0.22, 0.42);
      }
      if (s === 0 && step === 0) {
        this.playPad(now, HIJAZ_D[0] * 2, 0.04, 1.8);
        this.playPad(now, HIJAZ_D[4] * 2, 0.03, 1.8);
      }
      // Little celebratory sparkle at the loop turnaround.
      if (step === 30) this.playSynthPluck(now, HIJAZ_D[11] * 2, 0.08, 0.25);
      if (step === 31) this.playSynthPluck(now, HIJAZ_D[7] * 2, 0.09, 0.3);
    }
  }

  // --- Instruments ---
  private playDafDum(t: number, vol: number): void {
    if (!this.ctx || !this.radioFilter) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.18);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    g.connect(this.radioFilter);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  private playDafTek(t: number, vol: number): void {
    if (!this.ctx || !this.radioFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1850;
    f.Q.value = 2.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    src.connect(f);
    f.connect(g);
    g.connect(this.radioFilter);
    src.start(t);
    src.stop(t + 0.09);
  }

  private playClap(t: number, vol: number): void {
    if (!this.ctx || !this.radioFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1250;
    f.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    src.connect(f);
    f.connect(g);
    g.connect(this.radioFilter);
    src.start(t);
    src.stop(t + 0.11);
  }

  private playOudPluck(t: number, freq: number, vol: number, dur: number): void {
    if (!this.ctx || !this.radioFilter) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 1.003, t); // Warm double-course Oud chorus!
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq * 6, t);
    f.frequency.exponentialRampToValueAtTime(freq * 1.4, t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(f);
    osc2.connect(f);
    f.connect(g);
    g.connect(this.radioFilter);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.02);
    osc2.stop(t + dur + 0.02);
  }

  private playReed(t: number, freq: number, vol: number, dur: number): void {
    if (!this.ctx || !this.radioFilter) return;
    const osc = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 0.985, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.04);
    f.type = 'bandpass';
    f.frequency.value = freq * 2.2;
    f.Q.value = 2;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(f);
    f.connect(g);
    g.connect(this.radioFilter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playKick(t: number, vol: number, startEnd: number): void {
    if (!this.ctx || !this.radioFilter) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(startEnd, t + 0.12);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g);
    g.connect(this.radioFilter);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  private play808(t: number, freq: number, vol: number, dur: number): void {
    if (!this.ctx || !this.radioFilter) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.6, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.08);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.radioFilter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playSoftSnare(t: number, vol: number): void {
    if (!this.ctx || !this.radioFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 900;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(f);
    f.connect(g);
    g.connect(this.radioFilter);
    src.start(t);
    src.stop(t + 0.12);
  }

  private playHat(t: number, vol: number): void {
    if (!this.ctx || !this.radioFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(f);
    f.connect(g);
    g.connect(this.radioFilter);
    src.start(t);
    src.stop(t + 0.05);
  }

  private playSynthPluck(t: number, freq: number, vol: number, dur: number): void {
    if (!this.ctx || !this.radioFilter) return;
    const osc = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq * 7, t);
    f.frequency.exponentialRampToValueAtTime(freq * 1.2, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(f);
    f.connect(g);
    g.connect(this.radioFilter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playSubBass(t: number, freq: number, vol: number, dur: number): void {
    if (!this.ctx || !this.radioFilter) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.radioFilter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playPad(t: number, freq: number, vol: number, dur: number): void {
    if (!this.ctx || !this.radioFilter) return;
    const osc = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass';
    f.frequency.value = 900;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.2);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(f);
    f.connect(g);
    g.connect(this.radioFilter);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  // --- SFX ---
  public playButtonClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.05);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playDoorSound(open: boolean): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(open ? 180 : 280, t);
    osc.frequency.exponentialRampToValueAtTime(open ? 320 : 120, t + 0.16);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  public playHorn(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    for (const freq of [392, 493.88]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1400;
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(f);
      f.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.34);
    }
  }

  public playSirenPulse(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(660, t);
    osc.frequency.linearRampToValueAtTime(980, t + 0.32);
    osc.frequency.linearRampToValueAtTime(660, t + 0.64);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1100;
    f.Q.value = 2.0;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.065, t + 0.05);
    g.gain.setValueAtTime(0.06, t + 0.56);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
    osc.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.7);
  }

  public playMissionComplete(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = this.ctx.currentTime;
    notes.forEach((n, i) => {
      const t = now + i * 0.11;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  public playFootstep(sprint: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = sprint ? 620 : 480;
    f.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(sprint ? 0.07 : 0.045, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.06);
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
