/**
 * Free, account-free online multiplayer for the static GitHub Pages build.
 *
 * Transport: MQTT 3.1.1 over secure WebSocket to a public broker
 * (EMQX / HiveMQ / Mosquitto public test brokers, with automatic fallback).
 * No account, no API key, no personal data: players only broadcast their
 * chosen display name and in-game position inside one game room topic.
 *
 * Safety notes: the broker is public, so every incoming message is strictly
 * validated (id/name shape, finite in-world coordinates, enum fields),
 * rate-limited per player, and the room is capped. Malformed or flooding
 * messages are dropped. Nothing sensitive is ever sent.
 */

import { CharacterHatId, CharacterOutfitId, WeaponId } from './types';

export type OnlineStatus = 'connecting' | 'online' | 'offline';

export interface PlayerStateMsg {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  driving: boolean;
  vehicleId: string;
  vehicleColor: string;
  weapon: WeaponId;
  swingSeq: number;
  outfitId: CharacterOutfitId;
  hatId: CharacterHatId;
}

export interface HitMsg {
  fromId: string;
  fromName: string;
  targetId: string;
  weapon: WeaponId;
}

export interface ChatMsg {
  id: string;
  fromId: string;
  fromName: string;
  text: string;
}

interface Callbacks {
  onStatus: (status: OnlineStatus) => void;
  onPeerState: (state: PlayerStateMsg) => void;
  onPeerLeave: (id: string) => void;
  onHit: (hit: HitMsg) => void;
  onChat: (chat: ChatMsg) => void;
  /** WebRTC voice signaling from a peer in the same room. */
  onSignal: (fromId: string, fromName: string, data: unknown) => void;
}

const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

// Public quick-join room (everyone without a code meets here).
const PUBLIC_TOPIC = 'apex-drop-riyadh/le-room-8f42kq/players';
// Private rooms are scoped by their 6-character code, Among Us style:
// only players who entered the same code share a topic and see each other.
const ROOM_KEY = 'apex-drop-room-code';
// Unambiguous alphabet: no I/L/O/0/1 so codes are easy to read and type.
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return code;
}

export function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return null;
  for (const ch of code) if (!CODE_CHARS.includes(ch)) return null;
  return code;
}

function topicForRoom(code: string | null): string {
  return code ? `apex-drop-riyadh/room-${code}/players` : PUBLIC_TOPIC;
}

function loadRoomCode(): string | null {
  try {
    const fromUrl = normalizeRoomCode(new URLSearchParams(window.location.search).get('room'));
    if (fromUrl) return fromUrl;
    return normalizeRoomCode(window.localStorage.getItem(ROOM_KEY));
  } catch {
    return null;
  }
}
export const MAX_PEERS = 24;
const NAME_KEY = 'apex-drop-player-name';

const OUTFITS: CharacterOutfitId[] = [
  'crown_black',
  'saudi_thobe',
  'royal_navy',
  'desert_sand',
  'emerald_ksa',
  'crimson_drift',
];
const HATS: CharacterHatId[] = ['none', 'ghutra', 'shemagh', 'cap_black', 'cap_gold', 'bucket_hat'];

export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'لاعب';
  const clean = raw
    .replace(/[<>&"'`\\]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 16);
  return clean.length > 0 ? clean : 'لاعب';
}

const BLOCKED_CHAT_TERMS = ['http://', 'https://', 'www.', '.com', '.net', '.org', 'discord.gg'];

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let clean = raw
    .replace(/[<>&"'`\\]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (BLOCKED_CHAT_TERMS.some((term) => lower.includes(term))) {
    clean = '[تم حجب الرابط لحماية اللاعبين]';
  }
  return clean;
}

function randomId(): string {
  let s = '';
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 12; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `p-${s}`;
}

function loadName(): string {
  try {
    const saved = window.localStorage.getItem(NAME_KEY);
    if (saved) return sanitizeName(saved);
  } catch {
    /* storage unavailable */
  }
  return `لاعب ${Math.floor(100 + Math.random() * 900)}`;
}

// ---------- minimal MQTT 3.1.1 codec (QoS 0 only) ----------

function encodeRemainingLength(len: number): number[] {
  const out: number[] = [];
  let v = len;
  do {
    let b = v % 128;
    v = Math.floor(v / 128);
    if (v > 0) b |= 0x80;
    out.push(b);
  } while (v > 0);
  return out;
}

function encodeString(s: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(s));
  return [(bytes.length >> 8) & 0xff, bytes.length & 0xff, ...bytes];
}

