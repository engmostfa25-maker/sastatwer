import { put, get as blobGet } from '@vercel/blob';
import { hashOtp } from './security.js';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';

const BLOB_PATH = 'tatweer_data.json';
// Transitional only: this public URL stops working once the object is stored private.
const LEGACY_PUBLIC_URL = 'https://tjzl6zhgf48fdbmn.public.blob.vercel-storage.com/tatweer_data.json';
let isLoadedFromBlob = false;
// true when the store is known to exist but we could not read it: writes are blocked
// so a failed read can never overwrite real data with seed defaults.
let stateReadBlocked = false;

function blobAuth() {
  const auth = {};
  if (process.env.BLOB_READ_WRITE_TOKEN) auth.token = process.env.BLOB_READ_WRITE_TOKEN;
  if (process.env.BLOB_STORE_ID) auth.storeId = process.env.BLOB_STORE_ID;
  if (process.env.VERCEL_OIDC_TOKEN) auth.oidcToken = process.env.VERCEL_OIDC_TOKEN;
  return Object.keys(auth).length ? auth : null;
}

async function readBlobState() {
  // Test hook only: point the store at a local JSON file. Never set in production.
  if (process.env.STORE_FILE) {
    const { readFileSync } = await import('node:fs');
    try {
      return { ok: true, data: JSON.parse(readFileSync(process.env.STORE_FILE, 'utf8')) };
    } catch (e) {
      if (e && e.code === 'ENOENT') return { ok: false, missing: true };
      throw e;
    }
  }
  const auth = blobAuth();
  if (auth) {
    try {
      const res = await blobGet(BLOB_PATH, { access: 'private', ...auth });
      if (res && res.statusCode === 200 && res.stream) {
        const text = await new Response(res.stream).text();
        return { ok: true, data: JSON.parse(text) };
      }
    } catch (e) {
      const msg = String((e && e.message) || e);
      if (/not.?found/i.test(msg)) return { ok: false, missing: true };
      console.warn('private blob read notice:', msg);
      // while the object is still public, a private read fails: fall through to the public read
    }
  }
  // Transitional fallback: works only until the object is rewritten as private.
  try {
    const res = await fetch(`${LEGACY_PUBLIC_URL}?t=${Date.now()}`);
    if (res.ok) return { ok: true, data: await res.json() };
    if (res.status === 404) return { ok: false, missing: true };
  } catch (e) {
    console.warn('public blob read notice:', e.message);
  }
  return { ok: false };
}

export async function ensureStateLoaded() {
  if (isLoadedFromBlob) return state;
  try {
    const result = await readBlobState();
    const data = result && result.data;
    if (result && result.missing) {
      // Store is empty: allow the first write to create it.
      stateReadBlocked = false;
    } else if (!data || typeof data !== 'object') {
      // Could not read the store: never persist over it.
      stateReadBlocked = true;
      console.error('ensureStateLoaded: store unreadable, writes are blocked until it can be read');
    }
    if (data && typeof data === 'object') {
        if (Array.isArray(data.members)) state.members = data.members;
        if (Array.isArray(data.facilities) && data.facilities.length > 0) {
          state.facilities = data.facilities;
        }
        if (Array.isArray(data.trainers) && data.trainers.length > 0) state.trainers = data.trainers;
        if (Array.isArray(data.leads) && data.leads.length > 0) state.leads = data.leads;
        if (Array.isArray(data.orders) && data.orders.length > 0) state.orders = data.orders;
        if (Array.isArray(data.products) && data.products.length > 0) state.products = data.products;
        if (Array.isArray(data.notifications)) state.notifications = data.notifications;
        if (Array.isArray(data.expenses)) state.expenses = data.expenses;
        if (Array.isArray(data.cashShifts)) state.cashShifts = data.cashShifts;
        if (Array.isArray(data.classes)) state.classes = data.classes;
        if (Array.isArray(data.classBookings)) state.classBookings = data.classBookings;
        if (data.otps && typeof data.otps === 'object') state.otps = data.otps;
        if (data.stats) state.stats = { ...state.stats, ...data.stats };
        if (data.camera && typeof data.camera === 'object') {
          state.camera = {
            settings: data.camera.settings || {},
            devices: data.camera.devices || {},
            bridge: data.camera.bridge || {}
          };
        }
        isLoadedFromBlob = true;
    }
  } catch (err) {
    console.warn('ensureStateLoaded notice:', err.message);
  }
  return state;
}

export async function persistState() {
  if (stateReadBlocked && !isLoadedFromBlob) {
    console.error('persistState skipped: store could not be read, refusing to overwrite it');
    return;
  }
  try {
    const payload = JSON.stringify({
      stats: state.stats,
      members: state.members,
      facilities: state.facilities,
      camera: state.camera || { settings: {}, devices: {}, bridge: {} },
      trainers: state.trainers,
      orders: state.orders,
      products: state.products,
      notifications: state.notifications,
      classes: state.classes || [],
      classBookings: state.classBookings || [],
      otps: state.otps || {}
    });

    // Test hook only, matching readBlobState: write back to the same local file.
    if (process.env.STORE_FILE) {
      const { writeFileSync } = await import('node:fs');
      writeFileSync(process.env.STORE_FILE, payload);
      return true;
    }

    const auth = blobAuth();
    const opts = {
      access: auth ? 'private' : 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      ...(auth || {}),
    };

    try {
      await put(BLOB_PATH, payload, opts);
    } catch (err) {
      // A public object cannot be overwritten as private in place: replace it.
      if (auth && /access|public|private|conflict/i.test(String(err && err.message))) {
        const { del } = await import('@vercel/blob');
        await del(BLOB_PATH, auth);
        await put(BLOB_PATH, payload, opts);
      } else {
        throw err;
      }
    }
    isLoadedFromBlob = true;
    stateReadBlocked = false;
  } catch (err) {
    console.error('persistState error:', err.message);
  }
}

// Central Cloud Data Store for Tatweer SAS Ecosystem (Web + Mobile Sync)

