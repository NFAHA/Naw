#!/usr/bin/env python3
"""Read APEX DROP: RIYADH visitor names live (private to Le).
Usage: read-visitor-names.py [listen-seconds]  (default 4)

The game publishes one retained MQTT message per browser to
apex-drop-riyadh/le-visitors-8f42kq/<browser-id> on broker.emqx.io
(payload {"name": ..., "at": ISO}). This subscribes over WSS (through
the https_proxy env if set) and prints a JSON list, newest first.
See VISITORS.md. Stdlib only.
"""
import socket, ssl, base64, os, struct, time, urllib.parse, json, sys, threading

TOPIC = 'apex-drop-riyadh/le-visitors-8f42kq/#'
BROKERS = [('broker.emqx.io', 8084), ('broker.hivemq.com', 8884), ('test.mosquitto.org', 8081)]

def enc_len(n):
    out = b''
    while True:
        b = n % 128; n //= 128
        if n: b |= 0x80
        out += bytes([b])
        if not n: return out

def enc_str(s):
    b = s.encode(); return len(b).to_bytes(2, 'big') + b

def packet(t, payload):
    return bytes([t]) + enc_len(len(payload)) + payload

def ws_send(s, data):
    mask = os.urandom(4); ln = len(data); hdr = bytes([0x82])
    if ln < 126: hdr += bytes([0x80 | ln])
    elif ln < 65536: hdr += bytes([0x80 | 126]) + struct.pack('>H', ln)
    else: hdr += bytes([0x80 | 127]) + struct.pack('>Q', ln)
    s.sendall(hdr + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

def ws_recv(s, buf):
    while len(buf) < 2:
        d = s.recv(65536)
        if not d: raise EOFError
        buf += d
    ln = buf[1] & 0x7f; off = 2
    if ln == 126:
        while len(buf) < 4: buf += s.recv(65536)
        ln = struct.unpack('>H', buf[2:4])[0]; off = 4
    elif ln == 127:
        while len(buf) < 10: buf += s.recv(65536)
        ln = struct.unpack('>Q', buf[2:10])[0]; off = 10
    while len(buf) < off + ln:
        d = s.recv(65536)
        if not d: raise EOFError
        buf += d
    return buf[off:off + ln], buf[off + ln:]

def parse_publish(msg, out):
    # MQTT PUBLISH QoS0: header, remaining len, topic, payload
    i = 1
    while msg[i] & 0x80: i += 1
    i += 1
    tlen = struct.unpack('>H', msg[i:i + 2])[0]; i += 2
    topic = msg[i:i + tlen].decode(errors='replace'); i += tlen
    try:
        data = json.loads(msg[i:].decode())
        out.append({'id': topic.rsplit('/', 1)[-1], 'name': data.get('name', ''), 'at': data.get('at', '')})
    except Exception:
        pass

def listen(HOST, PORT, secs, out):
    proxy = (os.environ.get('https_proxy') or os.environ.get('HTTPS_PROXY')
             or os.environ.get('all_proxy') or os.environ.get('ALL_PROXY'))
    if not proxy:
        try:
            for line in open('/etc/environment'):
                if line.lower().startswith(('https_proxy=', 'all_proxy=')):
                    proxy = line.split('=', 1)[1].strip().strip('"').strip("'")
                    break
        except OSError:
            pass
    if proxy:
        u = urllib.parse.urlparse(proxy)
        raw = socket.create_connection((u.hostname, u.port), timeout=8)
        auth = ''
        if u.username:
            cred = f"{urllib.parse.unquote(u.username)}:{urllib.parse.unquote(u.password or '')}"
            auth = 'Proxy-Authorization: Basic ' + base64.b64encode(cred.encode()).decode() + '\r\n'
        raw.sendall(f"CONNECT {HOST}:{PORT} HTTP/1.1\r\nHost: {HOST}:{PORT}\r\n{auth}\r\n".encode())
        resp = b''
        while b'\r\n\r\n' not in resp: resp += raw.recv(4096)
        if b' 200 ' not in resp.split(b'\r\n')[0]:
            return
    else:
        raw = socket.create_connection((HOST, PORT), timeout=8)
    s = ssl.create_default_context().wrap_socket(raw, server_hostname=HOST)
    s.settimeout(secs + 6)
    key = base64.b64encode(os.urandom(16)).decode()
    s.sendall((f"GET /mqtt HTTP/1.1\r\nHost: {HOST}:{PORT}\r\nUpgrade: websocket\r\n"
               f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n"
               f"Sec-WebSocket-Protocol: mqtt\r\n\r\n").encode())
    resp = b''
    while b'\r\n\r\n' not in resp: resp += s.recv(4096)
    buf = resp.split(b'\r\n\r\n', 1)[1]
    ws_send(s, packet(0x10, enc_str('MQTT') + bytes([4, 2, 0, 30]) + enc_str('le-visitor-reader-' + HOST.split('.')[1] + '-' + str(os.getpid()))))
    msg, buf = ws_recv(s, buf)  # CONNACK
    ws_send(s, packet(0x82, (1).to_bytes(2, 'big') + enc_str(TOPIC) + bytes([0])))
    end = time.time() + secs
    try:
        while time.time() < end:
            msg, buf = ws_recv(s, buf)
            if msg and (msg[0] & 0xF0) == 0x30:
                parse_publish(msg, out)
    except Exception:
        pass
def main():
    secs = float(sys.argv[1]) if len(sys.argv) > 1 else 4
    out = []
    threads = [threading.Thread(target=lambda h=h, p=p: _safe(h, p, secs, out), daemon=True) for h, p in BROKERS]
    for t in threads: t.start()
    for t in threads: t.join(secs + 10)
    # dedupe by (id, at), keep newest first
    seen = {}
    for e in out:
        seen[(e.get('id'), e.get('at'))] = e
    result = sorted(seen.values(), key=lambda x: x.get('at', ''), reverse=True)
    print(json.dumps(result, ensure_ascii=False))

def _safe(host, port, secs, out):
    try:
        listen(host, port, secs, out)
    except Exception:
        pass

if __name__ == '__main__':
    main()