function packet(headerByte: number, body: number[]): Uint8Array<ArrayBuffer> {
  return new Uint8Array([headerByte, ...encodeRemainingLength(body.length), ...body]);
}

function buildConnect(clientId: string, topic: string, willPayload: string): Uint8Array<ArrayBuffer> {
  // flags: clean session (0x02) + will flag (0x04), will QoS 0, will not retained
  const body = [
    ...encodeString('MQTT'),
    4, // protocol level 3.1.1
    0x02 | 0x04,
    0,
    30, // keepalive seconds
    ...encodeString(clientId),
    ...encodeString(topic),
    ...encodeString(willPayload),
  ];
  return packet(0x10, body);
}

function buildSubscribe(topic: string): Uint8Array<ArrayBuffer> {
  return packet(0x82, [0, 1, ...encodeString(topic), 0]);
}

function buildPublish(topic: string, payload: string): Uint8Array<ArrayBuffer> {
  return packet(0x30, [...encodeString(topic), ...Array.from(new TextEncoder().encode(payload))]);
}

const PINGREQ = new Uint8Array([0xc0, 0x00]);
const DISCONNECT = new Uint8Array([0xe0, 0x00]);

// ---------- client ----------

export class MultiplayerClient {
  public readonly id = randomId();
  public name: string;
  public status: OnlineStatus = 'offline';
  /** Current private room code, or null for the public quick-join room. */
  public roomCode: string | null;

  private cb: Callbacks;
  private ws: WebSocket | null = null;
  private brokerIndex = 0;
  private buffer = new Uint8Array(0);
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectDelay = 2000;
  private disposed = false;
  private lastAcceptedAt = new Map<string, number>();
  private signalTimes = new Map<string, number[]>();
  private knownPeers = new Set<string>();
  private intentionalClose = false;

  constructor(cb: Callbacks) {
    this.cb = cb;
    this.name = loadName();
    this.roomCode = loadRoomCode();
  }