let state = {
  // Reception camera: one settings row per facility, the hashed device key the
  // bridge presents, and the last thing the bridge told us.
  camera: { settings: {}, devices: {}, bridge: {} },
  stats: {
    liveOccupancy: 0,
    maxCapacity: 100,
    todayRevenue: 0.00,
    monthRevenue: 0.00,
    todayCheckins: 0,
    activeMembers: 0,
    lastCheckinTime: 'لا يوجد',
    turnstilesOnline: 1,
    turnstilesTotal: 1
  },
  members: [],
  checkins: [],
  products: [
    {
      id: 'prod-1',
      name: 'Gold Standard 100% Whey (2.27 كجم)',
      brand: 'Optimum Nutrition',
      category: 'مكملات غذائية',
      price: 2450,
      origPrice: 2950,
      discount: 17,
      badge: 'الأكثر طلباً',
      stock: 24,
      description: 'واي بروتين معزول نقي 24 جم بروتين لكل مكيال مع 5.5 جم BCAAs لبناء واستشفاء عضلي فائق.'
    },
    {
      id: 'prod-2',
      name: 'Creatine Monohydrate ميكرونيزد (300 جم)',
      brand: 'Creapure German',
      category: 'مكملات غذائية',
      price: 980,
      origPrice: 1200,
      discount: 18,
      badge: 'أصلي 100%',
      stock: 40,
      description: 'كرياتين أحادي نقي لزيادة الطاقة الانفجارية، رفع الأوزان، وزيادة كثافة الخلايا العضلية.'
    },
    {
      id: 'prod-3',
      name: 'Barebells Protein Bar (صندوق 12 قطعة)',
      brand: 'Barebells',
      category: 'سناكس',
      price: 890,
      origPrice: 1050,
      discount: 15,
      badge: 'بدون سكر مضاف',
      stock: 50,
      description: '20 جم بروتين بدون سكر، طعم شوكولاتة وكراميل مقرمش مثالي كسناك صحي.'
    },
    {
      id: 'prod-4',
      name: 'C4 Original Pre-Workout (30 جرعة)',
      brand: 'Cellucor',
      category: 'مكملات غذائية',
      price: 1350,
      origPrice: 1600,
      discount: 16,
      badge: 'طاقة جبارة',
      stock: 18,
      description: 'مشروب طاقة قبل التمرين بيتا ألانين وكافيين لزيادة التركيز ومضخة العضلات أثناء التمرين.'
    }
  ],
  orders: [],
  otps: {},
  leads: [
    {
      id: 'LEAD-01',
      facilityName: 'Gold Gym Hub Arena',
      contactName: 'كابتن حسام حسن',
      phone: '01012345678',
      city: 'القاهرة',
      status: 'قيد التواصل',
      notes: 'طلب عرض أسعار لنظام البوابات الذكية وتطبيق المشتركين لفرعين جديدين.',
      createdAt: '2026-11-18'
    }
  ],
  trainers: [
    {
      id: 'TR-01',
      name: 'كابتن أحمد النجار',
      phone: '01012345678',
      role: 'كبير مدربي كمال الأجسام واللياقة',
      specialty: 'تضخيم وقوة بدنية',
      facilityId: 'FAC-01',
      rating: 4.9,
      sessionsCount: 240,
      activeClients: 18,
      status: 'active'
    },
    {
      id: 'TR-02',
      name: 'كابتن محمود فاروق',
      phone: '01123456789',
      role: 'أخصائي الفتنس وتأهيل الإصابات',
      specialty: 'تنشيف وتأهيل رياضي',
      facilityId: 'FAC-01',
      rating: 4.8,
      sessionsCount: 190,
      activeClients: 14,
      status: 'active'
    },
    {
      id: 'TR-03',
      name: 'كابتن سارة الشامي',
      phone: '01234567890',
      role: 'مدربة فتنس ونحت قوام للسيدات',
      specialty: 'نحت قوام ومرونة',
      facilityId: 'FAC-01',
      rating: 5.0,
      sessionsCount: 160,
      activeClients: 12,
      status: 'active'
    }
  ],
  notifications: [
    {
      id: 'NOTIF-01',
      title: 'مرحباً بك في منظومة التطوير الذكية',
      message: 'تم تفعيل التحديث الجديد: فحص InBody التلقائي وتحديد المواقع بالـ GPS واستعراض عروض الجيمات القريبة!',
      target: 'ALL',
      type: 'system',
      read: false,
      createdAt: new Date().toISOString()
    }
  ],
  facilities: [
    {
      id: 'FAC-01',
      name: 'Tatweer Gym Hub - المقر الرئيسي',
      city: 'القاهرة',
      managerName: 'admin',
      phone: '01000000000',
      adminUser: 'admin',
      adminPass: '',
      plan: 'باقة المنظومة المركزية المعتمدة',
      status: 'active',
      activeMembersCount: 0,
      monthlyFee: 0,
      lat: 30.0444,
      lng: 31.2357,
      logo: '/assets/images/logo_header.png',
      address: 'ميدان التحرير، وسط البلد، القاهرة',
      offers: 'خصم 25% للاشتراك السنوي + قياس InBody مجاني شهرياً',
      amenities: ['أجهزة حديثة', 'مسبح أولمبي', 'سونا وجاكوزي', 'واي فاي مجاني', 'بار مكملات'],
      workingHours: '6:00 ص - 12:00 م',
      rating: 4.9,
      reviewsCount: 128,
      createdAt: '2026-01-01'
    }
  ]
};

// -------- Password hashing (bcrypt) --------
const BCRYPT_ROUNDS = 10;

export async function hashPassword(plain) {
  return bcrypt.hash(String(plain), BCRYPT_ROUNDS);
}

// Verify against a stored hash; transparently accepts legacy plaintext and
// returns { ok, upgraded } so the caller can re-hash and persist.
export async function verifyPassword(plain, stored) {
  if (!stored) return { ok: false, upgraded: false };
  const s = String(stored);
  if (s.startsWith('$2')) {
    return { ok: await bcrypt.compare(String(plain), s), upgraded: false };
  }
  return { ok: s.trim() === String(plain).trim(), upgraded: true };
}

// Strip secrets before sending records to clients
export function publicMember(m) {
  if (!m) return m;
  const { password, ...rest } = m;
  return rest;
}

export function publicFacility(f) {
  if (!f) return f;
  const { adminPass, ...rest } = f;
  return rest;
}

