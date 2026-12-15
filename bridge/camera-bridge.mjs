#!/usr/bin/env node
/*
 * Tatweer reception-camera bridge.
 *
 * The console runs on Vercel, so it can never reach a camera on 192.168.x.x.
 * This process runs on the reception PC inside the gym, talks to the camera on
 * the local network, and serves the console what it needs over loopback:
 *
 *   GET  /health        bridge + camera state, last frame time, last error
 *   GET  /snapshot.jpg  a fresh JPEG pulled from the camera right now
 *   POST /test          try the settings from the form before saving them
 *   GET  /discover      ONVIF WS-Discovery on the local network
 *   GET  /              a small status page for whoever is at that PC
 *
 * It reads its settings from the console with a device key, keeps retrying when
 * the camera drops off, and reports state back so the console can show the truth
 * instead of guessing. No dependencies: node + ffmpeg only.
 */
import http from 'node:http';
import dgram from 'node:dgram';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const VERSION = '1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- brand table
// One place for the RTSP paths of the brands the console offers. The bridge
// walks them in order and keeps the first one that actually yields a frame.
const BRANDS = {
  hikvision: { label: 'Hikvision', port: 554, paths: ['/Streaming/Channels/101', '/Streaming/Channels/102', '/h264/ch1/main/av_stream', '/ISAPI/Streaming/Channels/101'] },
  dahua: { label: 'Dahua', port: 554, paths: ['/cam/realmonitor?channel=1&subtype=0', '/cam/realmonitor?channel=1&subtype=1'] },
  uniview: { label: 'Uniview', port: 554, paths: ['/media/video1', '/media/video2'] },
  tapo: { label: 'TP-Link Tapo', port: 554, paths: ['/stream1', '/stream2'] },
  reolink: { label: 'Reolink', port: 554, paths: ['/h264Preview_01_main', '/h264Preview_01_sub', '/Preview_01_main'] },
  imou: { label: 'Imou', port: 554, paths: ['/cam/realmonitor?channel=1&subtype=0', '/cam/realmonitor?channel=1&subtype=1'] },
  ezviz: { label: 'Ezviz', port: 554, paths: ['/Streaming/Channels/101', '/Streaming/Channels/102', '/h264/ch1/main/av_stream'] },
  axis: { label: 'Axis', port: 554, paths: ['/axis-media/media.amp', '/axis-media/media.amp?videocodec=h264'] },
  amcrest: { label: 'Amcrest', port: 554, paths: ['/cam/realmonitor?channel=1&subtype=0', '/cam/realmonitor?channel=1&subtype=1'] },
  xiaomi: { label: 'Xiaomi', port: 554, paths: ['/live/ch0', '/stream1', '/cam/realmonitor?channel=1&subtype=0'] },
  foscam: { label: 'Foscam', port: 554, paths: ['/videoMain', '/bestsched.cgi', '/videoSub'] },
  generic: { label: 'عام / ONVIF', port: 554, paths: [] }
};

// Tried after the brand's own paths, so an unusual camera still gets a chance.
const FALLBACK_PATHS = [
  '/', '/stream1', '/live', '/h264', '/media/video1', '/videoMain',
  '/cam/realmonitor?channel=1&subtype=0', '/Streaming/Channels/101',
  '/axis-media/media.amp', '/onvif1', '/live/ch0'
];

function brandPaths(brandKey) {
  const brand = BRANDS[brandKey] || BRANDS.generic;
  return brand.paths.length ? brand.paths : FALLBACK_PATHS;
}

function rtspUrl({ host, port, username, password, rtspPath }) {
  const user = encodeURIComponent(String(username || ''));
  const pass = encodeURIComponent(String(password || ''));
  const auth = user || pass ? `${user}:${pass}@` : '';
  const clean = String(rtspPath || '/');
  const withSlash = clean.startsWith('/') || clean.startsWith('?') ? clean : `/${clean}`;
  return `rtsp://${auth}${host}:${Number(port) || 554}${withSlash}`;
}

// ffmpeg repeats the input URL in its errors, credentials included, and that
// text reaches the console. Strip the userinfo out of every URL in the string.
function redact(text) {
  return String(text || '')
    .replace(/\b(rtsp|rtsps|http|https):\/\/[^\s/@]*@/gi, '$1://***:***@')
    .replace(/([?&]password=)[^&\s]+/gi, '$1***');
}

