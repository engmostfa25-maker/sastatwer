// Reception camera: the brand table the console offers, the secret handling for
// the camera password, and device-key helpers.
//
// Deliberately outside api/: every file under api/ becomes another Vercel
// function, and this project routes everything through api/index.js.
import { createHash, randomBytes, createCipheriv, createDecipheriv, timingSafeEqual } from 'node:crypto';

// Same list and same paths as the bridge. Ports are the factory default; the
// console lets the user override the port anyway.
export const CAMERA_BRANDS = [
  { key: 'hikvision', label: 'Hikvision', port: 554, paths: ['/Streaming/Channels/101', '/Streaming/Channels/102', '/h264/ch1/main/av_stream'] },
  { key: 'dahua', label: 'Dahua', port: 554, paths: ['/cam/realmonitor?channel=1&subtype=0', '/cam/realmonitor?channel=1&subtype=1'] },
  { key: 'uniview', label: 'Uniview', port: 554, paths: ['/media/video1', '/media/video2'] },
  { key: 'tapo', label: 'TP-Link Tapo', port: 554, paths: ['/stream1', '/stream2'] },
  { key: 'reolink', label: 'Reolink', port: 554, paths: ['/h264Preview_01_main', '/h264Preview_01_sub'] },
  { key: 'imou', label: 'Imou', port: 554, paths: ['/cam/realmonitor?channel=1&subtype=0', '/cam/realmonitor?channel=1&subtype=1'] },
  { key: 'ezviz', label: 'Ezviz', port: 554, paths: ['/Streaming/Channels/101', '/h264/ch1/main/av_stream'] },
  { key: 'axis', label: 'Axis', port: 554, paths: ['/axis-media/media.amp', '/axis-media/media.amp?videocodec=h264'] },
  { key: 'amcrest', label: 'Amcrest', port: 554, paths: ['/cam/realmonitor?channel=1&subtype=0', '/cam/realmonitor?channel=1&subtype=1'] },
  { key: 'xiaomi', label: 'Xiaomi', port: 554, paths: ['/live/ch0', '/stream1'] },
  { key: 'foscam', label: 'Foscam', port: 554, paths: ['/videoMain', '/videoSub'] },
  { key: 'generic', label: 'ماركة تانية / ONVIF', port: 554, paths: [] }
];

export function brandByKey(key) {
  return CAMERA_BRANDS.find((b) => b.key === key) || CAMERA_BRANDS[CAMERA_BRANDS.length - 1];
}

export function isKnownBrand(key) {
  return CAMERA_BRANDS.some((b) => b.key === key);
}

// --------------------------------------------------------------- encryption
// AES-256-GCM with a key derived from CAMERA_SECRET. Without that variable the
// console refuses to store a password at all rather than keep it in the clear.
function cameraKey() {
  const raw = String(process.env.CAMERA_SECRET || '').trim();
  if (!raw) return null;
  return createHash('sha256').update(raw).digest();
}

export function cameraSecretConfigured() {
  return Boolean(cameraKey());
}

export function encryptSecret(plain) {
  const key = cameraKey();
  if (!key) throw new Error('CAMERA_SECRET_MISSING');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptSecret(blob) {
  const key = cameraKey();
  if (!key) throw new Error('CAMERA_SECRET_MISSING');
  const parts = String(blob || '').split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('SECRET_FORMAT');
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const data = Buffer.from(parts[3], 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

// --------------------------------------------------------------- device keys
export function newDeviceKey() {
  return 'cam_dev_' + randomBytes(24).toString('hex');
}

export function hashDeviceKey(key) {
  return createHash('sha256').update(String(key || '')).digest('hex');
}

export function deviceKeyMatches(provided, storedHash) {
  if (!provided || !storedHash) return false;
  const a = Buffer.from(hashDeviceKey(provided), 'hex');
  const b = Buffer.from(String(storedHash), 'hex');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

// ------------------------------------------------------------------ validation
// Host: IPv4, IPv6 in brackets, or a hostname. No scheme, no port, no spaces.
export function cleanHost(value) {
  const host = String(value || '').trim();
  if (!host || host.length > 120) return null;
  if (/[\s/\\@]/.test(host)) return null;
  if (/^\[[0-9a-f:]+\]$/i.test(host)) return host;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return host.split('.').every((n) => Number(n) <= 255) ? host : null;
  }
  if (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(host)) return host;
  return null;
}

export function cleanPort(value, fallback = 554) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return fallback;
  return port;
}

export function cleanRtspPath(value) {
  const p = String(value || '').trim();
  if (!p) return '';
  if (p.length > 200) return '';
  if (!p.startsWith('/') && !p.startsWith('?')) return '';
  return p;
}

// The API runs every request body through deepSanitize, which HTML-encodes the
// text that ends up on a page. A camera RTSP path or password is not page text:
// "/cam" would arrive as "&#x2F;cam" and the bridge would then ask the camera
// for a path that does not exist. Undo that encoding for these fields only.
export function unescapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&#x2F;/gi, '/')
    .replace(/&#47;/g, '/')
    .replace(/&amp;/gi, '&');
}

// The console sends the password base64url-encoded so no layer between the form
// and here can rewrite a character in it. Returns null when the field is absent.
export function decodeBase64Url(value) {
  if (typeof value !== 'string' || !value) return null;
  const normalised = value.replace(/-/g, '+').replace(/_/g, '/');
  try {
    const buf = Buffer.from(normalised, 'base64');
    const text = buf.toString('utf8');
    // A round trip that does not survive means it was not base64url to begin with.
    if (buf.toString('base64').replace(/=+$/, '') !== normalised.replace(/=+$/, '')) return null;
    return text;
  } catch (e) {
    return null;
  }
}