export function publicTrainer(t) {
  if (!t) return t;
  const { password, ...rest } = t;
  return rest;
}

// -------- One-time passcodes (server-side, hashed, expiring) --------
export async function storeOtp(target, code, ttlMs = 5 * 60 * 1000) {
  if (!state.otps) state.otps = {};
  state.otps[target] = { hash: hashOtp(code), exp: Date.now() + ttlMs, attempts: 0 };
  await persistState();
}

export async function checkOtp(target, code) {
  const rec = state.otps && state.otps[target];
  if (!rec) return false;
  if (Date.now() > rec.exp) { delete state.otps[target]; await persistState(); return false; }
  rec.attempts = (rec.attempts || 0) + 1;
  if (rec.attempts > 5) { delete state.otps[target]; await persistState(); return false; }
  const ok = rec.hash === hashOtp(code);
  if (ok) delete state.otps[target];
  await persistState();
  return ok;
}

export function getStats() {
  return state.stats;
}

export function updateStats(newStats) {
  state.stats = { ...state.stats, ...newStats };
  return state.stats;
}

export function getMembers(facilityId) {
  if (facilityId && facilityId !== 'ALL') {
    return state.members.filter(m => m.facilityId === facilityId);
  }
  return state.members;
}

export function getMemberById(id) {
  if (!id) return null;
  const clean = id.trim();
  return state.members.find(m => m.id === clean || m.username === clean) || null;
}

export function getMemberByUsername(username) {
  if (!username) return null;
  const clean = username.toLowerCase().trim();
  return state.members.find(m => 
    (m.username && m.username.toLowerCase() === clean) || 
    (m.phone && m.phone === clean) || 
    (m.id && m.id.toLowerCase() === clean)
  ) || null;
}

export async function verifyMemberCredentials(identifier, password) {
  if (!identifier || !password) {
    return { success: false, reason: 'missing_credentials' };
  }
  const cleanId = identifier.toLowerCase().trim();
  const cleanPass = password.trim();

  const member = state.members.find(m => 
    (m.username && m.username.toLowerCase() === cleanId) || 
    (m.phone && m.phone === cleanId) || 
    (m.id && m.id.toLowerCase() === cleanId)
  );

  if (!member) {
    return { success: false, reason: 'not_found' };
  }

  const stored = member.password || '';
  let check = await verifyPassword(cleanPass, stored);
  // Legacy accounts with no stored password used the shared default
  if (!check.ok && !stored && cleanPass === '123456') {
    check = { ok: true, upgraded: true };
  }
  if (!check.ok) {
    return { success: false, reason: 'wrong_password', memberName: member.name };
  }
  if (check.upgraded) {
    member.password = await hashPassword(cleanPass);
    await persistState();
  }

  if (member.mustResetPassword) {
    return { success: false, reason: 'password_reset_required', member };
  }

  if (member.status === 'suspended' || member.status === 'معلق') {
    return { success: false, reason: 'suspended', member };
  }

  return { success: true, member };
}

export async function addMember(data) {
  const memId = data.id || `MEM-${Date.now().toString().slice(-4)}`;
  const cleanPhone = (data.phone || '').trim();
  const cleanName = (data.name || '').trim();
  const cleanUser = (data.username || cleanPhone || `user_${Date.now().toString().slice(-4)}`).toLowerCase().trim();
  const cleanPass = (data.password || '123456').trim();
  const hashedPass = await hashPassword(cleanPass);

  const w = Number(data.weight || data.inbody?.weight || 75.0);
  const h = Number(data.height || data.inbody?.height || 175);
  const calculatedBmi = h > 0 ? Number((w / Math.pow(h / 100, 2)).toFixed(1)) : 24.5;

  const inbodyRecord = {
    weight: w,
    height: h,
    age: Number(data.age || data.inbody?.age || 25),
    muscle: Number(data.muscle || data.inbody?.muscle || 38.0),
    fat: Number(data.fat || data.inbody?.fat || 15.0),
    water: Number(data.water || data.inbody?.water || 55.0),
    bmr: Number(data.bmr || data.inbody?.bmr || 1750),
    bmi: Number(data.bmi || data.inbody?.bmi || calculatedBmi),
    visceralFat: Number(data.visceralFat || data.inbody?.visceralFat || 4),
    date: new Date().toISOString().split('T')[0]
  };

  const newMember = {
    id: memId,
    username: cleanUser,
    password: hashedPass,
    name: cleanName,
    phone: cleanPhone,
    role: 'member',
    plan: data.plan || 'باقة اللياقة الشاملة',
    price: Number(data.price || 750),
    status: data.status || 'active',
    facilityId: data.facilityId || 'FAC-01',
    facilityName: data.facilityName || 'Tatweer Gym Hub',
    startDate: data.startDate || new Date().toISOString().split('T')[0],
    endDate: data.endDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    daysLeft: Number(data.daysLeft !== undefined ? data.daysLeft : 30),
    ptSessionsLeft: Number(data.ptSessionsLeft || 0),
    trainer: data.trainer || 'كابتن الصالة',
    inbody: inbodyRecord,
    inbodyHistory: [inbodyRecord],
    qrToken: `TATWEER-${memId}-${Date.now().toString().slice(-4)}-QR`,
    createdAt: new Date().toISOString()
  };

  state.members.unshift(newMember);
  state.stats.activeMembers = state.members.filter(m => m.status === 'active').length;
  await persistState();
  return newMember;
}

export async function updateMember(id, updates) {
  const member = state.members.find(m => m.id === id || m.username === id);
  if (!member) return null;

  if (updates.name) member.name = updates.name.trim();
  if (updates.phone) member.phone = updates.phone.trim();
  if (updates.username) member.username = updates.username.toLowerCase().trim();
  if (updates.password) member.password = await hashPassword(updates.password.trim());
  if (updates.plan) member.plan = updates.plan;
  if (updates.price !== undefined) member.price = Number(updates.price);
  if (updates.status) member.status = updates.status;
  if (updates.facilityId) member.facilityId = updates.facilityId;
  if (updates.facilityName) member.facilityName = updates.facilityName;
  if (updates.startDate) member.startDate = updates.startDate;
  if (updates.endDate) member.endDate = updates.endDate;
  if (updates.daysLeft !== undefined) member.daysLeft = Number(updates.daysLeft);
  if (updates.trainer) member.trainer = updates.trainer;
  if (updates.ptSessionsLeft !== undefined) member.ptSessionsLeft = Number(updates.ptSessionsLeft);

  if (updates.inbody) {
    member.inbody = { ...member.inbody, ...updates.inbody };
    if (!member.inbodyHistory) member.inbodyHistory = [];
    member.inbodyHistory.push({ ...member.inbody, date: new Date().toISOString().split('T')[0] });
  }

  state.stats.activeMembers = state.members.filter(m => m.status === 'active').length;
  await persistState();
  return member;
}