// ------------------------------------------------------------------- logging
const LOG_FILE = process.env.BRIDGE_LOG
  || path.join(process.env.PROGRAMDATA || os.tmpdir(), 'tatweer-camera', 'bridge.log');

function log(level, message, extra) {
  const line = `${new Date().toISOString()} [${level}] ${message}${extra ? ' ' + JSON.stringify(extra) : ''}`;
  if (level === 'error') console.error(line); else console.log(line);
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    const size = fs.existsSync(LOG_FILE) ? fs.statSync(LOG_FILE).size : 0;
    if (size > 2 * 1024 * 1024) fs.renameSync(LOG_FILE, `${LOG_FILE}.1`);
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch (e) { /* logging must never take the bridge down */ }
}

// -------------------------------------------------------------------- config
function loadBridgeConfig() {
  const candidates = [
    process.env.BRIDGE_CONFIG,
    path.join(process.cwd(), 'bridge.config.json'),
    path.join(HERE, 'bridge.config.json'),
    path.join(process.env.PROGRAMDATA || '', 'tatweer-camera', 'bridge.config.json')
  ].filter(Boolean);
  let fileConfig = {};
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        fileConfig = JSON.parse(fs.readFileSync(file, 'utf8'));
        log('info', `config file: ${file}`);
        break;
      }
    } catch (e) {
      log('error', `config file unreadable: ${file}`, { error: e.message });
    }
  }
  const args = process.argv.slice(2);
  const flag = (name) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  return {
    systemUrl: (flag('system-url') || process.env.SYSTEM_URL || fileConfig.systemUrl || '').replace(/\/+$/, ''),
    deviceKey: flag('device-key') || process.env.DEVICE_KEY || fileConfig.deviceKey || '',
    port: Number(flag('port') || process.env.BRIDGE_PORT || fileConfig.port || 8787),
    ffmpeg: flag('ffmpeg') || process.env.FFMPEG_PATH || fileConfig.ffmpegPath || 'ffmpeg'
  };
}

const config = loadBridgeConfig();

// --------------------------------------------------------------------- state
const state = {
  version: VERSION,
  startedAt: new Date().toISOString(),
  facilityId: null,
  connected: false,
  lastFrameAt: null,
  lastAttemptAt: null,
  lastError: null,
  resolvedUrl: null,
  resolvedBrand: null,
  camera: null,
  snapshotIntervalSeconds: 30,
  frames: 0,
  failures: 0
};

// ---------------------------------------------------------------- ffmpeg I/O
function runFfmpeg(args, timeoutMs) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(config.ffmpeg, args, { windowsHide: true });
    } catch (e) {
      return resolve({ ok: false, error: `ffmpeg not found: ${e.message}` });
    }
    const out = [];
    const err = [];
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { child.kill('SIGKILL'); } catch (e) { /* already gone */ }
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, error: `timeout after ${timeoutMs}ms` }), timeoutMs);
    child.stdout.on('data', (c) => out.push(c));
    child.stderr.on('data', (c) => { if (err.length < 40) err.push(c); });
    child.on('error', (e) => finish({ ok: false, error: `ffmpeg spawn failed: ${e.message}` }));
    child.on('close', (code) => {
      const buffer = Buffer.concat(out);
      // ffmpeg echoes the input URL, credentials included. The console shows this
      // text, so the password is scrubbed before the error goes anywhere.
      const stderr = redact(Buffer.concat(err).toString('utf8'));
      if (buffer.length > 500) return finish({ ok: true, buffer });
      const reason = stderr.split('\n').filter(Boolean).slice(-2).join(' | ').replace(/\s+/g, ' ').slice(0, 160);
      finish({ ok: false, error: `no frame (exit ${code}) ${reason}`.trim() });
    });
  });
}

