/**
 * Party voice chat for the online rooms.
 *
 * Audio goes peer-to-peer with WebRTC (mesh) between players in the same
 * room; only the small signaling messages (hello/offer/answer/ICE/talking)
 * travel over the existing free MQTT room topic, so voice is automatically
 * scoped to the room code. Free public STUN servers help peers find each
 * other. There is no TURN relay (that needs a paid/account server), so on
 * some strict networks/NATs a call may fail to connect; the game stays
 * playable and the UI says so in Arabic.
 *
 * Privacy: the microphone is requested only when the player taps
 * «ادخل الصوت». Nothing is recorded or stored; audio flows directly
 * between the players' devices.
 */

export type VoiceStatus = 'off' | 'joining' | 'on' | 'error';

export interface VoiceSnapshot {
  status: VoiceStatus;
  muted: boolean;
  /** Names of players currently talking (including self when unmuted). */
  talkingNames: string[];
  /** How many voice peers are connected (excluding self). */
  peerCount: number;
  error: string;
}

type SignalData =
  | { t: 'hello' }
  | { t: 'bye' }
  | { t: 'talk'; on: boolean }
  | { t: 'offer'; sdp: string }
  | { t: 'answer'; sdp: string }
  | { t: 'ice'; candidate: RTCIceCandidateInit };

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

// Mesh audio: every player connects to every other, so cap voice peers.
const MAX_VOICE_PEERS = 10;

interface VoicePeer {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  name: string;
  makingOffer: boolean;
  ignoreOffer: boolean;
}

export class VoiceChat {
  private myId: string;
  private sendSignal: (to: string, data: SignalData) => void;
  private onChange: () => void;

  public status: VoiceStatus = 'off';
  public muted = false;
  public error = '';

  private stream: MediaStream | null = null;
  private peers = new Map<string, VoicePeer>();
  private talking = new Map<string, string>(); // peerId -> name
  private selfTalking = false;
  private audioCtx: AudioContext | null = null;
  private analyserTimer: number | null = null;
  private disposed = false;

  constructor(
    myId: string,
    sendSignal: (to: string, data: SignalData) => void,
    onChange: () => void
  ) {
    this.myId = myId;
    this.sendSignal = sendSignal;
    this.onChange = onChange;
  }

  public snapshot(selfName: string): VoiceSnapshot {
    const names = [...this.talking.values()];
    if (this.selfTalking && !this.muted && this.status === 'on') names.unshift(selfName);
    return {
      status: this.status,
      muted: this.muted,
      talkingNames: names,
      peerCount: this.peers.size,
      error: this.error,
    };
  }