export async function deleteMember(id) {
  const index = state.members.findIndex(m => m.id === id || m.username === id);
  if (index !== -1) {
    const deleted = state.members.splice(index, 1)[0];
    state.stats.activeMembers = state.members.filter(m => m.status === 'active').length;
    await persistState();
    return deleted;
  }
  return null;
}

export function recordCheckin(memberName, gateName = 'بوابة الدخول الرئيسية', options = {}) {
  const allowed = options.allowed !== false;
  if (allowed) {
    state.stats.todayCheckins += 1;
    state.stats.liveOccupancy = Math.min(state.stats.maxCapacity, state.stats.liveOccupancy + 1);
    state.stats.lastCheckinTime = 'الآن';
  }

  const record = {
    id: `CHK-${Date.now()}`,
    memberName: memberName || 'زائر غير مسجل',
    memberId: options.memberId || '-',
    time: 'الآن',
    timestamp: new Date().toISOString(),
    gate: gateName,
    reason: options.reason || (allowed ? 'اشتراك سارٍ - مصرح بالدخول' : 'غير مصرح بالدخول'),
    status: options.status || (allowed ? 'مسموح' : 'مرفوض')
  };
  state.checkins.unshift(record);
  if (state.checkins.length > 25) state.checkins.pop();
  return record;
}

export function recordOrder(order) {
  state.orders.unshift(order);
  const amount = Number(order.totalAmount || order.price || 0);
  if (amount > 0) {
    state.stats.todayRevenue += amount;
    state.stats.monthRevenue += amount;
  }
  return order;
}

export function getProducts() {
  return state.products;
}

export function getCheckins() {
  return state.checkins;
}

export function getFacilities() {
  return state.facilities;
}