  public connect(): void {
    if (this.disposed || this.ws) return;
    this.setStatus('connecting');
    const url = BROKERS[this.brokerIndex % BROKERS.length];
    let ws: WebSocket;
    try {
      ws = new WebSocket(url, 'mqtt');
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    this.buffer = new Uint8Array(0);

    ws.onopen = () => {
      const will = JSON.stringify({ k: 'leave', id: this.id });
      ws.send(buildConnect(`apex-${this.id}`, topicForRoom(this.roomCode), will));
    };
    ws.onmessage = (ev: MessageEvent) => {
      if (ev.data instanceof ArrayBuffer) this.onBytes(new Uint8Array(ev.data));
    };
    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    };
    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      this.stopPing();
      if (this.intentionalClose) {
        this.intentionalClose = false;
        return;
      }
      if (!this.disposed) {
        this.brokerIndex++;
        this.setStatus('offline');
        this.scheduleReconnect();
      }
    };
  }

  public setName(name: string): void {
    this.name = sanitizeName(name);
    try {
      window.localStorage.setItem(NAME_KEY, this.name);
    } catch {
      /* ignore */
    }
  }

  /** Switch rooms (null = public). Reconnects so will/subscribe use the new topic. */
  public setRoom(code: string | null): void {
    const next = code === null ? null : normalizeRoomCode(code);
    if (code !== null && next === null) return;
    if (next === this.roomCode) return;
    // Say goodbye to the old room, then forget its players.
    this.send(JSON.stringify({ k: 'leave', id: this.id }));
    for (const peerId of this.knownPeers) this.cb.onPeerLeave(peerId);
    this.knownPeers.clear();
    this.lastAcceptedAt.clear();
    this.roomCode = next;
    try {
      if (next) window.localStorage.setItem(ROOM_KEY, next);
      else window.localStorage.removeItem(ROOM_KEY);
    } catch {
      /* ignore */
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPing();
    if (this.ws) {
      this.intentionalClose = true;
      const old = this.ws;
      this.ws = null;
      try {
        if (old.readyState === WebSocket.OPEN) old.send(DISCONNECT);
        old.close();
      } catch {
        /* ignore */
      }
    }
    this.setStatus('offline');
    if (!this.disposed) this.connect();
  }

  public publishState(state: Omit<PlayerStateMsg, 'id' | 'name'>): void {
    this.send(JSON.stringify({ k: 's', id: this.id, name: this.name, ...state }));
  }

  /** Voice signaling: to='*' broadcasts to the room, else one peer. */
  public publishSignal(to: string, data: unknown): void {
    this.send(JSON.stringify({ k: 'sig', from: this.id, name: this.name, to, d: data }));
  }

  public publishHit(targetId: string, weapon: WeaponId): void {
    this.send(
      JSON.stringify({ k: 'hit', fromId: this.id, fromName: this.name, targetId, weapon })
    );
  }

  public publishChat(rawText: string): ChatMsg | null {
    const text = sanitizeChatText(rawText);
    if (!text) return null;
    const id = `${this.id}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const msg: ChatMsg = { id, fromId: this.id, fromName: this.name, text };
    this.send(JSON.stringify({ k: 'chat', ...msg }));
    return msg;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.stopPing();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send(JSON.stringify({ k: 'leave', id: this.id }));
      try {
        this.ws.send(DISCONNECT);
      } catch {
        /* ignore */
      }
    }
    try {
      this.ws?.close();
    } catch {
      /* ignore */
    }
    this.ws = null;
  }

  private setStatus(status: OnlineStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.cb.onStatus(status);
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectDelay);
    this.reconnectDelay = Math.min(15000, this.reconnectDelay * 1.6);
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(PINGREQ);
        } catch {
          /* ignore */
        }
      }
    }, 20000);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private send(payload: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || this.status !== 'online') return;
    try {
      this.ws.send(buildPublish(topicForRoom(this.roomCode), payload));
    } catch {
      /* ignore */
    }
  }

  private onBytes(chunk: Uint8Array): void {
    const merged = new Uint8Array(this.buffer.length + chunk.length);
    merged.set(this.buffer);
    merged.set(chunk, this.buffer.length);
    this.buffer = merged;

    for (;;) {
      if (this.buffer.length < 2) return;
      // decode remaining length
      let multiplier = 1;
      let remaining = 0;
      let idx = 1;
      let digit = 0;
      do {
        if (idx >= this.buffer.length) return;
        digit = this.buffer[idx++];
        remaining += (digit & 0x7f) * multiplier;
        multiplier *= 128;
        if (multiplier > 128 * 128 * 128) {
          this.buffer = new Uint8Array(0);
          return;
        }
      } while ((digit & 0x80) !== 0);

      if (remaining > 65536) {
        this.buffer = new Uint8Array(0);
        return;
      }
      if (this.buffer.length < idx + remaining) return;

      const header = this.buffer[0];
      const body = this.buffer.slice(idx, idx + remaining);
      this.buffer = this.buffer.slice(idx + remaining);
      this.onPacket(header >> 4, body);
    }
  }

  private onPacket(type: number, body: Uint8Array): void {
    if (type === 2) {
      // CONNACK
      if (body.length >= 2 && body[1] === 0) {
        this.reconnectDelay = 2000;
        this.setStatus('online');
        this.ws?.send(buildSubscribe(topicForRoom(this.roomCode)));
        this.startPing();
      } else {
        this.ws?.close();
      }
      return;
    }
    if (type !== 3 || body.length < 2) return; // only PUBLISH matters
    const topicLen = (body[0] << 8) | body[1];
    if (body.length < 2 + topicLen) return;
    const topic = new TextDecoder().decode(body.slice(2, 2 + topicLen));
    if (topic !== topicForRoom(this.roomCode)) return; // other room: ignore
    const payload = new TextDecoder().decode(body.slice(2 + topicLen));
    if (payload.length > 24576) return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(payload) as Record<string, unknown>;
    } catch {
      return;
    }
    this.onMessage(msg);
  }

  private rateOk(id: string, minGapMs: number): boolean {
    const now = Date.now();
    const last = this.lastAcceptedAt.get(id) ?? 0;
    if (now - last < minGapMs) return false;
    this.lastAcceptedAt.set(id, now);
    return true;
  }

  private signalRateOk(id: string): boolean {
    const now = Date.now();
    const times = (this.signalTimes.get(id) ?? []).filter((t) => now - t < 10000);
    if (times.length >= 90) {
      this.signalTimes.set(id, times);
      return false;
    }
    times.push(now);
    this.signalTimes.set(id, times);
    return true;
  }

  private onMessage(msg: Record<string, unknown>): void {
    const kind = msg.k;

    if (kind === 'leave') {
      const id = msg.id;
      if (typeof id === 'string' && id !== this.id && this.knownPeers.has(id)) {
        this.knownPeers.delete(id);
        this.cb.onPeerLeave(id);
      }
      return;
    }

    if (kind === 'hit') {
      const { fromId, targetId, weapon } = msg;
      if (
        typeof fromId === 'string' &&
        fromId !== this.id &&
        targetId === this.id &&
        (weapon === 'cane' || weapon === 'slipper') &&
        this.rateOk(`hit:${fromId}`, 400)
      ) {
        this.cb.onHit({
          fromId,
          fromName: sanitizeName(msg.fromName),
          targetId,
          weapon,
        });
      }
      return;
    }

    if (kind === 'chat') {
      const { fromId, id } = msg;
      if (
        typeof fromId === 'string' &&
        fromId !== this.id &&
        /^p-[a-z0-9]{6,20}$/.test(fromId) &&
        typeof id === 'string' &&
        this.rateOk(`chat:${fromId}`, 1000)
      ) {
        const text = sanitizeChatText(msg.text);
        if (text) {
          this.cb.onChat({
            id: id.slice(0, 48),
            fromId,
            fromName: sanitizeName(msg.fromName),
            text,
          });
        }
      }
      return;
    }

    if (kind === 'sig') {
      const from = msg.from;
      if (
        typeof from === 'string' &&
        from !== this.id &&
        /^p-[a-z0-9]{6,20}$/.test(from) &&
        (msg.to === '*' || msg.to === this.id) &&
        this.signalRateOk(from)
      ) {
        this.cb.onSignal(from, sanitizeName(msg.name), msg.d);
      }
      return;
    }

    if (kind !== 's') return;
    const id = msg.id;
    if (typeof id !== 'string' || id === this.id || !/^p-[a-z0-9]{6,20}$/.test(id)) return;
    if (!this.knownPeers.has(id) && this.knownPeers.size >= MAX_PEERS) return;
    if (!this.rateOk(id, 60)) return;

    const num = (v: unknown, min: number, max: number): number | null =>
      typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
    const x = num(msg.x, -2000, 2000);
    const y = num(msg.y, -5, 60);
    const z = num(msg.z, -2000, 2000);
    const yaw = num(msg.yaw, -Math.PI * 4, Math.PI * 4);
    if (x === null || y === null || z === null || yaw === null) return;

    const weapon: WeaponId = msg.weapon === 'slipper' ? 'slipper' : 'cane';
    const outfitId = OUTFITS.includes(msg.outfitId as CharacterOutfitId)
      ? (msg.outfitId as CharacterOutfitId)
      : 'crown_black';
    const hatId = HATS.includes(msg.hatId as CharacterHatId)
      ? (msg.hatId as CharacterHatId)
      : 'none';
    const vehicleId =
      typeof msg.vehicleId === 'string' && /^[a-z0-9_-]{1,40}$/.test(msg.vehicleId)
        ? msg.vehicleId
        : '';
    const vehicleColor =
      typeof msg.vehicleColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.vehicleColor)
        ? msg.vehicleColor
        : '#facc15';
    const swingSeq =
      typeof msg.swingSeq === 'number' && Number.isInteger(msg.swingSeq) && msg.swingSeq >= 0
        ? msg.swingSeq
        : 0;

    this.knownPeers.add(id);
    this.cb.onPeerState({
      id,
      name: sanitizeName(msg.name),
      x,
      y,
      z,
      yaw,
      driving: msg.driving === true,
      vehicleId,
      vehicleColor,
      weapon,
      swingSeq,
      outfitId,
      hatId,
    });
  }
}