  /** Join voice: asks for the mic (only ever called from a tap). */
  public async join(): Promise<void> {
    if (this.status === 'on' || this.status === 'joining' || this.disposed) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      this.fail('المتصفح ما يدعم الصوت. جرّب Chrome أو Safari محدّث.');
      return;
    }
    this.status = 'joining';
    this.error = '';
    this.onChange();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch {
      this.fail('ما قدرنا نشغّل المايك. اسمح للمتصفح باستخدام المايكروفون وحاول مرة ثانية.');
      return;
    }
    if (this.disposed) {
      this.stopTracks();
      return;
    }
    this.status = 'on';
    this.muted = false;
    this.startTalkDetection();
    this.announce();
    this.onChange();
  }

  /** Leave voice completely (mic off, peers closed). */
  public leave(): void {
    if (this.status === 'on') this.sendSignal('*', { t: 'bye' });
    this.teardown();
    this.status = 'off';
    this.error = '';
    this.onChange();
  }

  public toggleMute(): void {
    if (this.status !== 'on' || !this.stream) return;
    this.muted = !this.muted;
    for (const track of this.stream.getAudioTracks()) track.enabled = !this.muted;
    if (this.muted && this.selfTalking) {
      this.selfTalking = false;
      this.sendSignal('*', { t: 'talk', on: false });
    }
    this.onChange();
  }

  /** Tell the room we are in voice (on join and after reconnect/room switch). */
  public announce(): void {
    if (this.status === 'on') this.sendSignal('*', { t: 'hello' });
  }

  /** Room changed: drop old peers but keep the mic; re-announce when back online. */
  public roomChanged(): void {
    for (const id of [...this.peers.keys()]) this.closePeer(id);
    this.talking.clear();
    this.onChange();
  }

  public peerLeft(id: string): void {
    this.closePeer(id);
    if (this.talking.delete(id)) this.onChange();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.status === 'on') {
      try {
        this.sendSignal('*', { t: 'bye' });
      } catch {
        /* ignore */
      }
    }
    this.teardown();
    this.status = 'off';
  }

  // ---------- signaling ----------

  public async handleSignal(fromId: string, fromName: string, raw: unknown): Promise<void> {
    if (this.disposed || fromId === this.myId) return;
    const data = raw as SignalData | null;
    if (!data || typeof data !== 'object' || typeof data.t !== 'string') return;

    if (data.t === 'bye') {
      this.peerLeft(fromId);
      return;
    }
    if (data.t === 'talk') {
      if (data.on === true) this.talking.set(fromId, fromName);
      else this.talking.delete(fromId);
      this.onChange();
      return;
    }
    // Everything below needs us to be in voice too.
    if (this.status !== 'on' || !this.stream) return;

    if (data.t === 'hello') {
      // Someone (new) is in voice: we offer to them. If we already have a
      // peer for them, answer their hello so they can (re)connect to us.
      if (!this.peers.has(fromId) && this.peers.size >= MAX_VOICE_PEERS) return;
      const peer = this.ensurePeer(fromId, fromName);
      await this.makeOffer(fromId, peer);
      return;
    }

    if (data.t === 'offer' || data.t === 'answer') {
      if (typeof data.sdp !== 'string' || data.sdp.length > 20000) return;
      if (!this.peers.has(fromId) && this.peers.size >= MAX_VOICE_PEERS) return;
      const peer = this.ensurePeer(fromId, fromName);
      const pc = peer.pc;
      try {
        if (data.t === 'offer') {
          // Perfect-negotiation glare handling: the peer with the larger id
          // is "polite" and rolls its own offer back; the other ignores.
          const collision = peer.makingOffer || pc.signalingState !== 'stable';
          peer.ignoreOffer = collision && this.myId < fromId;
          if (peer.ignoreOffer) return;
          if (collision) await pc.setLocalDescription({ type: 'rollback' });
          await pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
          await pc.setLocalDescription();
          if (pc.localDescription) {
            this.sendSignal(fromId, { t: 'answer', sdp: pc.localDescription.sdp });
          }
        } else {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
          }
        }
      } catch {
        /* a failed negotiation just means no audio with that peer */
      }
      return;
    }

    if (data.t === 'ice') {
      const peer = this.peers.get(fromId);
      if (!peer || !data.candidate || typeof data.candidate !== 'object') return;
      try {
        await peer.pc.addIceCandidate(data.candidate);
      } catch {
        if (!peer.ignoreOffer) {
          /* candidate for a rolled-back offer: safe to drop */
        }
      }
    }
  }

  // ---------- peers ----------

  private ensurePeer(id: string, name: string): VoicePeer {
    const existing = this.peers.get(id);
    if (existing) {
      existing.name = name;
      return existing;
    }
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const audio = document.createElement('audio');
    audio.autoplay = true;
    // iOS Safari needs playsInline-style inline playback for media elements.
    audio.setAttribute('playsinline', 'true');
    const peer: VoicePeer = { pc, audio, name, makingOffer: false, ignoreOffer: false };
    this.peers.set(id, peer);

    if (this.stream) {
      for (const track of this.stream.getAudioTracks()) pc.addTrack(track, this.stream);
    }
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(id, { t: 'ice', candidate: ev.candidate.toJSON() });
      }
    };
    pc.ontrack = (ev) => {
      const [remote] = ev.streams;
      if (remote && audio.srcObject !== remote) {
        audio.srcObject = remote;
        // Speaker output: play immediately; if the browser blocks it,
        // the next tap on the mic button retries via resumeAudio().
        audio.play().catch(() => undefined);
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(id);
        this.onChange();
      } else if (pc.connectionState === 'connected') {
        this.onChange();
      }
    };
    this.onChange();
    return peer;
  }

  private async makeOffer(id: string, peer: VoicePeer): Promise<void> {
    const pc = peer.pc;
    if (pc.signalingState !== 'stable' || peer.makingOffer) return;
    try {
      peer.makingOffer = true;
      await pc.setLocalDescription();
      if (pc.localDescription) {
        this.sendSignal(id, { t: 'offer', sdp: pc.localDescription.sdp });
      }
    } catch {
      /* ignore */
    } finally {
      peer.makingOffer = false;
    }
  }

  private closePeer(id: string): void {
    const peer = this.peers.get(id);
    if (!peer) return;
    this.peers.delete(id);
    try {
      peer.pc.onicecandidate = null;
      peer.pc.ontrack = null;
      peer.pc.onconnectionstatechange = null;
      peer.pc.close();
    } catch {
      /* ignore */
    }
    try {
      peer.audio.pause();
      peer.audio.srcObject = null;
    } catch {
      /* ignore */
    }
  }

  /** Retry blocked audio playback + resume the analyser (call from a tap). */
  public resumeAudio(): void {
    for (const peer of this.peers.values()) {
      if (peer.audio.srcObject) peer.audio.play().catch(() => undefined);
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => undefined);
    }
  }

  // ---------- local talking detection ----------

  private startTalkDetection(): void {
    if (!this.stream) return;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.audioCtx = new Ctor();
      const source = this.audioCtx.createMediaStreamSource(this.stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      let quietTicks = 0;
      this.analyserTimer = window.setInterval(() => {
        if (this.status !== 'on') return;
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / buf.length);
        const talkingNow = !this.muted && rms > 0.035;
        if (talkingNow) {
          quietTicks = 0;
          if (!this.selfTalking) {
            this.selfTalking = true;
            this.sendSignal('*', { t: 'talk', on: true });
            this.onChange();
          }
        } else if (this.selfTalking) {
          // Hold the indicator briefly so it does not flicker between words.
          if (++quietTicks >= 4) {
            this.selfTalking = false;
            this.sendSignal('*', { t: 'talk', on: false });
            this.onChange();
          }
        }
      }, 150);
    } catch {
      /* talking indicator is best-effort; audio itself still works */
    }
  }

  private stopTracks(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
  }

  private teardown(): void {
    for (const id of [...this.peers.keys()]) this.closePeer(id);
    this.talking.clear();
    this.selfTalking = false;
    if (this.analyserTimer !== null) {
      window.clearInterval(this.analyserTimer);
      this.analyserTimer = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
    this.stopTracks();
    this.muted = false;
  }

  private fail(message: string): void {
    this.teardown();
    this.status = 'error';
    this.error = message;
    this.onChange();
  }
}