export async function addFacility(fac) {
  const cleanAdminUser = (fac.adminUser || fac.username || (fac.phone ? fac.phone.trim() : `gym_${Date.now().toString().slice(-4)}`)).toLowerCase().trim();
  const cleanAdminPass = (fac.adminPass || fac.password || '123456').trim();
  const hashedAdminPass = await hashPassword(cleanAdminPass);

  // Find highest existing numeric ID or use timestamp
  const existingNums = (state.facilities || [])
    .map(f => {
      const m = (f.id || '').match(/^FAC-(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter(n => !isNaN(n));
  const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : (state.facilities.length + 1);
  const newFacId = fac.id || `FAC-${String(nextNum).padStart(2, '0')}`;

  const newFacility = {
    id: newFacId,
    name: fac.name || 'صالة رياضية جديدة',
    city: fac.city || 'القاهرة',
    managerName: fac.managerName || fac.name || 'مدير الصالة',
    phone: fac.phone || '',
    adminUser: cleanAdminUser,
    adminPass: hashedAdminPass,
    plan: fac.plan || 'باقة المحترفين (Pro)',
    status: 'active',
    activeMembersCount: 0,
    monthlyFee: Number(fac.monthlyFee) || 2000,
    lat: Number(fac.lat || fac.latitude || 30.0444),
    lng: Number(fac.lng || fac.longitude || 31.2357),
    address: fac.address || fac.city || 'القاهرة',
    offers: fac.offers || 'خصم 20% للاشتراك السنوي لأعضاء المنظومة',
    amenities: fac.amenities || ['أجهزة حديثة', 'مدربين معتمدين', 'واي فاي'],
    logo: fac.logo || '/logo.png',
    rating: Number(fac.rating || 4.9),
    reviewsCount: Number(fac.reviewsCount || 45),
    workingHours: fac.workingHours || '6:00 ص - 12:00 م',
    createdAt: new Date().toISOString().split('T')[0]
  };
  state.facilities.unshift(newFacility);
  await persistState();
  return newFacility;
}

export async function updateFacility(id, patch = {}) {
  const f = state.facilities.find(fac => fac.id === id);
  if (!f) return null;
  if (patch.name) f.name = String(patch.name).trim();
  if (patch.city) f.city = String(patch.city).trim();
  if (patch.address) f.address = String(patch.address).trim();
  if (patch.phone) f.phone = String(patch.phone).trim();
  if (patch.managerName) f.managerName = String(patch.managerName).trim();
  if (patch.plan) f.plan = String(patch.plan).trim();
  if (patch.monthlyFee !== undefined && patch.monthlyFee !== null && patch.monthlyFee !== '') f.monthlyFee = Number(patch.monthlyFee);
  await persistState();
  return f;
}

export async function toggleFacilityStatus(id) {
  const f = state.facilities.find(fac => fac.id === id);
  if (f) {
    f.status = f.status === 'active' ? 'suspended' : 'active';
    await persistState();
    return f;
  }
  return null;
}

// -------- Password rotation (superadmin maintenance) --------
const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function generateStrongPassword(length = 18) {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += PASSWORD_ALPHABET[bytes[i] % PASSWORD_ALPHABET.length];
  return out;
}

export async function rotateFacilityPassword(id, plainPassword) {
  const f = state.facilities.find(fac => fac.id === id || (fac.adminUser && fac.adminUser === id));
  if (!f) return null;
  const newPassword = (plainPassword && String(plainPassword).trim()) || generateStrongPassword();
  f.adminPass = await hashPassword(newPassword);
  f.passwordRotatedAt = new Date().toISOString();
  await persistState();
  return { facility: f, newPassword };
}

export async function setMemberPasswordResetFlag(id, flag = true) {
  const member = state.members.find(m => m.id === id || m.username === id);
  if (!member) return null;
  if (flag) member.mustResetPassword = true;
  else delete member.mustResetPassword;
  await persistState();
  return member;
}

export async function setAllMembersPasswordResetFlag(flag = true) {
  let count = 0;
  for (const member of state.members) {
    if (flag) {
      if (!member.mustResetPassword) { member.mustResetPassword = true; count++; }
    } else if (member.mustResetPassword) {
      delete member.mustResetPassword;
      count++;
    }
  }
  if (count > 0) await persistState();
  return count;
}

export async function completeMemberPasswordReset(id, newPassword) {
  const member = state.members.find(m => m.id === id || m.username === id);
  if (!member) return null;
  member.password = await hashPassword(String(newPassword).trim());
  delete member.mustResetPassword;
  member.passwordChangedAt = new Date().toISOString();
  await persistState();
  return member;
}

export function memberSessionEpoch(member) {
  return member && member.sessionEpoch ? member.sessionEpoch : 0;
}

export function findMemberForSession(sub) {
  if (!sub) return null;
  const key = String(sub).toLowerCase();
  return state.members.find(m =>
    (m.username && String(m.username).toLowerCase() === key) ||
    (m.id && String(m.id).toLowerCase() === key) ||
    (m.phone && String(m.phone) === String(sub))
  ) || null;
}

export async function rotateAllMemberPasswords() {
  const results = [];
  const epoch = Date.now();
  for (const member of state.members) {
    const newPassword = generateStrongPassword();
    member.password = await hashPassword(newPassword);
    member.passwordRotatedAt = new Date().toISOString();
    member.sessionEpoch = epoch;
    delete member.mustResetPassword;
    results.push({
      id: member.id,
      username: member.username,
      name: member.name,
      phone: member.phone,
      facilityId: member.facilityId,
      newPassword
    });
  }
  if (results.length > 0) await persistState();
  return results;
}

export async function rotateTrainerPasswords(onlyPlaintext = true) {
  const results = [];
  for (const trainer of state.trainers || []) {
    const stored = String(trainer.password || '');
    const isBcrypt = stored.startsWith('$2');
    if (onlyPlaintext && isBcrypt) continue;
    const newPassword = generateStrongPassword();
    trainer.password = await hashPassword(newPassword);
    trainer.passwordRotatedAt = new Date().toISOString();
    results.push({
      id: trainer.id,
      name: trainer.name,
      username: trainer.username || trainer.phone || trainer.id,
      facilityId: trainer.facilityId,
      newPassword
    });
  }
  if (results.length > 0) await persistState();
  return results;
}

export async function findFacilityByAdmin(username, password) {
  const u = (username || '').toLowerCase().trim();
  const p = (password || '').trim();
  if (!p) return null;
  for (const f of state.facilities) {
    const userMatch = (f.adminUser && f.adminUser.toLowerCase() === u) ||
                      (f.phone && f.phone.trim() === u) ||
                      (f.id && f.id.toLowerCase() === u);
    if (!userMatch) continue;
    if (!f.adminPass) continue;
    const check = await verifyPassword(p, f.adminPass);
    if (check.ok) {
      if (check.upgraded) {
        f.adminPass = await hashPassword(p);
        await persistState();
      }
      return f;
    }
  }
  return null;
}

export async function registerAccount({ name, phone, username, password, role, facilityName, city }) {
  const cleanPhone = (phone || '').trim();
  const cleanName = (name || '').trim();
  const cleanUser = (username || cleanPhone || `user_${Date.now().toString().slice(-4)}`).toLowerCase().trim();
  const cleanPass = (password || '').trim();
  if (!cleanPass) {
    return { success: false, code: 'PASSWORD_REQUIRED', message: 'كلمة المرور مطلوبة.' };
  }

  if (role === 'admin' || role === 'gym') {
    const gymName = facilityName || `${cleanName} Gym`;
    const newFacility = await addFacility({
      name: gymName,
      managerName: cleanName,
      phone: cleanPhone,
      adminUser: cleanUser,
      adminPass: cleanPass,
      city: city || 'القاهرة'
    });
    return {
      success: true,
      role: 'admin',
      facilityId: newFacility.id,
      facilityName: newFacility.name,
      name: newFacility.managerName,
      user: {
        username: cleanUser,
        name: cleanName,
        role: 'admin',
        facilityId: newFacility.id,
        facilityName: newFacility.name
      },
      redirect: '/gym.html'
    };
  } else {
    // Member account
    const newMember = {
      id: `MEM-${Date.now().toString().slice(-4)}`,
      username: cleanUser,
      name: cleanName,
      phone: cleanPhone,
      role: 'member',
      plan: 'عضوية جديدة تجريبية',
      status: 'active',
      startDate: new Date().toISOString().split('T')[0],
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      daysLeft: 30,
      trainer: 'كابتن الصالة',
      inbody: { weight: 75.0, muscle: 38.0, fat: 16.0 },
      qrToken: `TATWEER-${Date.now()}-QR`,
      password: await hashPassword(cleanPass)
    };
    state.members.unshift(newMember);
    state.stats.activeMembers += 1;
    await persistState();
    return {
      success: true,
      role: 'member',
      facilityId: 'FAC-01',
      facilityName: facilityName || 'Tatweer Gym Hub',
      name: newMember.name,
      user: newMember,
      redirect: '/member-gym.html'
    };
  }
}



export function getLeads() {
  return state.leads || [];
}

function randomCode(len = 8) {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

export async function addLead(data) {
  if (!state.leads) state.leads = [];
  // The public signup form posts gymName/ownerName/contact; older callers used
  // facilityName/contactName. Accept both so nothing the owner typed is lost.
  const lead = {
    // A random code, not a clock slice: two trials that arrive in the same
    // second must not share an id.
    id: data.id || `LEAD-${randomCode(8)}`,
    facilityName: data.facilityName || data.gymName || data.name || 'منشأة رياضية جديدة',
    contactName: data.contactName || data.ownerName || data.name || 'عميل محتمل',
    phone: data.phone || data.contact || '',
    governorate: data.governorate || data.city || 'القاهرة',
    businessType: data.businessType || data.type || 'gym',
    businessTypeLabel: data.businessTypeLabel || '',
    address: data.address || '',
    email: data.email || '',
    currentMembers: data.currentMembers ?? null,
    targetMembers: data.targetMembers ?? null,
    sports: data.sports || '',
    specialty: data.specialty || '',
    trialDays: data.trialDays ?? null,
    facilityId: data.facilityId || null,
    status: data.status || 'جديد',
    notes: data.notes || '',
    createdAt: new Date().toISOString()
  };
  state.leads.unshift(lead);
  await persistState();
  return lead;
}

export async function deleteLead(id) {
  if (!state.leads) return false;
  state.leads = state.leads.filter(l => l.id !== id);
  await persistState();
  return true;
}

export async function convertLead(leadId) {
  if (!state.leads) return null;
  const lead = state.leads.find(l => l.id === leadId);
  if (!lead) return null;
  if (String(lead.status || '').includes('مفعل')) {
    return { alreadyConverted: true, leadId: lead.id, status: lead.status };
  }
  lead.status = 'مفعل (عميل رسمي)';
  
  // Create facility
  const namePart = String(lead.facilityName || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
  const phonePart = String(lead.phone || '').replace(/[^0-9]/g, '').slice(-4);
  const adminUser = (namePart || ('gym' + (phonePart || String(Date.now()).slice(-4)))) + '_' + Math.floor(100 + Math.random() * 900);
  const adminPass = generateStrongPassword();
  
  const newFac = await addFacility({
    name: lead.facilityName,
    city: lead.governorate || 'القاهرة',
    managerName: lead.contactName,
    phone: lead.phone,
    adminUser: adminUser,
    adminPass: adminPass,
    plan: lead.businessType === 'coach' ? 'باقة الكوتش المستقل (Solo)' : 'باقة الأندية المحترفة (Pro)',
    type: lead.businessType || 'gym'
  });
  
  await persistState();
  return {
    facility: newFac,
    credentials: {
      username: adminUser,
      password: adminPass,
      portal: lead.businessType === 'academy' ? '/academy.html' : (lead.businessType === 'coach' ? '/coach.html' : '/gym.html')
    }
  };
}

export async function deleteFacility(id) {
  state.facilities = state.facilities.filter(f => f.id !== id);
  await persistState();
  return true;
}

// Credential check for coaches, mirroring verifyMemberCredentials so the
// Postgres slice and the JSON store answer the same way.
export async function verifyTrainerCredentials(identifier, password) {
  await ensureStateLoaded();
  const cleanId = String(identifier || '').toLowerCase().trim();
  const cleanPass = String(password || '').trim();
  if (!cleanId || !cleanPass) return { success: false, reason: 'not_found' };

  const trainer = getTrainers().find((t) =>
    (t.id && String(t.id).toLowerCase() === cleanId) ||
    (t.phone && String(t.phone) === cleanId) ||
    (t.username && String(t.username).toLowerCase() === cleanId) ||
    (t.name && String(t.name).toLowerCase() === cleanId)
  );
  if (!trainer) return { success: false, reason: 'not_found' };

  const stored = trainer.password || '';
  let check = await verifyPassword(cleanPass, stored);
  // Legacy plaintext/no-password coaches: the documented default still works once.
  if (!check.ok && !stored && cleanPass === '123456') check = { ok: true, upgraded: true };
  if (!check.ok) return { success: false, reason: 'wrong_password' };
  if (check.upgraded) {
    trainer.password = await hashPassword(cleanPass);
    await persistState();
  }
  return { success: true, trainer };
}

export function getTrainers(facilityId) {
  if (!state.trainers) state.trainers = [];
  if (facilityId && facilityId !== 'ALL') {
    return state.trainers.filter(t => t.facilityId === facilityId);
  }
  return state.trainers;
}

export async function addTrainer(data) {
  if (!state.trainers) state.trainers = [];
  const cleanPhone = (data.phone || '').trim();
  const cleanUser = (data.username || cleanPhone || `coach_${Date.now().toString().slice(-4)}`).toLowerCase().trim();
  const cleanPass = (data.password || '123456').trim();
  const hashedPass = await hashPassword(cleanPass);

  const trainer = {
    id: data.id || `TRN-${Date.now().toString().slice(-4)}`,
    name: data.name,
    specialty: data.specialty || 'لياقة وبناء أجسام',
    phone: cleanPhone,
    username: cleanUser,
    password: hashedPass,
    facilityId: data.facilityId || 'FAC-01',
    facilityName: data.facilityName || 'Tatweer Gym Hub',
    experienceYears: Number(data.experienceYears || data.experience || 5),
    rating: Number(data.rating || 5.0),
    activeClients: Number(data.activeClients || 0),
    ptEarnedThisMonth: Number(data.ptEarnedThisMonth || 0),
    status: data.status || 'active',
    createdAt: new Date().toISOString()
  };
  state.trainers.unshift(trainer);
  await persistState();
  return trainer;
}

export async function updateTrainer(id, updates) {
  if (!state.trainers) return null;
  const t = state.trainers.find(x => x.id === id);
  if (!t) return null;
  Object.assign(t, updates);
  await persistState();
  return t;
}

export async function deleteTrainer(id) {
  if (!state.trainers) return false;
  const idx = state.trainers.findIndex(x => x.id === id);
  if (idx !== -1) {
    state.trainers.splice(idx, 1);
    await persistState();
    return true;
  }
  return false;
}

export function getOrders() {
  return state.orders || [];
}

export async function addMemberInbody(memberId, inbodyData) {
  const member = state.members.find(m => m.id === memberId || m.username === memberId);
  if (!member) return null;
  const w = Number(inbodyData.weight || 75.0);
  const h = Number(inbodyData.height || member.inbody?.height || 175);
  const calculatedBmi = h > 0 ? Number((w / Math.pow(h / 100, 2)).toFixed(1)) : 24.5;
  const record = {
    weight: w,
    height: h,
    age: Number(inbodyData.age || member.inbody?.age || 25),
    muscle: Number(inbodyData.muscle || 38.0),
    fat: Number(inbodyData.fat || 15.0),
    water: Number(inbodyData.water || 55.0),
    bmr: Number(inbodyData.bmr || 1750),
    bmi: Number(inbodyData.bmi || calculatedBmi),
    visceralFat: Number(inbodyData.visceralFat || 4),
    date: inbodyData.date || new Date().toISOString().split('T')[0]
  };
  member.inbody = record;
  if (!member.inbodyHistory) member.inbodyHistory = [];
  member.inbodyHistory.push(record);
  await persistState();
  return member;
}

export function getNotifications(target = 'ALL') {
  if (!state.notifications) state.notifications = [];
  if (target === 'ALL') return state.notifications;
  return state.notifications.filter(n => n.target === 'ALL' || n.target === target);
}

export async function addNotification(notif) {
  if (!state.notifications) state.notifications = [];
  const item = {
    id: `NOTIF-${Date.now()}`,
    title: notif.title || 'تنبيه جديد من المنظومة',
    message: notif.message || '',
    target: notif.target || 'ALL',
    type: notif.type || 'info',
    read: false,
    createdAt: new Date().toISOString()
  };
  state.notifications.unshift(item);
  await persistState();
  return item;
}

export async function deleteNotification(id) {
  if (!state.notifications) return false;
  const before = state.notifications.length;
  state.notifications = state.notifications.filter(n => n.id !== id);
  if (state.notifications.length === before) return false;
  await persistState();
  return true;
}

export async function deleteAllNotifications() {
  const count = (state.notifications || []).length;
  state.notifications = [];
  await persistState();
  return count;
}

export async function markNotificationRead(id) {
  if (!state.notifications) return false;
  const notif = state.notifications.find(n => n.id === id);
  if (notif) {
    notif.read = true;
    await persistState();
    return true;
  }
  return false;
}

// Haversine formula to compute distance in KM between 2 points
function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return Number((R * c).toFixed(1));
}

export function getNearbyGyms(userLat, userLng) {
  const uLat = Number(userLat) || 30.0444; // Default to Cairo center
  const uLng = Number(userLng) || 31.2357;
  // The public directory is an allowlist, never a spread of the stored row: the
  // stored facility carries adminPass (a bcrypt hash of the manager's password)
  // and a spread used to publish it to anyone who called this endpoint.
  return state.facilities.map(gym => {
    const gLat = Number(gym.lat || 30.0444);
    const gLng = Number(gym.lng || 31.2357);
    const dist = calculateDistanceKm(uLat, uLng, gLat, gLng);
    return {
      id: gym.id,
      name: gym.name,
      city: gym.city || '',
      address: gym.address || '',
      phone: gym.phone || '',
      type: gym.type || 'gym',
      plan: gym.plan || '',
      status: gym.status || 'active',
      activeMembersCount: Number(gym.activeMembersCount || 0),
      monthlyFee: Number(gym.monthlyFee || 0),
      offers: gym.offers || '',
      amenities: Array.isArray(gym.amenities) ? gym.amenities : [],
      lat: gLat,
      lng: gLng,
      logo: gym.logo || '/logo.png',
      rating: Number(gym.rating || 4.9),
      reviewsCount: Number(gym.reviewsCount || 45),
      workingHours: gym.workingHours || '6:00 ص - 12:00 م',
      distanceKm: dist,
      distanceText: dist < 1 ? `${Math.round(dist * 1000)} متر` : `${dist} كم`,
      googleMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${gLat},${gLng}`
    };
  }).sort((a, b) => a.distanceKm - b.distanceKm);
}

// -------------------------------------------------------------
// EXPENSES & SAFE / CASHIER SHIFTS (الخزائن والمصروفات والعهد)
// -------------------------------------------------------------
export function getExpenses(facilityId) {
  if (!state.expenses) state.expenses = [];
  if (facilityId && facilityId !== 'ALL') {
    return state.expenses.filter(e => e.facilityId === facilityId);
  }
  return state.expenses;
}

export async function addExpense(data) {
  if (!state.expenses) state.expenses = [];
  const expense = {
    id: data.id || `EXP-${Date.now().toString().slice(-4)}`,
    title: (data.title || 'مصروف نثري').trim(),
    category: data.category || 'نثريات وتشغيل', // صيانة, فواتير (كهرباء/مياه), أدوات نظافة, إيجار, بوفيه, أخرى
    amount: Number(data.amount || 0),
    paidBy: (data.paidBy || 'كاشير الفرع').trim(),
    facilityId: data.facilityId || 'FAC-01',
    facilityName: data.facilityName || 'Tatweer Gym Hub',
    notes: (data.notes || '').trim(),
    date: data.date || new Date().toISOString().split('T')[0],
    createdAt: new Date().toISOString()
  };
  state.expenses.unshift(expense);
  await persistState();
  return expense;
}

export async function deleteExpense(id) {
  if (!state.expenses) return false;
  state.expenses = state.expenses.filter(e => e.id !== id);
  await persistState();
  return true;
}

export function getCashShifts(facilityId) {
  if (!state.cashShifts) state.cashShifts = [];
  if (facilityId && facilityId !== 'ALL') {
    return state.cashShifts.filter(s => s.facilityId === facilityId);
  }
  return state.cashShifts;
}

export async function addCashShift(data) {
  if (!state.cashShifts) state.cashShifts = [];
  const shift = {
    id: data.id || `SHF-${Date.now().toString().slice(-4)}`,
    cashierName: (data.cashierName || 'كاشير الوردية').trim(),
    shiftType: data.shiftType || 'صباحية', // صباحية, مسائية, ليلية
    openingBalance: Number(data.openingBalance || 0), // عهدة بداية الوردية
    totalSales: Number(data.totalSales || 0),
    totalExpenses: Number(data.totalExpenses || 0),
    expectedCash: Number(data.expectedCash || 0),
    actualCash: Number(data.actualCash || 0),
    difference: Number(data.actualCash || 0) - Number(data.expectedCash || 0),
    status: data.status || 'مغلقة',
    facilityId: data.facilityId || 'FAC-01',
    facilityName: data.facilityName || 'Tatweer Gym Hub',
    closedAt: new Date().toISOString(),
    notes: (data.notes || '').trim()
  };
  state.cashShifts.unshift(shift);
  await persistState();
  return shift;
}

// -------------------------------------------------------------
// CLASSES & GROUP SESSIONS BOOKING (حجز الكلاسات والأنشطة)
// -------------------------------------------------------------
export function getClasses(facilityId) {
  if (!state.classes) {
    state.classes = [
      {
        id: 'CLS-01',
        title: 'كروس فيت & لياقة حارقة (CrossFit HIIT)',
        trainerName: 'كابتن أحمد النجار',
        facilityId: 'FAC-01',
        days: 'السبت - الإثنين - الأربعاء',
        time: '06:00 م - 07:00 م',
        capacity: 15,
        bookedCount: 8,
        price: 0, // مشمولة في العضوية
        intensity: 'عالية',
        location: 'منطقة الـ Functional & Turf'
      },
      {
        id: 'CLS-02',
        title: 'يوغا واستشفاء عضلي (Yoga & Mobility)',
        trainerName: 'كابتن سارة الشامي',
        facilityId: 'FAC-01',
        days: 'الأحد - الثلاثاء - الخميس',
        time: '11:00 ص - 12:00 م',
        capacity: 12,
        bookedCount: 5,
        price: 0,
        intensity: 'متوسطة',
        location: 'استوديو 1 (سيدات)'
      },
      {
        id: 'CLS-03',
        title: 'سبينينج وسرعات (Spinning Sprint)',
        trainerName: 'كابتن محمود فاروق',
        facilityId: 'FAC-01',
        days: 'يومياً',
        time: '08:00 م - 09:00 م',
        capacity: 20,
        bookedCount: 14,
        price: 0,
        intensity: 'فائقة',
        location: 'استوديو الدراجات'
      }
    ];
  }
  if (facilityId && facilityId !== 'ALL') {
    return state.classes.filter(c => c.facilityId === facilityId);
  }
  return state.classes;
}

export async function addClass(data) {
  if (!state.classes) state.classes = [];
  const newClass = {
    id: data.id || `CLS-${Date.now().toString().slice(-4)}`,
    title: (data.title || 'كلاس تدريبي جديد').trim(),
    trainerName: (data.trainerName || 'مدرب الصالة').trim(),
    facilityId: data.facilityId || 'FAC-01',
    facilityName: data.facilityName || 'Tatweer Gym Hub',
    days: data.days || 'السبت - الإثنين - الأربعاء',
    time: data.time || '07:00 م',
    capacity: Number(data.capacity || 15),
    bookedCount: 0,
    price: Number(data.price || 0),
    intensity: data.intensity || 'متوسطة',
    location: data.location || 'الصالة الرئيسية',
    createdAt: new Date().toISOString()
  };
  state.classes.unshift(newClass);
  await persistState();
  return newClass;
}

export async function deleteClass(id) {
  if (!state.classes) return false;
  state.classes = state.classes.filter(c => c.id !== id);
  await persistState();
  return true;
}

export function getClassBookings(memberId) {
  if (!state.classBookings) state.classBookings = [];
  if (memberId) {
    return state.classBookings.filter(b => b.memberId === memberId);
  }
  return state.classBookings;
}

export async function bookClass(data) {
  if (!state.classBookings) state.classBookings = [];
  const targetClass = (state.classes || []).find(c => c.id === data.classId);
  if (!targetClass) throw new Error('الكلاس غير موجود');
  
  if (targetClass.bookedCount >= targetClass.capacity) {
    throw new Error('عذراً، اكتمل العدد الأقصى لمشتركي هذا الكلاس');
  }

  // One seat per member per class. Two taps on a slow connection used to book
  // the same seat twice and count the member twice against the capacity.
  const memberId = data.memberId || 'MEM-001';
  const already = (state.classBookings || []).find(
    (b) => b.classId === targetClass.id && b.memberId === memberId && b.status !== 'ملغي'
  );
  if (already) {
    throw new Error('المقعد محجوز لك بالفعل في الكلاس ده');
  }

  const booking = {
    id: `BKG-${Date.now().toString().slice(-4)}`,
    classId: targetClass.id,
    classTitle: targetClass.title,
    trainerName: targetClass.trainerName,
    time: targetClass.time,
    days: targetClass.days,
    memberId: data.memberId || 'MEM-001',
    memberName: data.memberName || 'عضو الصالة',
    phone: data.phone || '',
    facilityId: targetClass.facilityId,
    status: 'مؤكد',
    bookedAt: new Date().toISOString()
  };

  state.classBookings.unshift(booking);
  targetClass.bookedCount = (targetClass.bookedCount || 0) + 1;
  await persistState();
  return booking;
}

export async function cancelClassBooking(bookingId) {
  if (!state.classBookings) return false;
  const b = state.classBookings.find(x => x.id === bookingId);
  if (b) {
    const targetClass = (state.classes || []).find(c => c.id === b.classId);
    if (targetClass && targetClass.bookedCount > 0) {
      targetClass.bookedCount -= 1;
    }
    state.classBookings = state.classBookings.filter(x => x.id !== bookingId);
    await persistState();
    return true;
  }
  return false;
}

// ------------------------------------------------------- reception camera
// The camera password leaves this module in the clear only on the one
// device-key endpoint the bridge calls.

export function getCameraSettingsRow(facilityId) {
  return (state.camera.settings || {})[facilityId] || null;
}

export async function saveCameraSettingsRow(facilityId, row) {
  if (!state.camera.settings) state.camera.settings = {};
  state.camera.settings[facilityId] = row;
  await persistState();
  return row;
}

export function getCameraDeviceRow(facilityId) {
  return (state.camera.devices || {})[facilityId] || null;
}

export async function saveCameraDeviceRow(facilityId, row) {
  if (!state.camera.devices) state.camera.devices = {};
  state.camera.devices[facilityId] = row;
  await persistState();
  return row;
}

export function findCameraDeviceByKeyHash(hash) {
  const devices = state.camera.devices || {};
  for (const facilityId of Object.keys(devices)) {
    if (devices[facilityId] && devices[facilityId].keyHash === hash) {
      return { facilityId, device: devices[facilityId] };
    }
  }
  return null;
}

export function getCameraBridgeRow(facilityId) {
  return (state.camera.bridge || {})[facilityId] || null;
}

export async function saveCameraBridgeRow(facilityId, row) {
  if (!state.camera.bridge) state.camera.bridge = {};
  state.camera.bridge[facilityId] = row;
  await persistState();
  return row;
}