// One JPEG from the camera, right now. TCP because UDP over Wi-Fi drops frames.
async function grabSnapshot(url, timeoutMs = 12000) {
  const result = await runFfmpeg([
    '-hide_banner', '-loglevel', 'error',
    '-rtsp_transport', 'tcp',
    '-timeout', '8000000',
    '-i', url,
    '-frames:v', '1', '-q:v', '3', '-f', 'mjpeg', 'pipe:1'
  ], timeoutMs);
  if (!result.ok) return result;
  if (result.buffer[0] !== 0xff || result.buffer[1] !== 0xd8) {
    return { ok: false, error: 'ffmpeg returned data that is not a JPEG' };
  }
  return result;
}

// ------------------------------------------------------------------- ONVIF
function soapEnvelope(body) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:tds="http://www.onvif.org/ver10/device/wsdl" xmlns:trt="http://www.onvif.org/ver10/media/wsdl"><s:Body>${body}</s:Body></s:Envelope>`;
}

function xmlFirst(xml, tag) {
  const m = new RegExp(`<(?:[\\w.-]+:)?${tag}[^>]*>([\\s\\S]*?)</(?:[\\w.-]+:)?${tag}>`, 'i').exec(xml);
  return m ? m[1].trim() : null;
}

function xmlAll(xml, tag) {
  const out = [];
  const re = new RegExp(`<(?:[\\w.-]+:)?${tag}[^>]*>([\\s\\S]*?)</(?:[\\w.-]+:)?${tag}>`, 'gi');
  let m;
  while ((m = re.exec(xml))) out.push(m[1].trim());
  return out;
}

// WS-Discovery Probe on the local network. Multicast, so it only ever works
// from a machine inside the gym, which is exactly where the bridge runs.
function onvifDiscover({ timeoutMs = 3000 } = {}) {
  return new Promise((resolve) => {
    const found = new Map();
    let socket;
    try {
      socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    } catch (e) {
      return resolve({ ok: false, error: e.message, devices: [] });
    }
    const message = Buffer.from(
      '<?xml version="1.0" encoding="UTF-8"?>'
      + '<e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope" xmlns:w="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery" xmlns:dn="http://www.onvif.org/ver10/network/wsdl">'
      + '<e:Header><w:MessageID>uuid:' + crypto.randomUUID() + '</w:MessageID>'
      + '<w:To e:mustUnderstand="true">urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To>'
      + '<w:Action e:mustUnderstand="true">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action></e:Header>'
      + '<e:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></e:Body></e:Envelope>',
      'utf8'
    );
    const done = () => {
      try { socket.close(); } catch (e) { /* closed */ }
      resolve({ ok: true, devices: [...found.values()] });
    };
    const timer = setTimeout(done, timeoutMs);
    socket.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, error: e.message, devices: [] }); });
    socket.on('message', (msg, rinfo) => {
      const xml = msg.toString('utf8');
      const addrs = xmlAll(xml, 'XAddrs');
      for (const addr of (addrs[0] || '').split(/\s+/).filter(Boolean)) {
        const entry = {
          xaddr: addr,
          host: rinfo.address,
          name: xmlFirst(xml, 'Name') || null,
          scopes: (xmlFirst(xml, 'Scopes') || '').split(/\s+/).filter(Boolean)
        };
        const scopeName = entry.scopes.map((s) => (/name\/(.+)$/.exec(s) || [])[1]).filter(Boolean)[0];
        const scopeHardware = entry.scopes.map((s) => (/hardware\/(.+)$/.exec(s) || [])[1]).filter(Boolean)[0];
        entry.name = scopeName || scopeHardware || entry.name;
        found.set(addr, entry);
      }
    });
    socket.bind(() => {
      try {
        socket.setBroadcast(true);
        socket.send(message, 0, message.length, 3702, '239.255.255.250', (e) => {
          if (e) { clearTimeout(timer); resolve({ ok: false, error: e.message, devices: [] }); }
        });
      } catch (e) {
        clearTimeout(timer);
        resolve({ ok: false, error: e.message, devices: [] });
      }
    });
  });
}

// ONVIF GetProfiles + GetStreamUri, so an ONVIF camera hands us its own RTSP
// path instead of us guessing it.
async function onvifStreamUri(xaddr, username, password, timeoutMs = 6000) {
  const auth = Buffer.from(`${username}:${password}`).toString('base64');
  const post = async (body, action) => {
    const res = await fetch(xaddr, {
      method: 'POST',
      headers: {
        'content-type': 'application/soap+xml; charset=utf-8',
        soapaction: action,
        authorization: `Basic ${auth}`
      },
      body: soapEnvelope(body),
      signal: AbortSignal.timeout(timeoutMs)
    });
    return { status: res.status, text: await res.text() };
  };
  try {
    const profiles = await post('<trt:GetProfiles/>', '"http://www.onvif.org/ver10/media/wsdl/GetProfiles"');
    if (profiles.status >= 400) return { ok: false, error: `GetProfiles HTTP ${profiles.status}` };
    const tokens = [...profiles.text.matchAll(/token="([^"]+)"/g)].map((m) => m[1]);
    if (!tokens.length) return { ok: false, error: 'no media profile in the ONVIF answer' };
    const uriRes = await post(
      `<trt:GetStreamUri><trt:StreamSetup><tt:Stream xmlns:tt="http://www.onvif.org/ver10/schema">RTP-Unicast</tt:Stream><tt:Transport xmlns:tt="http://www.onvif.org/ver10/schema"><tt:Protocol>RTSP</tt:Protocol></tt:Transport></trt:StreamSetup><trt:ProfileToken>${tokens[0]}</trt:ProfileToken></trt:GetStreamUri>`,
      '"http://www.onvif.org/ver10/media/wsdl/GetStreamUri"'
    );
    if (uriRes.status >= 400) return { ok: false, error: `GetStreamUri HTTP ${uriRes.status}` };
    const uri = xmlFirst(uriRes.text, 'Uri');
    if (!uri) return { ok: false, error: 'no Uri in the ONVIF answer' };
    return { ok: true, uri, profile: tokens[0] };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// -------------------------------------------------------------- camera work
function candidateUrls(settings, extraPath) {
  const brand = settings.brand || 'generic';
  const base = {
    host: settings.host,
    port: settings.port || (BRANDS[brand] || BRANDS.generic).port || 554,
    username: settings.username,
    password: settings.password
  };
  const paths = [];
  if (settings.rtspPath) paths.push(settings.rtspPath);
  if (extraPath) paths.push(extraPath);
  for (const p of brandPaths(brand)) if (!paths.includes(p)) paths.push(p);
  for (const p of FALLBACK_PATHS) if (!paths.includes(p)) paths.push(p);
  return paths.map((p) => ({ path: p, url: rtspUrl({ ...base, rtspPath: p }) }));
}

// Try every candidate until one produces a real JPEG. Returns the winner.
async function probeCamera(settings, { timeoutMs = 9000, onAttempt } = {}) {
  const tried = [];
  for (const candidate of candidateUrls(settings)) {
    const started = Date.now();
    const shot = await grabSnapshot(candidate.url, timeoutMs);
    const entry = {
      path: candidate.path,
      ok: shot.ok,
      ms: Date.now() - started,
      error: shot.ok ? null : shot.error
    };
    tried.push(entry);
    if (onAttempt) onAttempt(entry);
    if (shot.ok) return { ok: true, url: candidate.url, path: candidate.path, tried, buffer: shot.buffer };
  }
  return { ok: false, url: null, path: null, tried };
}

let configCache = null;
let configFetchedAt = 0;

async function fetchCameraConfig({ force = false } = {}) {
  if (!config.systemUrl || !config.deviceKey) {
    return { ok: false, error: 'bridge.config.json needs systemUrl and deviceKey' };
  }
  if (!force && configCache && Date.now() - configFetchedAt < 60_000) return { ok: true, settings: configCache };
  try {
    const res = await fetch(`${config.systemUrl}/api/camera/device/config`, {
      headers: { 'x-device-key': config.deviceKey },
      signal: AbortSignal.timeout(15000)
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.success !== true) {
      return { ok: false, error: body.message || `HTTP ${res.status}` };
    }
    const settings = body.camera || {};
    configCache = settings;
    configFetchedAt = Date.now();
    state.facilityId = body.facilityId || null;
    state.camera = { brand: settings.brand, host: settings.host, port: settings.port, username: settings.username, hasPassword: Boolean(settings.password) };
    state.snapshotIntervalSeconds = Number(settings.snapshotIntervalSeconds) || 30;
    return { ok: true, settings };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

let lastSnapshot = { at: 0, buffer: null };

async function captureNow({ force = false } = {}) {
  if (!force && lastSnapshot.buffer && Date.now() - lastSnapshot.at < 1500) {
    return { ok: true, buffer: lastSnapshot.buffer, cached: true };
  }
  const cfg = await fetchCameraConfig();
  if (!cfg.ok) {
    state.lastError = cfg.error;
    return { ok: false, error: cfg.error };
  }
  const settings = cfg.settings;
  if (!settings.host) {
    state.lastError = 'لا يوجد IP للكاميرا محفوظ في النظام';
    return { ok: false, error: state.lastError };
  }
  const settingsWithPath = { ...settings, rtspPath: state.resolvedUrlPath || settings.rtspPath };
  let shot = settingsWithPath.rtspPath ? await grabSnapshot(rtspUrl({
    host: settings.host,
    port: settings.port,
    username: settings.username,
    password: settings.password,
    rtspPath: settingsWithPath.rtspPath
  })) : { ok: false };
  if (shot.ok && settingsWithPath.rtspPath) {
    // The saved path answered, so that is the path that works. Say so, instead
    // of leaving the console with a blank "confirmed path".
    state.resolvedUrl = redact(rtspUrl({ ...settings, rtspPath: settingsWithPath.rtspPath }));
    state.resolvedUrlPath = settingsWithPath.rtspPath;
    state.resolvedBrand = settings.brand || 'generic';
  }
  if (!shot.ok) {
    const probed = await probeCamera(settings);
    shot = probed.ok ? { ok: true, buffer: probed.buffer } : shot;
    if (probed.ok) {
      state.resolvedUrl = redact(probed.url);
      state.resolvedUrlPath = probed.path;
      state.resolvedBrand = settings.brand || 'generic';
      log('info', 'camera path resolved', { path: probed.path });
    } else {
      state.lastError = probed.tried.filter((t) => t.error).slice(-1)[0]?.error || 'تعذر جلب صورة من الكاميرا';
    }
  }
  if (!shot.ok) {
    state.connected = false;
    state.failures += 1;
    return { ok: false, error: state.lastError };
  }
  lastSnapshot = { at: Date.now(), buffer: shot.buffer };
  state.connected = true;
  state.lastError = null;
  state.lastFrameAt = new Date().toISOString();
  state.frames += 1;
  return { ok: true, buffer: shot.buffer };
}

// ------------------------------------------------------------------ reporting
let lastReport = 0;
let lastReportSignature = '';

async function reportState({ force = false } = {}) {
  if (!config.systemUrl || !config.deviceKey) return;
  const signature = JSON.stringify([state.connected, state.lastError, state.resolvedUrlPath, state.frames > 0]);
  if (!force && Date.now() - lastReport < 30000 && signature === lastReportSignature) return;
  try {
    await fetch(`${config.systemUrl}/api/camera/device/state`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-device-key': config.deviceKey },
      body: JSON.stringify({
        connected: state.connected,
        lastFrameAt: state.lastFrameAt,
        lastError: state.lastError,
        resolvedPath: state.resolvedUrlPath || null,
        resolvedBrand: state.resolvedBrand || null,
        frames: state.frames,
        bridgeVersion: VERSION,
        hostname: os.hostname()
      }),
      signal: AbortSignal.timeout(15000)
    });
    lastReport = Date.now();
    lastReportSignature = signature;
  } catch (e) {
    log('error', 'state report failed', { error: e.message });
  }
}

// ---------------------------------------------------------------------- loop
let running = false;

async function tick() {
  if (running) return;
  running = true;
  state.lastAttemptAt = new Date().toISOString();
  try {
    const shot = await captureNow();
    if (!shot.ok) log('error', 'capture failed', { error: shot.error });
  } finally {
    running = false;
    await reportState();
  }
}

async function loop() {
  await tick();
  const wait = Math.max(5, Number(state.snapshotIntervalSeconds) || 30);
  setTimeout(loop, state.connected ? wait * 1000 : Math.min(wait, 15) * 1000);
}

// -------------------------------------------------------------------- server
function cors(res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('access-control-allow-private-network', 'true');
  res.setHeader('cache-control', 'no-store');
}

function json(res, code, payload) {
  cors(res);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { resolve({}); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); return res.end(); }

  if (url.pathname === '/health') {
    return json(res, 200, {
      success: true,
      bridgeVersion: VERSION,
      connected: state.connected,
      lastFrameAt: state.lastFrameAt,
      lastAttemptAt: state.lastAttemptAt,
      lastError: state.lastError,
      resolvedPath: state.resolvedUrlPath || null,
      camera: state.camera,
      frames: state.frames,
      failures: state.failures,
      facilityId: state.facilityId,
      ffmpeg: config.ffmpeg
    });
  }

  if (url.pathname === '/snapshot.jpg') {
    const shot = await captureNow();
    if (!shot.ok) return json(res, 503, { success: false, message: shot.error });
    cors(res);
    res.writeHead(200, { 'content-type': 'image/jpeg', 'x-frame-time': state.lastFrameAt || '' });
    return res.end(shot.buffer);
  }

  if (url.pathname === '/test' && req.method === 'POST') {
    const body = await readBody(req);
    let password = body.password;
    // An empty password field means "the one already saved": use it, so testing
    // after a reload does not demand retyping it.
    if (!password) {
      const cfg = await fetchCameraConfig();
      password = cfg.ok ? cfg.settings.password : '';
    }
    if (!body.host) return json(res, 400, { success: false, message: 'اكتب IP الكاميرا الأول' });
    const settings = {
      brand: body.brand || 'generic',
      host: String(body.host).trim(),
      port: Number(body.port) || 554,
      username: body.username || '',
      password,
      rtspPath: body.rtspPath || ''
    };
    const started = Date.now();
    const result = await probeCamera(settings, { timeoutMs: 8000 });
    if (!result.ok) {
      return json(res, 200, {
        success: false,
        message: 'الكاميرا ما ردتش على أي مسار معروف',
        tried: result.tried,
        ms: Date.now() - started
      });
    }
    state.resolvedUrl = redact(result.url);
    state.resolvedUrlPath = result.path;
    state.connected = true;
    state.lastFrameAt = new Date().toISOString();
    lastSnapshot = { at: Date.now(), buffer: result.buffer };
    await reportState({ force: true });
    return json(res, 200, {
      success: true,
      message: 'متوصل',
      path: result.path,
      ms: Date.now() - started,
      tried: result.tried
    });
  }

  if (url.pathname === '/discover') {
    const result = await onvifDiscover({ timeoutMs: Number(url.searchParams.get('ms')) || 3000 });
    return json(res, 200, {
      success: result.ok,
      message: result.ok
        ? (result.devices.length ? `لقيت ${result.devices.length} كاميرا` : 'مفيش كاميرا ردت على ONVIF')
        : result.error,
      devices: result.devices
    });
  }

  if (url.pathname === '/') {
    cors(res);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
<title>بريدج كاميرا تطوير</title>
<body style="font-family:system-ui;background:#0f172a;color:#e2e8f0;padding:32px">
<h1 style="font-size:20px">بريدج كاميرا الاستقبال — يعمل</h1>
<p>الإصدار ${VERSION} · متوصل: ${state.connected ? 'نعم' : 'لا'} · آخر صورة: ${state.lastFrameAt || 'لا يوجد'}</p>
<p>آخر خطأ: ${state.lastError || 'لا يوجد'}</p>
<p><a style="color:#60a5fa" href="/snapshot.jpg">صورة الآن</a> · <a style="color:#60a5fa" href="/health">الحالة</a></p>
</body></html>`);
  }

  return json(res, 404, { success: false, message: 'not found' });
});

server.listen(config.port, '0.0.0.0', () => {
  log('info', `bridge ${VERSION} listening on ${config.port}`, {
    system: config.systemUrl || '(none)',
    deviceKey: config.deviceKey ? 'set' : 'missing'
  });
  loop();
});

process.on('SIGTERM', () => { log('info', 'stopping'); server.close(); process.exit(0); });
process.on('SIGINT', () => { log('info', 'stopping'); server.close(); process.exit(0); });
process.on('uncaughtException', (e) => log('error', 'uncaught', { error: e.message }));
process.on('unhandledRejection', (e) => log('error', 'unhandled rejection', { error: String(e && e.message || e) }));
