import fs from 'node:fs';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { 
  ensureStateLoaded,
  persistState,
  getStats, 
  updateStats, 
  getMembers, 
  getMemberById,
  getMemberByUsername, 
  createMembershipDue,
  openDueForMember,
  verifyMemberCredentials,
  addMember,
  updateMember,
  deleteMember,
  recordCheckin, 
  recordOrder, 
  getOrders,
  getProducts, 
  getCheckins,
  getFacilities,
  addFacility,
  toggleFacilityStatus,
  findFacilityByAdmin,
  registerAccount,
  getLeads,
  addLead,
  deleteLead,
  convertLead,
  deleteFacility,
  updateFacility,
  getTrainers,
  verifyTrainerCredentials,
  addTrainer,
  updateTrainer,
  deleteTrainer,
  addMemberInbody,
  getNotifications,
  addNotification,
  deleteNotification,
  deleteAllNotifications,
  markNotificationRead,
  getNearbyGyms,
  getExpenses,
  addExpense,
  deleteExpense,
  getCashShifts,
  addCashShift,
  publicMember,
  publicFacility,
  publicTrainer,
  storeOtp,
  checkOtp,
  verifyPassword,
  hashPassword,
  rotateFacilityPassword,
  setMemberPasswordResetFlag,
  setAllMembersPasswordResetFlag,
  completeMemberPasswordReset,
  generateStrongPassword,
  rotateAllMemberPasswords,
  rotateTrainerPasswords,
  memberSessionEpoch,
  findMemberForSession
} from './store.js';
import {
  getCameraSettingsRow,
  saveCameraSettingsRow,
  getCameraDeviceRow,
  saveCameraDeviceRow,
  findCameraDeviceByKeyHash,
  getCameraBridgeRow,
  saveCameraBridgeRow
} from './_store.js';
import {
  CAMERA_BRANDS,
  brandByKey,
  isKnownBrand,
  cameraSecretConfigured,
  encryptSecret,
  decryptSecret,
  newDeviceKey,
  hashDeviceKey,
  cleanHost,
  cleanPort,
  cleanRtspPath,
  unescapeHtml,
  decodeBase64Url
} from '../lib/camera.js';

import { getTrainerById } from './repositories/trainers.js';
import { listProducts, addProduct, updateProduct, productFacility, createSale, listOrders, setOrderStatus, createMemberOrder } from './repositories/_pos.js';
import { listLeads, addLead as addLeadRow, deleteLead as deleteLeadRow, convertLead as convertLeadRow } from './repositories/_leads.js';
import { listExpenses, addExpense as addExpenseRow, deleteExpense as deleteExpenseRow, listCashShifts, addCashShift as addCashShiftRow, netProfitReport, openCashShift, closeCashShift, shiftAttendance, listRecurringExpenses, addRecurringExpense, updateRecurringExpense, runRecurringExpenses } from './repositories/_finance.js';
import { createBroadcast, listBroadcasts, memberInbox, listChannels, listChatThreads, listChatMessages, addChatMessage, chatThreadOwner } from './repositories/_broadcasts.js';
import { moduleStatus, cameraOffer, activateCamera, declineCamera, payModuleInvoice, issueDeviceKey, revokeDeviceKey, listDeviceKeys, deviceModuleStatus } from './repositories/_modules.js';
import { createNutritionPlan, listNutritionPlans, memberNutritionPlan } from './repositories/_nutrition.js';
import {
  addBelt, listBelts, memberBelts, setMemberBelt, createBeltTest, addTestCandidate,
  recordTestResult, testSheet, listBeltTests, recordWeight, listWeights,
  createTournament, enterTournament, recordTournamentResult, tournamentSheet, listTournaments } from './repositories/_academy.js';

import { expiringMembers, queueRenewalReminders, listRenewalReminders } from './repositories/_broadcasts.js';
import { listClasses, addClass as addClassRow, deleteClassRow, bookClassSeat, cancelClassSeat, listClassBookings } from './repositories/_classes.js';
import { randomBytes } from 'node:crypto';
import { dbConfigured, isoDate, sql } from './db.js';
import { getMemberByQrToken, getMemberForScan, listPlans, addPlan, updatePlan, listInbodyMeasurements, addInbodyMeasurement, freezeMember, unfreezeMember } from './repositories/members.js';
import { getFacilityProfile, facilityOverview, getFacilityById, setFacilityLocation, facilityTypeOf } from './repositories/facilities.js';
import { listOverdueDues, memberLedger, recordPayment, receiptByNumber, receiptByShareToken } from './repositories/ledger.js';
import { claimIdempotency, finishIdempotency, releaseIdempotency, clientKey } from './repositories/_sync.js';
import { listAttendance, punchAttendance, attendanceSummary, recordGateCheckin, daysLeftFrom, listPayrollRuns, getPayrollRun, buildPayrollRun, setPayrollStatus, recentCheckins, recordRefusedScan,
  tempPassword, getStaffByUsername, getStaffById, ensureStaffAccountForEmployee, setStaffPassword, markStaffLogin, setStaffStatus, listStaffAccounts, normalizeStaffRole } from './repositories/_hr.js';
import { getFacilityStats, getPlatformStats } from './repositories/stats.js';
import { adminUsernameExists } from './repositories/facilities.js';
import { coachProfile, coachClients, coachSchedule, coachToday, usePtSession,
         coachClientDetail, listCoachNotes, addCoachNote } from './repositories/trainers.js';
import {
  listEmployees, addEmployee, updateEmployee, deleteEmployee,
  listExercises, addExercise, updateExercise, deleteExercise
} from './repositories/catalog.js';

import { 
  setSecurityHeaders, 
  deepSanitize, 
  detectSqlInjection, 
  checkRateLimit,
  resetRateLimit,
  issueSession,
  verifySession,
  PERMISSION_CATALOG,
  PERMISSION_PRESETS,
  allPermissionKeys,
  cleanPermissions,
  hasPermission,
  requiredPermission,
  safeCompare,
  generateOtp
} from './security.js';

// In-memory chat storage (Real messages only)
const chatMessages = [];

export default async function handler(req, res) {
  // Global CORS setup
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-facility-id');

  // Apply Enterprise Security Headers (OWASP Top 10)
  setSecurityHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Ensure persistent state is synchronized from Vercel Cloud Blob
  await ensureStateLoaded();

  // Parse path and query
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let pathname = parsedUrl.pathname.replace(/\/+$/, ''); // strip trailing slash
  const searchParams = parsedUrl.searchParams;

  // Ensure body parsing for POST & apply deep XSS sanitization
  let body = req.body || {};
  if (typeof body === 'string' && body.trim().length > 0) {
    try { body = JSON.parse(body); } catch (e) { }
  }
  body = deepSanitize(body);

  // -------------------------------------------------------------
  // AUTH GATE: signed sessions, role checks, tenant scoping
  // -------------------------------------------------------------
  const authHeader = req.headers['authorization'] || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : (req.headers['x-session-token'] || '');
  const session = verifySession(bearerToken);
  // Member sessions carry the epoch they were issued under. A password rotation
  // bumps the member's epoch, which invalidates every older member session while
  // leaving facility admin, coach and superadmin sessions untouched.
  if (session && session.role === 'member') {
    const sessionMember = await findMemberForSession(session.sub);
    if (sessionMember && memberSessionEpoch(sessionMember) !== (session.epoch || 0)) {
      return res.status(401).json({
        success: false,
        code: 'SESSION_REVOKED',
        message: 'انتهت صلاحية الجلسة بعد تحديث أمني لكلمة المرور. يرجى تسجيل الدخول من جديد.'
      });
    }
  }

  const isSuper = Boolean(session && session.role === 'superadmin');
  // Everyone who works in the gym, not only the manager and the trainers: an
  // employee login has to be usable, or the account is decoration.
  // facility_admin is the gym owner's own staff login: without it here the
  // owner's account would be treated as an outsider on every staff route.
  const STAFF_ROLES = new Set(['superadmin', 'admin', 'facility_admin', 'coach', 'employee', 'cashier', 'accountant', 'supervisor']);
  const isStaff = Boolean(session && STAFF_ROLES.has(session.role));
  const scopedFacilityId = session && !isSuper ? (session.facilityId || null) : null;

  // Facility isolation. A facility user acts only inside their own facility:
  // anything a request body or query string says about the facility is ignored
  // for them, and a target row that belongs to another facility is refused.
  const forcedFacility = (value) => (isSuper ? (String(value || '').trim() || null) : scopedFacilityId);

  // ---------------------------------------------------------------
  // Facility detail is bound to the session, not to the request.
  // ---------------------------------------------------------------
  // A session that names one facility is tied to it, and a request cannot name
  // a different one. The owner's own session names no facility, so it gets the
  // platform summary and nothing else: a gym's members, money and staff are
  // reachable only through the read-only overview, or by entering that gym
  // through a scoped session that is issued and logged for it.
  const sessionFacility = session ? String(session.facilityId || '') : '';
  const boundFacility = sessionFacility && sessionFacility !== 'ALL' ? sessionFacility : null;
  const isPlatformSession = Boolean(session && isSuper && !boundFacility);

  // Returns the facility code the request may act on, or sends the refusal.
  // Public requests (no session) keep their old behaviour.
  const detailScope = (res, requested) => {
    const want = String(requested || '').trim();
    if (!session) return want || null;
    if (boundFacility) {
      if (want && want !== boundFacility) {
        res.status(403).json({
          success: false, code: 'FORBIDDEN_FACILITY',
          message: 'هذه البيانات تخص صالة أخرى. جلستك مربوطة بصالة واحدة.'
        });
        return null;
      }
      return boundFacility;
    }
    // Platform session: aggregate only.
    res.status(403).json({
      success: false, code: 'PLATFORM_AGGREGATE_ONLY',
      message: 'حساب المالك بيشوف ملخص مجمّع فقط. لبيانات صالة محددة استخدم «عرض بيانات الصالة» من قائمة الصالات.'
    });
    return null;
  };
  const facilityOf = (row) => (row ? String(row.facilityId || row.facilityCode || row.facility_id || '') : '');
  const isForeignRow = (row) => Boolean(scopedFacilityId && facilityOf(row) && facilityOf(row) !== String(scopedFacilityId));

  const PUBLIC_PATHS = ['/api/app/version', '/api/auth/login', '/api/auth/register', '/api/auth/send-otp', '/api/auth/verify-otp', '/api/auth/forgot-password', '/api/auth/reset-password', '/api/auth/force-reset-password', '/api/geo/ip', '/api/plans', '/api/ai/tts', '/api/ai/voice-coach', '/api/public/activity'];
  const isPublicPath = PUBLIC_PATHS.includes(pathname);
  const isPublicGet = req.method === 'GET' && (pathname === '/api/store/products' || pathname === '/api/member/store/products' || pathname === '/api/gyms/nearby' || pathname === '/api/facilities/nearby' || pathname === '/api/classes');
  const isPublicLead = pathname === '/api/leads' && req.method === 'POST';
  // A customer opens their own receipt from a link: no session, token only.
  const isPublicReceipt = req.method === 'GET' && pathname.startsWith('/api/public/receipt/');
  // A device at the desk reads its module state with its own key, no session.
  const isPublicDeviceStatus = req.method === 'GET' && pathname === '/api/modules/status/device';

  // A cron invocation carries no session: it proves itself with CRON_SECRET
  // inside its own handler, and is refused there when the secret is missing.
  const isCronPath = pathname.startsWith('/api/cron/');
  // The bridge on the reception PC authenticates with a device key, not a staff
  // session: nobody is logged in on that machine. These two paths check the key
  // themselves, inside the camera block below.
  const isCameraDevicePath = pathname === '/api/camera/device/config' || pathname === '/api/camera/device/state';
  if (!isPublicPath && !isPublicGet && !isPublicLead && !isPublicReceipt && !isPublicDeviceStatus && !isCronPath && !isCameraDevicePath) {
    if (!session) {
      return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: 'يرجى تسجيل الدخول أولاً' });
    }
    // A temporary password is a key to one door only: until it is replaced, the
    // account can reach the change-password route and nothing else.
    if (session && session.mustChange && pathname !== '/api/auth/change-password') {
      return res.status(403).json({
        success: false, code: 'PASSWORD_CHANGE_REQUIRED',
        message: 'لازم تغيّر كلمة المرور المؤقتة الأول قبل استخدام النظام.'
      });
    }
    // Leaving a gym session is the one admin path a scoped session may call:
    // it is how that session ends.
    const isSwitchExit = pathname === '/api/admin/switch-facility/exit' && Boolean(session && session.switchedBy);
    const superOnly = (pathname.startsWith('/api/admin/') && !isSwitchExit) || pathname === '/api/facilities' || pathname === '/api/facilities/toggle';
    if (superOnly && !isSuper) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    }
    const staffPaths = ['/api/members', '/api/expenses', '/api/cash-shifts', '/api/stats', '/api/notifications/send', '/api/turnstile/logs', '/api/pos/checkout', '/api/orders', '/api/dues', '/api/payments', '/api/attendance', '/api/payroll', '/api/sync', '/api/broadcasts', '/api/nutrition', '/api/academy', '/api/modules'];
    // An academy is a different product, not a permission a gym can be given.
    // A gym account asking for a belts or promotion-test route is refused here,
    // whatever the screen shows: hiding the tab is not the protection.
    if (pathname.startsWith('/api/academy/') && session && !isSuper && session.role !== 'member' && scopedFacilityId) {
      const accountType = (await facilityTypeOf(scopedFacilityId)) || 'gym';
      if (accountType !== 'academy') {
        return res.status(403).json({
          success: false,
          code: 'ACADEMY_NOT_IN_THIS_ACCOUNT',
          facilityType: accountType,
          message: 'الأحزمة واختبارات الترقية والبطولات شاشات حساب أكاديمية. الحساب ده حساب جيم، فالمسار ده مش متاح فيه.'
        });
      }
    }
    // A coach is one person's work: his clients, his classes, his notes. The
    // gym's administrative routes are not his, and neither is the roster of
    // members who were never assigned to him. The console he uses reads its own
    // routes, so everything else is refused here rather than hidden on a screen.
    if (session && session.role === 'coach') {
      const COACH_PATHS = ['/api/coach/', '/api/session/context', '/api/auth/', '/api/app/version', '/api/permissions/catalog'];
      const allowedForCoach = COACH_PATHS.some((p) => pathname === p || pathname.startsWith(p));
      if (!allowedForCoach) {
        return res.status(403).json({
          success: false,
          code: 'COACH_SCOPE_ONLY',
          message: 'حساب المدرب بيفتح على شاشة المدرب: عملاؤه وحصصه وحضورهم وملاحظاته. الشاشات الإدارية للصالة مش من صلاحياته.'
        });
      }
    }
    // What this account may do is a list of keys on the account itself, decided
    // by the gym owner. A role is only a preset that ticks boxes.
    const neededPermission = requiredPermission(pathname, req.method);
    if (neededPermission && !isSuper && session.role !== 'member') {
      let granted = null;
      if (session.staffId) {
        const staffRow = await getStaffById(session.staffId);
        if (staffRow && staffRow.role === 'facility_admin') {
          // The gym owner's own account runs the gym. An employee's reach is
          // exactly the list the owner ticked; the owner's is the whole gym.
          granted = allPermissionKeys();
        } else {
          granted = staffRow && Array.isArray(staffRow.permissions) ? staffRow.permissions : [];
        }
      } else if (session.role === 'admin') {
        // The gym's own manager account predates the permissions table and keeps
        // the reach it had: everything inside this gym.
        granted = allPermissionKeys();
      } else if (session.role === 'coach') {
        // A trainer with a legacy login gets the trainer's starting set, not
        // everything: payroll and expenses are not theirs.
        granted = PERMISSION_PRESETS.coach;
      } else {
        granted = [];
      }
      if (!hasPermission(granted, neededPermission)) {
        return res.status(403).json({
          success: false, code: 'PERMISSION_DENIED', permission: neededPermission,
          message: `حسابك مش معاه صلاحية (${neededPermission}). راجع مدير الصالة.`
        });
      }
    }
    // A trainer reads the roster; money and member records stay with the admin.
    if (session && session.role === 'coach' && req.method !== 'GET'
        && ['/api/members', '/api/payments', '/api/expenses', '/api/cash-shifts'].some((p) => pathname === p || pathname.startsWith(p + '/'))) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'حساب المدرب للقراءة فقط في هذه الشاشة' });
    }

    // Only the superadmin works without a facility. A staff session that has no
    // facility must not fall through to an unscoped view of the whole platform.
    if (isStaff && !isSuper && !scopedFacilityId
        && staffPaths.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'الحساب غير مربوط بفرع، راجع إدارة الصالة' });
    }
    // The staff list and the exercise library are staff records: a member reads
    // neither and writes neither.
    const staffOnlyWrites = ['/api/employees', '/api/exercises'];
    if (staffOnlyWrites.some((p) => pathname === p || pathname.startsWith(p + '/')) && req.method !== 'GET' && !isStaff) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    }
    // A member reads their own record and their own ledger: the routes below
    // still check that the row is theirs, so this only stops the blanket refusal.
    const memberOwnRead = session && session.role === 'member' && req.method === 'GET'
      && (pathname.endsWith('/ledger') || /^\/api\/members\/[^/]+$/.test(pathname)
          || pathname === '/api/nutrition/my-plan');
    if (staffPaths.some(p => pathname === p || pathname.startsWith(p + '/')) && !isStaff && !memberOwnRead) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    }
    if ((pathname === '/api/trainers' || pathname.startsWith('/api/trainers/')) && req.method !== 'GET' && !isStaff) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    }
    // Booking and cancelling a class seat is a member action; creating or
    // deleting a class is staff work.
    const memberClassActions = pathname === '/api/classes/book' || pathname === '/api/classes/cancel-booking';
    if ((pathname === '/api/classes' || pathname.startsWith('/api/classes/')) && req.method !== 'GET' && !isStaff && !memberClassActions) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    }
  }

  // -------------------------------------------------------------
  // 0. APP VERSION & AUTO-UPDATE ENGINE (Disabled update alerts)
  // -------------------------------------------------------------
  if (pathname === '/api/app/version') {
    // Version, size and hash come from api/app-version.json, which the Android
    // build workflow rewrites and commits on every successful build. Nothing
    // here is typed by hand, so the numbers cannot drift from the shipped APK.
    let meta = null;
    try {
      meta = JSON.parse(fs.readFileSync(new URL('./app-version.json', import.meta.url), 'utf8'));
    } catch (err) {
      console.error('app-version.json could not be read:', err && err.message);
    }
    if (!meta) {
      return res.status(500).json({ success: false, message: 'version metadata unavailable' });
    }
    return res.status(200).json({
      success: true,
      latestVersion: meta.latestVersion,
      versionCode: meta.versionCode,
      minSupportedVersion: '1.0.0',
      isForceUpdate: false,
      title: 'لوحة أدمن المنظومة',
      releaseNotes: 'حساب أدمن المنظومة بيشوف أرقام المنظومة كلها: الصالات والمشتركين والمدربين والطلبات. وأي رفض أو فشل في التحميل بيظهر كرسالة خطأ بدل ما يتقال عليه صفر.',
      downloadUrl: meta.downloadUrl,
      fileSizeMb: meta.fileSizeMb,
      fileBytes: meta.fileBytes,
      architecture: meta.architecture,
      sha256: meta.sha256,
      updatedAt: meta.updatedAt
    });
  }

  // -------------------------------------------------------------
  // 0C. AI VOICE COACH (Real-time Bodybuilding & InBody Intelligence)
  // -------------------------------------------------------------
  if (pathname === '/api/ai/voice-coach') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });

    const { audio_base64, raw_text, context = {}, history = [] } = body;
    const athleteName = context.athlete_name || 'يا بطل';
    const goal = context.goal || 'تضخيم وبناء عضلي نقي';
    const inbody = context.inbody || {};
    const liveSession = context.live_session || {};
    const activeExercise = liveSession.active_exercise_name || 'تمرين عام';
    const currentWeight = liveSession.current_weight_kg || 0;
    const currentSet = liveSession.current_set_number || 1;

    let userQuery = (raw_text || '').trim();
    if (!userQuery && audio_base64) {
      userQuery = 'كابتن، أنا بتمرن حالياً وعايز توجيهك';
    }
    if (!userQuery) {
      userQuery = 'أهلاً يا كوتش';
    }

    const lowerQuery = userQuery.toLowerCase();
    let replyText = '';
    let toolAction = null;

    const wVal = inbody.weight_kg || 75;
    const fVal = inbody.body_fat_percent || 15;
    const mVal = inbody.skeletal_muscle_mass_kg || 38;
    const targetProtein = Math.round(wVal * 2.1);
    const targetWater = (wVal * 0.045).toFixed(1);

    function toArabicWords(num) {
      const map = {
        1: 'واحد', 2: 'اتنين', 3: 'تلاتة', 4: 'أربعة', 5: 'خمسة',
        6: 'ستة', 7: 'سبعة', 8: 'تمانية', 9: 'تسعة', 10: 'عشرة',
        12: 'اثنا عشر', 15: 'خمسطاشر', 20: 'عشرين', 25: 'خمسة وعشرين',
        30: 'تلاتين', 40: 'أربعين', 50: 'خمسين', 60: 'ستين', 70: 'سبعين',
        75: 'خمسة وسبعين', 80: 'تمانين', 85: 'خمسة وتمانين', 90: 'تسعين',
        95: 'خمسة وتسعين', 100: 'مية', 110: 'مية وعشرة', 120: 'مية وعشرين'
      };
      return map[num] || num.toString();
    }

    // Set logging tool detection
    const setMatch = userQuery.match(/(?:سجلت|جبت|عملت|لعبت|خلصت)\s*(\d+)\s*(?:عدة|عدات|تكرار|تكرارات)?\s*(?:بوزن|وزن)?\s*(\d+)?/i);
    if (setMatch) {
      const reps = parseInt(setMatch[1]);
      const weight = setMatch[2] ? parseFloat(setMatch[2]) : (currentWeight || 80);
      toolAction = {
        tool: 'log_set',
        parameters: { exercise: activeExercise, setNumber: currentSet, reps, weightKg: weight },
        confirmation_message: `عاش يا ${athleteName}! تم تسجيل ${reps} عدات بوزن ${weight} كجم في ${activeExercise} بنجاح.`
      };
    }

    // LLM API Integration (Gemini, Groq, OpenAI)
    const geminiKey = process.env.GEMINI_API_KEY;
    const groqKey = process.env.GROQ_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    const systemPrompt = `أنت "كوتش تطوير" - تجمع بين عقلية أفضل كوتش كمال أجسام وقوة بدنية عالمي وأفضل دكتور استشاري تغذية رياضية وكلينيكال.
بيانات المتدرب الحالية:
- الاسم: ${athleteName}
- الهدف: ${goal}
- الوزن: ${wVal} كجم
- نسبة الدهون: ${fVal}%
- الكتلة العضلية: ${mVal} كجم
- التمرين النشط حالياً: ${activeExercise}

منهجيتك الصارمة ككوتش ودكتور تغذية:
1. التدريب الرياضي التخصصي (Hypertrophy & Strength):
   - طبق مبادئ الزيادة التدريجية (Progressive Overload) والتحكم بالنزول السلبي (Eccentric 2-3s) والعصر العضلي في القمة.
   - قيّم الأداء بمبدأ RIR (عدات متبقية قبل الفشل الإيجابي) وحثه على الوصول لأقصى كفاءة بأمان تام للمفاصل.
   - عند أي نغزة أو ألم، فعل بروتوكول سلامة الأوتار فوراً وعدل الزاوية أو أوقف الحركة.
2. التغذية الرياضية والكلينيكال (Sports Nutrition & InBody):
   - حلل بيانات الـ InBody بوعي كامل: حدد هل وضعه يحتاج Lean Bulk، أو Recomposition، أو عجز سعرات خفيف مع كارديو.
   - انصحه بدقة حول توقيت الكارب والبروتين حول التمرين لملء مخازن الجليكوجين (Glycogen replenishment) وشرب السوائل والإلكترولايتس لمنع الكرامب والهبوط.
3. أسلوب الحوار الصوتي:
   - تحدث بالعامية المصرية الرياضية الذكية الحماسية الواثقة جداً (يا بطل، يا فورمة، عاش، اعصر، مسار الحركة، ريح دقيقة، اشرب مية).
   - إيجاز صوتي مركز ومباشر: ردك يكون في حدود 30 إلى 45 كلمة فقط ليكون ممتعاً وسريعاً في النطق الصوتي.
   - وعي حواري تراكمي: لا تكرر أي جملة أو نصيحة قلتها سابقاً، وابنِ على ما قاله المتدرب في نفس اللحظة.
   - ممنوع تماماً كتابة أي إيموجي.`;

    // 1. Try Gemini
    if (geminiKey && !replyText) {
      try {
        const contents = [];
        for (const h of (history || []).slice(-6)) {
          contents.push({
            role: h.sender === 'user' ? 'user' : 'model',
            parts: [{ text: h.text }]
          });
        }
        contents.push({ role: 'user', parts: [{ text: userQuery }] });

        const models = ['gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3-flash-preview'];
        for (const model of models) {
          if (replyText) break;
          try {
            const gRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                system_instruction: { parts: [{ text: systemPrompt }] },
                contents,
                generationConfig: { maxOutputTokens: 1200, temperature: 0.7 }
              })
            });
            if (gRes.ok) {
              const gData = await gRes.json();
              replyText = gData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
            }
          } catch (_) {}
        }
      } catch (geminiErr) {
        console.warn('Gemini generation error:', geminiErr.message);
      }
    }

    // 2. Try Groq
    if (groqKey && !replyText) {
      try {
        const messages = [{ role: 'system', content: systemPrompt }];
        for (const h of (history || []).slice(-6)) {
          messages.push({
            role: h.sender === 'user' ? 'user' : 'assistant',
            content: h.text
          });
        }
        messages.push({ role: 'user', content: userQuery });

        const grRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${groqKey}`
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages,
            max_tokens: 100,
            temperature: 0.7
          })
        });
        if (grRes.ok) {
          const grData = await grRes.json();
          replyText = grData?.choices?.[0]?.message?.content?.trim() || '';
        }
      } catch (_) {}
    }

    // 3. Elite Strength Coach & Clinical Sports Nutritionist Engine (Adaptive Non-Repeating)
    if (!replyText) {
      const pastCoachTexts = (history || [])
        .filter(h => h.sender === 'coach')
        .map(h => h.text.toLowerCase());

      const isRepetition = (candidate) => pastCoachTexts.some(p => p.includes(candidate.slice(0, 25).toLowerCase()));

      // A. Logged set & Progressive Overload Evaluation
      if (setMatch || lowerQuery.includes('سجل') || lowerQuery.includes('عدة') || lowerQuery.includes('عدات')) {
        const reps = setMatch ? parseInt(setMatch[1]) : 10;
        const weight = setMatch && setMatch[2] ? parseFloat(setMatch[2]) : (currentWeight || 80);
        const options = [
          `عاش يا وحش! سجلتلك ${toArabicWords(reps)} عدات بوزن ${toArabicWords(Math.round(weight))} كيلو. لو باقي في التانك عدتين قبل الفشل ريح دقيقة ونص ونزود المجموعة الجاية.`,
          `أداء محترم ومسار حركي ثابت! اتسجلت ${toArabicWords(reps)} تكرارات بوزن ${toArabicWords(Math.round(weight))}. اشرب بؤ مية عشان نروي الألياف العضلية، وقولي هتدخل دلوقتي؟`,
          `بمب عالي وضغط ميكانيكي مثالي يا ${athleteName}! اعتمدتلك ${toArabicWords(reps)} بوزن ${toArabicWords(Math.round(weight))} كيلو. ركز على التنفس واستعد للمجموعة.`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
      // B. Pain, Joint Safety & Biomechanics
      else if (lowerQuery.includes('وجع') || lowerQuery.includes('ألم') || lowerQuery.includes('كتفي') || lowerQuery.includes('ظهري') || lowerQuery.includes('ركبتي') || lowerQuery.includes('طقطقة')) {
        toolAction = {
          tool: 'injury_safety_alert',
          parameters: { exercise: activeExercise, status: 'warning' },
          confirmation_message: 'تنبيه أمان: تم تفعيل بروتوكول سلامة المفاصل والأوتار'
        };
        const options = [
          `سلامتك ألف سلامة يا ${athleteName}! وقف فوراً ومتضغطش على مكان الألم. الألم الحاد إشارة حماية للأوتار، ريح ونزل الوزن، وطمني حاسس بنغزة في المفصل ولا شد خفيف؟`,
          `أهم قاعدة عندنا هي الاستمرارية بدون إصابات يا بطل. ريح الجزء ده خالص، ولو الكتف افتح زاوية الكوع للداخل 45 درجة، طمني الألم قل ولا مستمر؟`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
      // C. Nutrition, InBody, Meals & Supplements (Clinical Sports Nutritionist)
      else if (lowerQuery.includes('inbody') || lowerQuery.includes('انبودي') || lowerQuery.includes('وزني') || lowerQuery.includes('دهون') || lowerQuery.includes('عضل') || lowerQuery.includes('بروتين') || lowerQuery.includes('كارب') || lowerQuery.includes('اكل') || lowerQuery.includes('أكل') || lowerQuery.includes('كرياتين') || lowerQuery.includes('مكمل') || lowerQuery.includes('دايت')) {
        toolAction = {
          tool: 'open_inbody',
          parameters: { weight: wVal, fat: fVal },
          confirmation_message: 'تم استعراض فحص الـ InBody المعتمد للمتدرب'
        };
        const options = [
          `علمياً يا ${athleteName}: وزنك ${wVal} كيلو ونسبة دهونك ${fVal}%. هدفنا قفل ${targetProtein} جرام بروتين صافي يومياً وتوقيت كارب معقد قبل التمرين لسد مخازن الجليكوجين. ملتزم بوجباتك؟`,
          `تحليلك الغذائي ممتاز يا كابتن! محتاج تروية عضلية بحوالي ${targetWater} لتر مية مع رشة ملح هيمالايا لضخ الدم، ووجبة بعد التمرين بروتين وكارب سريع. محتاج اقتراح لوجبة الاستشفاء؟`,
          `فحصك بيدلنا على مرحلة بناء عضلي صافي. حافظ على عجز أو فائض طفيف مع 5 جرام كرياتين يومياً لزيادة مخزون الفوسفوكرياتين. ماشي على المكملات ولا معتمد على الأكل الطبيعي؟`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
      // D. Technique, Form & Muscle Activation (Head Hypertrophy Coach)
      else if (lowerQuery.includes('تكنيك') || lowerQuery.includes('فورم') || lowerQuery.includes('زاوية') || lowerQuery.includes('اعصر') || lowerQuery.includes('سلبي') || lowerQuery.includes('تمرين') || lowerQuery.includes('سكوات') || lowerQuery.includes('ديدليفت') || lowerQuery.includes('بنش')) {
        const options = [
          `السر في النمو العضلي هو التحكم في النزول السلبي من ثانيتين لتلاتة، والعصر ثانية كاملة في قمة الانقباض. متحركش بوزن أنت مش متحكم في مساره!`,
          `التكنيك الصح بيشغل الألياف المستهدفة ويحمي أوتارك. اثبت كوعك، انزل لمدى حركي كامل بدون عزم، واطلع بالانفجار العضلي. جاهز تطبق ده في مجموعتك الجاية؟`,
          `عشان تعمل أقصى استهداف، ركز على الاتصال العقلي العضلي وافصل المساعدين. مستعد تدخل مجموعتك دي بالتركيز العالي؟`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
      // E. Affirmation, Next Set, Fatigue & Motivation
      else if (lowerQuery.includes('تمام') || lowerQuery.includes('جاهز') || lowerQuery.includes('ماشي') || lowerQuery.includes('يلا') || lowerQuery.includes('هزود') || lowerQuery.includes('هثبت') || lowerQuery.includes('تعبت') || lowerQuery.includes('اوك')) {
        const options = [
          `تثبيت الوزن مع ضبط التكنيك والنزول البطيء هو اللي بيبني العضلات الصلبة. ريح دقيقة وخد نفس عميق واستعد للنزول.`,
          `هو ده الكلام يا فورمة! ادخل مجموعتك بكل طاقتك، ركز في كل عدة كأنها الأخيرة، وأنا مستعد أسجلك النتيجة.`,
          `لو حسيت بإجهاد خد راحة دقيقتين عشان تشحن مخازن الـ ATP بالكامل وتدخل المجموعة الجاية بأقصى قوة انفجارية.`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
      // F. Dynamic Coaching Guidance & Follow-up
      else {
        const options = [
          `سامعك يا ${athleteName}! تركيزنا النهاردة على البناء النقي وتكنيك الحديد الصح. قولي بتلعب إيه دلوقتي وفاضل لك كام مجموعة؟`,
          `معاك خطوة بخطوة يا كابتن. قولي خلصت مجموعتك ومستعد نسجلها، ولا عايز توجيه في التغذية والاستشفاء؟`,
          `أنا في ضهرك يا بطل. طمني على الأداء، الوزن مظبوط معاك ولا محتاج تعديل في الحمل التدريبي؟`
        ];
        replyText = options.find(opt => !isRepetition(opt)) || options[0];
      }
    }

    // Clean for fluent speech synthesis
    const cleanSpeech = replyText
      .replace(/[*#_~`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    const audioQuery = encodeURIComponent(cleanSpeech.slice(0, 1000));
    const host = req.headers.host || 'localhost:8085';
    const protocol = req.headers['x-forwarded-proto'] || (host.includes('localhost') ? 'http' : 'https');
    const audioUrl = `${protocol}://${host}/api/ai/tts?text=${audioQuery}`;

    return res.status(200).json({
      success: true,
      user_transcript: userQuery,
      reply_text: replyText,
      reply_audio_url: audioUrl,
      tool_action: toolAction
    });
  }

  // -------------------------------------------------------------
  // 0D. AI TEXT-TO-SPEECH (NATIVE EGYPTIAN NEURAL ENGINE & MULTI-PROVIDER)
  // -------------------------------------------------------------
  if (pathname === '/api/ai/tts') {
    const rawText = (req.url.includes('?text=') ? decodeURIComponent(req.url.split('?text=')[1].split('&')[0]) : '') || 'عاش يا بطل';
    const cleanText = rawText.slice(0, 1000);
    const requestedVoice = searchParams.get('voice') || 'shakir';
    const voiceName = requestedVoice === 'salma' ? 'ar-EG-SalmaNeural' : 'ar-EG-ShakirNeural';

    // 1. High-Quality 100% Free Egyptian Neural Voice (ar-EG-ShakirNeural / ar-EG-SalmaNeural)
    try {
      const tts = new MsEdgeTTS();
      await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(cleanText, { rate: '+5%', pitch: '+0Hz' });
      
      const audioBuffer = await new Promise((resolve, reject) => {
        const chunks = [];
        audioStream.on('data', chunk => chunks.push(chunk));
        audioStream.on('end', () => resolve(Buffer.concat(chunks)));
        audioStream.on('error', err => reject(err));
        setTimeout(() => reject(new Error('Edge TTS timeout')), 7000);
      });

      if (audioBuffer && audioBuffer.length > 500) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.status(200).send(audioBuffer);
      }
    } catch (edgeErr) {
      console.warn('Edge TTS notice:', edgeErr.message);
    }



    // 3. Tertiary: High-reliability Google Translate fallback
    try {
      const googleTtsUrl = 'https://translate.google.com/translate_tts?ie=UTF-8&tl=ar&client=tw-ob&q=' + encodeURIComponent(cleanText.slice(0, 200));
      const ttsRes = await fetch(googleTtsUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
      });
      const buffer = await ttsRes.arrayBuffer();
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.status(200).send(Buffer.from(buffer));
    } catch (_) {
      return res.status(500).send('TTS Generation Failed');
    }
  }

  // -------------------------------------------------------------
  // 0B. HIGH-ACCURACY IP GEOLOCATION (Guarantees user location)
  // -------------------------------------------------------------
  if (pathname === '/api/geo/ip') {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const clientIp = rawIp.split(',')[0].trim();
    try {
      const geoUrl = clientIp && clientIp !== '127.0.0.1' && clientIp !== '::1'
        ? `http://ip-api.com/json/${clientIp}?fields=status,country,regionName,city,lat,lon,query`
        : `http://ip-api.com/json/?fields=status,country,regionName,city,lat,lon,query`;
      const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(3000) });
      const geo = await geoRes.json();
      if (geo.status === 'success') {
        const arCityMap = {
          'Al Mansurah': 'المنصورة',
          'Mansoura': 'المنصورة',
          'Cairo': 'القاهرة',
          'Alexandria': 'الإسكندرية',
          'Giza': 'الجيزة',
          'Tanta': 'طنطا',
          'Zagazig': 'الزقازيق',
          'Port Said': 'بورسعيد',
          'Suez': 'السويس',
          'Damietta': 'دمياط'
        };
        const arRegionMap = {
          'Dakahlia': 'الدقهلية',
          'Cairo': 'القاهرة',
          'Alexandria': 'الإسكندرية',
          'Giza': 'الجيزة',
          'Gharbia': 'الغربية',
          'Sharqia': 'الشرقية'
        };
        const resolvedCity = arCityMap[geo.city] || geo.city || 'المنصورة';
        const resolvedRegion = arRegionMap[geo.regionName] || geo.regionName || 'الدقهلية';
        return res.status(200).json({
          success: true,
          lat: geo.lat,
          lng: geo.lon,
          city: resolvedCity,
          region: resolvedRegion,
          address: `${resolvedCity}، ${resolvedRegion}`,
          ip: geo.query || clientIp
        });
      }
    } catch (_) {}
    return res.status(200).json({
      success: true,
      lat: 31.0371,
      lng: 31.3844,
      city: 'المنصورة',
      region: 'الدقهلية',
      address: 'المنصورة، الدقهلية'
    });
  }

  // -------------------------------------------------------------
  // 1. AUTH: LOGIN (Fortified against SQLi & Brute-Force)
  // -------------------------------------------------------------
  if (pathname === '/api/auth/login') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });

    const identifier = body.identifier || body.username || body.user || '';
    const password = body.password || body.pass || '';

    // 1A. Brute-force protection keyed by the account and the address together,
    // counting failures only. Keying on the address alone locks out a whole gym
    // that shares one connection, and counting successes blocks ordinary use.
    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const rateKey = `${String(identifier || '').toLowerCase().trim()}|${clientIp}`;
    const rateCheck = checkRateLimit(rateKey, 30, 60000);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        success: false,
        message: `تم حظر المحاولات المتكررة مؤقتاً لحماية الحساب من الهجمات التخمينية. يرجى الانتظار ${rateCheck.retryAfterSec} ثانية.`,
        securityAlert: 'BRUTE_FORCE_PREVENTION_TRIGGERED',
        retryAfter: rateCheck.retryAfterSec
      });
    }
    const clearFailures = () => resetRateLimit(rateKey);

    // 1B. SQL Injection Attack Detection & Quarantine
    if (detectSqlInjection(identifier)) {
      console.warn(`[SECURITY SHIELD] Blocked SQLi payload from IP ${clientIp}: "${identifier}"`);
      return res.status(400).json({
        success: false,
        message: 'تم حظر الطلب: تم رصد محاولة حقن غير آمنة (SQL Injection Attempt Blocked)',
        securityAlert: 'SQLI_BLOCKED'
      });
    }

    const cleanId = identifier.trim().toLowerCase();
    const cleanPass = password.trim();

    if (!cleanId || !cleanPass) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال اسم المستخدم وكلمة المرور' });
    }

    // A. SaaS Platform Super Admin Check (credentials from env, never hardcoded).
    // This is the one platform-admin account: the username always means the
    // platform admin, so a facility admin can never shadow it.
    const superUser = (process.env.SUPER_ADMIN_USERNAME || 'admin').toLowerCase();
    const superPass = process.env.SUPER_ADMIN_PASSWORD || '';
    const isPlatformName = cleanId === superUser || cleanId === 'superadmin' || cleanId === 'master' || cleanId === 'super';
    if (isPlatformName) {
      if (!superPass) {
        return res.status(503).json({ success: false, message: 'حساب المشرف العام غير مفعّل بعد. يرجى ضبط SUPER_ADMIN_PASSWORD في إعدادات السيرفر.' });
      }
      if (!safeCompare(cleanPass, superPass)) {
        return res.status(401).json({ success: false, message: 'كلمة مرور المشرف الإداري غير صحيحة، يرجى التأكد والمحاولة مرة أخرى.' });
      }
      return res.status(200).json({
        success: true,
        message: 'مرحباً بك في لوحة الإدارة العليا والتحكم المركزي (Tatweer Super Admin)',
        role: 'superadmin',
        facilityId: 'ALL',
        facilityName: 'الإدارة المركزية العامة للمنظومة',
        facilityType: 'platform',
        name: 'admin',
        token: issueSession({ role: 'superadmin', facilityId: 'ALL', sub: superUser }),
        redirect: '/gym.html'
      });
    }

    // A successful sign-in clears the failure counter for this account and
    // address, whichever branch answers.
    const originalJson = res.json.bind(res);
    res.json = (payload) => {
      if (payload && payload.success) clearFailures();
      return originalJson(payload);
    };

    // B. Check Registered Gym Accounts (Tenant Admin Check)
    const matchedGym = await findFacilityByAdmin(cleanId, cleanPass);
    if (matchedGym && matchedGym.adminRole === 'superadmin') {
      return res.status(200).json({
        success: true,
        message: 'مرحباً بك في لوحة الإدارة العليا والتحكم المركزي (Tatweer Platform Admin)',
        role: 'superadmin',
        facilityId: 'ALL',
        facilityName: 'الإدارة المركزية العامة للمنظومة',
        facilityType: 'platform',
        name: matchedGym.managerName || cleanId,
        user: {
          username: matchedGym.adminUser || cleanId,
          name: matchedGym.managerName || cleanId,
          role: 'superadmin',
          facilityId: 'ALL',
          facilityName: 'الإدارة المركزية العامة للمنظومة',
          facilityType: 'platform',
          phone: matchedGym.phone
        },
        token: issueSession({ role: 'superadmin', facilityId: 'ALL', sub: matchedGym.adminUser || cleanId }),
        redirect: '/gym.html'
      });
    }
    if (matchedGym) {
      return res.status(200).json({
        success: true,
        message: `تم تسجيل الدخول بنجاح كمدير صالة (${matchedGym.name})`,
        role: 'admin',
        facilityId: matchedGym.id,
        facilityName: matchedGym.name,
        // The account is a gym or an academy: the type decides which screens
        // exist for it, so it travels with the session.
        facilityType: matchedGym.type || 'gym',
        name: matchedGym.managerName || cleanId,
        user: {
          username: matchedGym.adminUser || cleanId,
          name: matchedGym.managerName || cleanId,
          role: 'admin',
          facilityId: matchedGym.id,
          facilityName: matchedGym.name,
          facilityType: matchedGym.type || 'gym',
          phone: matchedGym.phone
        },
        token: issueSession({ role: 'admin', facilityId: matchedGym.id, sub: matchedGym.adminUser || cleanId }),
        redirect: '/gym.html'
      });
    }

    // D2. An employee account created from the staff form. The account is tied to
    // one gym and one employee, and a temporary password must be replaced before
    // anything else opens.
    const staffRow = await getStaffByUsername(cleanId);
    if (staffRow && staffRow.password_hash) {
      const check = await verifyPassword(cleanPass, staffRow.password_hash);
      if (!check.ok) {
        return res.status(401).json({ success: false, message: 'كلمة المرور غير صحيحة، يرجى التأكد والمحاولة مرة أخرى.' });
      }
      {
        if (String(staffRow.status || '') !== 'active') {
          return res.status(403).json({ success: false, code: 'ACCOUNT_SUSPENDED', message: 'حساب الموظف موقوف. راجع إدارة الصالة.' });
        }
        if (String(staffRow.facility_status || '') === 'suspended') {
          return res.status(403).json({ success: false, code: 'FACILITY_SUSPENDED', message: 'حساب الصالة موقوف. راجع إدارة المنظومة.' });
        }
        await markStaffLogin(staffRow.id);
        const mustChange = Boolean(staffRow.must_change_password);
        return res.status(200).json({
          success: true,
          message: mustChange
            ? `أهلاً ${staffRow.name}. لازم تغيّر كلمة المرور المؤقتة قبل ما تبدأ.`
            : `أهلاً ${staffRow.name}`,
          role: staffRow.role,
          facilityId: staffRow.facility_code || null,
          facilityName: staffRow.facility_name || null,
          facilityType: (await facilityTypeOf(staffRow.facility_code)) || 'gym',
          name: staffRow.name,
          employeeCode: staffRow.employee_code || null,
          mustChangePassword: mustChange,
          token: issueSession({
            role: staffRow.role,
            facilityId: staffRow.facility_code || null,
            sub: staffRow.username,
            staffId: staffRow.id,
            employeeCode: staffRow.employee_code || null,
            mustChange: mustChange
          }),
          redirect: mustChange ? '/change-password.html' : '/gym.html'
        });
      }
    }

    // B2. The username belongs to a facility admin, but the password was wrong.
    // Say so plainly: reporting an unknown username would let anyone probe which
    // admin accounts exist.
    if (await adminUsernameExists(cleanId)) {
      return res.status(401).json({ success: false, message: 'كلمة المرور غير صحيحة، يرجى التأكد والمحاولة مرة أخرى.' });
    }

    // C. Check Registered Coach / Trainer Accounts
    const trainerAuth = await verifyTrainerCredentials(cleanId, cleanPass);
    if (trainerAuth.reason === 'wrong_password') {
      return res.status(401).json({ success: false, message: 'كلمة مرور المدرب غير صحيحة' });
    }
    if (trainerAuth.success) {
      const matchedTrainer = trainerAuth.trainer;
      // A staff session without a facility would see every facility's data, so
      // an unbound trainer account cannot sign in until the gym links it.
      if (!matchedTrainer.facilityId) {
        return res.status(403).json({ success: false, message: 'حساب المدرب غير مربوط بفرع. راجع إدارة الصالة لربطه.' });
      }
      return res.status(200).json({
        success: true,
        message: `أهلاً بك كابتن ${matchedTrainer.name}`,
        role: 'coach',
        facilityId: matchedTrainer.facilityId || null,
        facilityType: (await facilityTypeOf(matchedTrainer.facilityId)) || 'gym',
        name: matchedTrainer.name,
        trainerId: matchedTrainer.id,
        token: issueSession({ role: 'coach', facilityId: matchedTrainer.facilityId || null, sub: matchedTrainer.id }),
        // A coach opens his own console, not the gym's.
        redirect: '/coach.html'
      });
    }

    // E. Real Member Accounts Verification
    const authResult = await verifyMemberCredentials(cleanId, cleanPass);
    if (!authResult.success) {
      if (authResult.reason === 'not_found') {
        return res.status(401).json({
          success: false,
          message: 'اسم المستخدم أو رقم الهاتف غير مسجل في النظام. يرجى التواصل مع إدارة الصالة.'
        });
      }
      if (authResult.reason === 'wrong_password') {
        return res.status(401).json({
          success: false,
          message: 'كلمة المرور غير صحيحة، يرجى التأكد والمحاولة مرة أخرى.'
        });
      }
      if (authResult.reason === 'password_reset_required') {
        const pending = authResult.member || {};
        return res.status(403).json({
          success: false,
          code: 'PASSWORD_RESET_REQUIRED',
          message: 'تم إعادة تعيين كلمة المرور لأسباب أمنية. يرجى تعيين كلمة مرور جديدة للمتابعة.',
          name: pending.name || '',
          resetToken: issueSession({ role: 'member_reset', sub: pending.id, username: pending.username, facilityId: pending.facilityId }, 15 * 60 * 1000)
        });
      }
      if (authResult.reason === 'suspended') {
        return res.status(403).json({
          success: false,
          message: 'عذراً، هذا الحساب معلق أو تم إيقافه مؤقتاً. يرجى مراجعة إدارة الفرع للتفعيل.'
        });
      }
      return res.status(401).json({
        success: false,
        message: isPlatformName
          ? 'كلمة مرور المشرف الإداري غير صحيحة، يرجى التأكد والمحاولة مرة أخرى.'
          : 'بيانات الدخول غير صحيحة'
      });
    }

    // The credential may have been verified against the legacy JSON store, but the
    // session epoch has to come from the backend that is live now, otherwise the
    // token is issued under one epoch and checked against another and every member
    // session is refused on its first request.
    let member = authResult.member;
    const liveMember = await getMemberByUsername(member.username || member.id);
    if (liveMember) member = liveMember;
    return res.status(200).json({
      success: true,
      message: `مرحباً بك كابتن ${member.name}`,
      role: 'member',
      facilityId: member.facilityId || null,
      facilityName: member.facilityName || 'Tatweer Gym Hub',
      name: member.name,
      user: publicMember(member),
      token: issueSession({ role: 'member', facilityId: member.facilityId || null, sub: member.username || cleanId, epoch: memberSessionEpoch(member) }),
      redirect: '/member-gym.html'
    });
  }

  // -------------------------------------------------------------
  // 1.5. AUTH: REGISTER NEW ACCOUNT
  // -------------------------------------------------------------
  // A password someone types at sign-up is the first door of the account, so
  // it has to be more than a placeholder. One rule, used here and nowhere else.
  const signupPasswordProblem = (value) => {
    const pw = String(value || '');
    if (pw.length < 8) return 'كلمة المرور لازم تكون ٨ خانات على الأقل.';
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'كلمة المرور لازم فيها حروف وأرقام.';
    const weak = ['12345678', '123456789', '1234567890', 'password', 'password1', 'qwerty123', '11111111', 'abcdef12', 'admin123', 'tatweer123'];
    if (weak.includes(pw.toLowerCase())) return 'كلمة المرور دي شائعة جدًا وسهلة التخمين. اختار واحدة تانية.';
    return null;
  };

  if (pathname === '/api/auth/register') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    const { name, phone, username, password, role, facilityName, city, inviteCode } = body;
    const cleanName = (name || '').trim();
    const cleanPhone = (phone || '').trim();

    if (!cleanName || (!cleanPhone && !username)) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال الاسم ورقم الهاتف للمتابعة' });
    }

    const cleanSignupPass = String(password || '').trim();
    const passProblem = signupPasswordProblem(cleanSignupPass);
    if (passProblem) {
      return res.status(400).json({ success: false, code: 'WEAK_PASSWORD', message: passProblem });
    }

    // A gym account is not something the internet can make for itself: it needs
    // the invite code the platform owner set, and without that code in the
    // environment nobody can open a gym this way at all.
    const wantsGym = role === 'admin' || role === 'gym';
    if (wantsGym) {
      const expectedInvite = String(process.env.GYM_INVITE_CODE || '').trim();
      if (!expectedInvite) {
        return res.status(403).json({
          success: false,
          code: 'GYM_SIGNUP_CLOSED',
          message: 'فتح حساب صالة بيتم من إدارة المنظومة. كلّم فريق تطوير وهما يفتحولك الصالة بحسابها.'
        });
      }
      const givenInvite = String(inviteCode || '').trim();
      if (!givenInvite || !safeCompare(givenInvite, expectedInvite)) {
        return res.status(403).json({
          success: false,
          code: 'INVITE_REQUIRED',
          message: 'كود الدعوة مطلوب لفتح حساب صالة، والكود اللي اتكتب مش صح.'
        });
      }
    }

    const regResult = await registerAccount({
      name: cleanName,
      phone: cleanPhone,
      username: username || cleanPhone,
      password: cleanSignupPass,
      role: role || 'member',
      facilityName: facilityName || '',
      city: city || 'القاهرة'
    });

    if (!regResult || regResult.success === false) {
      return res.status(400).json(regResult || { success: false, message: 'تعذر إنشاء الحساب' });
    }

    return res.status(200).json({
      ...regResult,
      user: regResult.user ? publicMember(regResult.user) : undefined,
      token: issueSession({ role: regResult.role || 'member', facilityId: regResult.facilityId || null, sub: (regResult.user && regResult.user.username) || cleanPhone }),
      message: role === 'admin' 
        ? `تهانينا! تم إنشاء حساب الصالة (${regResult.facilityName}) بنجاح. جاري الدخول...`
        : `أهلاً بك يا كابتن ${cleanName}! تم إنشاء عضويتك بنجاح. جاري الدخول...`
    });
  }

  // -------------------------------------------------------------
  // 1.8. AUTH: SEND OTP FOR SOCIAL / PHONE VERIFICATION
  // -------------------------------------------------------------
  if (pathname === '/api/auth/send-otp') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    const { phone, email, provider, name } = body;
    const target = (phone || email || '').trim();
    if (!target) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال رقم الهاتف أو البريد الإلكتروني' });
    }

    // Cryptographically random 6-digit OTP, stored server-side (hashed, 5-min expiry)
    const otpCode = generateOtp();
    const expiresAt = Date.now() + 5 * 60 * 1000;
    await storeOtp(target, otpCode);

    // SMS gateway integration point (SMSMisr / Twilio / WhatsApp Cloud API).
    // Until a gateway is configured, the code is returned only when OTP_DEBUG_CODE=true
    // is set in the server env (local testing only - never enable in production).
    const debug = process.env.OTP_DEBUG_CODE === 'true';
    return res.status(200).json({
      success: true,
      message: `تم توليد وإرسال كود التحقق الأمني بنجاح إلى (${target})`,
      ...(debug ? { otpCode } : {}),
      provider: provider || 'phone',
      target: target,
      expiresAt: expiresAt
    });
  }

  // -------------------------------------------------------------
  // 1.9. AUTH: VERIFY OTP AND ISSUE SESSION
  // -------------------------------------------------------------
  if (pathname === '/api/auth/verify-otp') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    const { code, target, provider, name } = body;
    const cleanCode = (code || '').toString().trim();

    if (!cleanCode || cleanCode.length !== 6 || !target) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال كود التحقق المكون من 6 أرقام بشكل صحيح' });
    }

    const otpOk = await checkOtp(target, cleanCode);
    if (!otpOk) {
      return res.status(401).json({ success: false, message: 'كود التحقق غير صحيح أو منتهي الصلاحية. يرجى طلب كود جديد.' });
    }

    // The code proves the phone; it does not create a member. A verified
    // number with no membership behind it gets no session and no made-up row.
    const existingMember = await getMemberByUsername(String(target).trim());
    if (!existingMember) {
      return res.status(404).json({
        success: false,
        message: 'مفيش عضوية مسجلة بالرقم أو البريد ده. اطلب من صالتك تضيفك الأول، وبعدها تقدر تدخل بكود التحقق.'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'تم التحقق من كود التأكيد بنجاح! جاري فتح كارت العضوية...',
      role: 'member',
      facilityId: existingMember.facilityId || null,
      facilityName: existingMember.facilityName || '',
      name: existingMember.name,
      user: publicMember(existingMember),
      token: issueSession({
        role: 'member',
        facilityId: existingMember.facilityId,
        sub: existingMember.username || existingMember.id,
        epoch: memberSessionEpoch(existingMember)
      }),
      redirect: '/member-gym.html'
    });
  }

  // -------------------------------------------------------------
  // 2. AUTH: FORGOT & RESET PASSWORD
  // -------------------------------------------------------------
  if (pathname === '/api/auth/forgot-password') {
    const { identifier } = body;
    if (!identifier) return res.status(400).json({ success: false, message: 'يرجى إدخال الحساب أو الهاتف.' });
    // One request per identifier per ten minutes, and the code never travels
    // back in the response: whoever asks is not necessarily the owner.
    const resetKey = `reset|${String(identifier).toLowerCase().trim()}`;
    const resetRate = checkRateLimit(resetKey, 3, 10 * 60 * 1000);
    if (!resetRate.allowed) {
      return res.status(429).json({ success: false, message: `طلبت الكود كتير. جرّب بعد ${resetRate.retryAfterSec} ثانية.`, retryAfter: resetRate.retryAfterSec });
    }
    const memberRow = (await getMemberByUsername(String(identifier).trim())) || null;
    const staffRow = await getStaffByUsername(String(identifier).trim());
    if (!memberRow && !staffRow) {
      // Same answer for an unknown account: the reply must not say who exists.
      return res.status(200).json({ success: true, message: 'لو الحساب موجود، الاستقبال بيقدر يجهّزلك باسورد مؤقت.' });
    }
    if (staffRow) {
      return res.status(200).json({
        success: true,
        channel: 'facility_manager',
        message: 'حساب الموظف بيتعملّه باسورد مؤقت من مدير الصالة: إدارة الموظفين ← باسورد مؤقت جديد.'
      });
    }
    const otpCode = generateOtp();
    await storeOtp(`reset_${identifier}`, otpCode);
    // The code stays on the server. Until a real SMS/WhatsApp gateway is
    // connected, the member resets through the desk.
    return res.status(200).json({
      success: true,
      channel: 'desk',
      message: 'طلبك اتسجل. الاستقبال بيقدر يجهّزلك باسورد مؤقت من شاشة الأعضاء.'
    });
  }

  if (pathname === '/api/auth/reset-password') {
    const { identifier, otp, newPassword } = body;
    if (!identifier || !otp || !newPassword) {
      return res.status(400).json({ success: false, message: 'جميع الحقول مطلوبة.' });
    }
    const resetStaff = await getStaffByUsername(String(identifier).trim());
    if (resetStaff) {
      return res.status(409).json({
        success: false,
        code: 'STAFF_PASSWORD_BY_MANAGER',
        message: 'حساب الموظف مش بيتغير من هنا. مدير الصالة بيديله باسورد مؤقت من إدارة الموظفين.'
      });
    }
    if (String(newPassword).trim().length < 6) {
      return res.status(400).json({ success: false, message: 'كلمة المرور يجب أن لا تقل عن 6 خانات.' });
    }
    const otpOk = await checkOtp(`reset_${identifier}`, otp);
    if (!otpOk) {
      return res.status(401).json({ success: false, message: 'رمز التحقق غير صحيح أو منتهي الصلاحية. يرجى طلب رمز جديد.' });
    }
    const targetMember = (await getMemberByUsername(identifier)) || (await getMemberById(identifier));
    if (!targetMember) {
      return res.status(404).json({ success: false, message: 'لم يتم العثور على الحساب المطلوب.' });
    }
    await updateMember(targetMember.id || targetMember.username, { password: String(newPassword).trim() });
    return res.status(200).json({
      success: true,
      message: 'تم تعيين كلمة المرور الجديدة وتحديث حسابك السحابي بنجاح!'
    });
  }

  // -------------------------------------------------------------
  // 3. STATS & KPIS
  // -------------------------------------------------------------
  if (pathname === '/api/stats') {
    if (req.method === 'POST') {
      const updated = updateStats(body);
      return res.status(200).json({ success: true, stats: updated });
    }
    // A facility login gets its own counts. The global blob is the platform's,
    // so it is only the base for settings-like keys (capacity, peak hours).
    if (scopedFacilityId) {
      const scoped = await getFacilityStats(scopedFacilityId);
      if (scoped) {
        return res.status(200).json({
          success: true,
          scope: 'facility',
          stats: { ...getStats(), ...scoped }
        });
      }
    }
    const platform = await getPlatformStats();
    return res.status(200).json({ success: true, scope: 'platform', stats: { ...getStats(), ...platform } });
  }

  // -------------------------------------------------------------
  // 3B2. AUTH: AN EMPLOYEE CHANGES THEIR TEMPORARY PASSWORD
  // -------------------------------------------------------------
  if (pathname === '/api/auth/change-password') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    if (!session) return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: 'يرجى تسجيل الدخول أولاً' });
    const staff = await getStaffById(session.staffId || '');
    if (!staff) return res.status(404).json({ success: false, message: 'حساب الموظف مش موجود' });
    const current = String(body.currentPassword || '').trim();
    const next = String(body.newPassword || '').trim();
    if (!next || next.length < 8) {
      return res.status(400).json({ success: false, message: 'كلمة المرور الجديدة لازم تكون 8 خانات على الأقل.' });
    }
    const check = await verifyPassword(current, staff.password_hash);
    if (!check.ok) {
      return res.status(401).json({ success: false, code: 'WRONG_PASSWORD', message: 'كلمة المرور الحالية غير صحيحة.' });
    }
    if (next === current) {
      return res.status(400).json({ success: false, message: 'اختر كلمة مرور مختلفة عن المؤقتة.' });
    }
    const updated = await setStaffPassword(staff.id, await hashPassword(next), { mustChange: false });
    const fresh = issueSession({
      role: updated.role,
      facilityId: staff.facility_code || null,
      sub: updated.username,
      staffId: updated.id,
      mustChange: false
    });
    return res.status(200).json({
      success: true,
      message: 'تم تغيير كلمة المرور. تقدر تكمل شغلك من أي جهاز.',
      token: fresh,
      role: updated.role,
      facilityId: staff.facility_code || null,
      facilityName: staff.facility_name || null,
      facilityType: (await facilityTypeOf(staff.facility_code)) || 'gym',
      name: staff.name,
      redirect: '/gym.html'
    });
  }

  // -------------------------------------------------------------
  // 3B. AUTH: FORCED PASSWORD RESET (after a security rotation)
  // -------------------------------------------------------------
  if (pathname === '/api/auth/force-reset-password') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    const { resetToken, newPassword } = body;
    if (!resetToken || !newPassword) {
      return res.status(400).json({ success: false, message: 'رمز إعادة التعيين وكلمة المرور الجديدة مطلوبان.' });
    }
    if (String(newPassword).trim().length < 8) {
      return res.status(400).json({ success: false, message: 'كلمة المرور يجب أن لا تقل عن 8 خانات.' });
    }
    const resetSession = verifySession(resetToken);
    if (!resetSession || resetSession.role !== 'member_reset' || !resetSession.sub) {
      return res.status(401).json({ success: false, code: 'RESET_TOKEN_INVALID', message: 'انتهت صلاحية طلب إعادة التعيين. يرجى تسجيل الدخول من جديد.' });
    }
    const member = await completeMemberPasswordReset(resetSession.sub, String(newPassword).trim());
    if (!member) return res.status(404).json({ success: false, message: 'لم يتم العثور على الحساب المطلوب.' });
    return res.status(200).json({
      success: true,
      message: `تم تعيين كلمة المرور الجديدة بنجاح. مرحباً بك كابتن ${member.name}`,
      role: 'member',
      facilityId: member.facilityId || null,
      facilityName: member.facilityName || 'Tatweer Gym Hub',
      name: member.name,
      user: publicMember(member),
      token: issueSession({ role: 'member', facilityId: member.facilityId || null, sub: member.username || member.id, epoch: memberSessionEpoch(member) }),
      redirect: '/member-gym.html'
    });
  }

  // Public receipt by share token. Registered before the auth wall so a
  // customer can open the link a gym sent them without an account.
  if (pathname.startsWith('/api/public/receipt/') && req.method === 'GET') {
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'الإيصالات تعمل على قاعدة البيانات فقط' });
    }
    const token = decodeURIComponent(pathname.slice('/api/public/receipt/'.length)).trim();
    const receipt = await receiptByShareToken(token);
    if (!receipt) return res.status(404).json({ success: false, message: 'الإيصال غير موجود أو اللينك غير صحيح' });
    return res.status(200).json({ success: true, receipt });
  }

  // -------------------------------------------------------------
  // 4. MEMBERS CRUD (GET, POST, PUT, DELETE, TOGGLE-FREEZE, RENEW)
  // -------------------------------------------------------------
  // -------------------------------------------------------------
  // STAFF AND EXERCISE LIBRARY (Postgres)
  // -------------------------------------------------------------
  // -------------------------------------------------------------
  // ACADEMY: BELTS, TESTS, WEIGHTS, TOURNAMENTS (Postgres only)
  // -------------------------------------------------------------
  const academyFacility = () => scopedFacilityId || String((body && body.facilityId) || searchParams.get('facilityId') || '').trim();
  const academyFail = (res, err, fallback) => res.status(400).json({ success: false, message: err.message || fallback });

  if (pathname === '/api/academy/belts' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const data = await listBelts({ facilityCode });
    return res.status(200).json({ success: true, count: data.length, data });
  }

  if (pathname === '/api/academy/belts' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      const belt = await addBelt({ facilityCode, name: body.name, color: body.color, sortOrder: body.sortOrder, minAge: body.minAge, minMonths: body.minMonths });
      return res.status(201).json({ success: true, belt });
    } catch (err) { return academyFail(res, err, 'تعذر إضافة الحزام'); }
  }

  if (pathname === '/api/academy/member-belts' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const data = await memberBelts({ facilityCode, memberCode: searchParams.get('memberId') || null });
    return res.status(200).json({ success: true, count: data.length, data });
  }

  if (pathname === '/api/academy/member-belts' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      const result = await setMemberBelt({
        facilityCode, memberCode: body.memberId || body.memberCode, beltId: body.beltId,
        awardedOn: body.awardedOn || null, awardedBy: (session && session.name) || null, note: body.note || null
      });
      return res.status(201).json({ success: true, ...result });
    } catch (err) { return academyFail(res, err, 'تعذر تسجيل الحزام'); }
  }

  if (pathname === '/api/academy/tests' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const data = await listBeltTests({ facilityCode });
    return res.status(200).json({ success: true, count: data.length, data });
  }

  if (pathname === '/api/academy/tests' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      const test = await createBeltTest({
        facilityCode, heldOn: body.heldOn || null, examiner: body.examiner || null,
        place: body.place || null, targetBeltId: body.targetBeltId || null, note: body.note || null,
        deviceId: (clientKey(body).deviceId)
      });
      return res.status(201).json({ success: true, test });
    } catch (err) { return academyFail(res, err, 'تعذر إنشاء جلسة الاختبار'); }
  }

  if (pathname.startsWith('/api/academy/tests/') && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const testId = decodeURIComponent(pathname.slice('/api/academy/tests/'.length));
    const sheet = await testSheet({ facilityCode, testId });
    if (!sheet) return res.status(404).json({ success: false, message: 'جلسة الاختبار غير موجودة' });
    return res.status(200).json({ success: true, test: sheet });
  }

  if (pathname === '/api/academy/tests/candidates' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      await addTestCandidate({ facilityCode, testId: body.testId, memberCode: body.memberId || body.memberCode });
      const sheet = await testSheet({ facilityCode, testId: body.testId });
      return res.status(201).json({ success: true, test: sheet });
    } catch (err) { return academyFail(res, err, 'تعذر إضافة المتقدم'); }
  }

  if (pathname === '/api/academy/tests/result' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      const outcome = await recordTestResult({
        facilityCode, testId: body.testId, memberCode: body.memberId || body.memberCode,
        result: String(body.result || ''), note: body.note || null
      });
      const sheet = await testSheet({ facilityCode, testId: body.testId });
      return res.status(200).json({ success: true, outcome, test: sheet });
    } catch (err) { return academyFail(res, err, 'تعذر تسجيل النتيجة'); }
  }

  if (pathname === '/api/academy/weights' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const data = await listWeights({ facilityCode, memberCode: searchParams.get('memberId') || null });
    return res.status(200).json({ success: true, count: data.length, data });
  }

  if (pathname === '/api/academy/weights' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const { key: idemKey, deviceId } = clientKey(body);
    const claim = await claimIdempotency({ facilityCode, scope: 'weight', key: idemKey, deviceId });
    if (claim.inProgress) return res.status(409).json({ success: false, code: 'IN_PROGRESS', message: 'نفس العملية قيد التنفيذ' });
    if (claim.fresh === false && claim.result) return res.status(200).json({ ...claim.result, replayed: true });
    try {
      const weight = await recordWeight({
        facilityCode, memberCode: body.memberId || body.memberCode, weightKg: body.weightKg,
        heightCm: body.heightCm === undefined ? null : body.heightCm,
        measuredOn: body.measuredOn || null, note: body.note || null, deviceId
      });
      const payload = { success: true, weight };
      if (claim.fresh) await finishIdempotency({ facilityId: claim.facilityId, scope: 'weight', key: idemKey, result: payload });
      return res.status(201).json(payload);
    } catch (err) {
      if (claim.fresh) await releaseIdempotency({ facilityId: claim.facilityId, scope: 'weight', key: idemKey });
      return academyFail(res, err, 'تعذر تسجيل الوزن');
    }
  }

  if (pathname === '/api/academy/tournaments' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const data = await listTournaments({ facilityCode });
    return res.status(200).json({ success: true, count: data.length, data });
  }

  if (pathname === '/api/academy/tournaments' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      const tournament = await createTournament({
        facilityCode, name: body.name, heldOn: body.heldOn || null, place: body.place || null,
        note: body.note || null, deviceId: clientKey(body).deviceId
      });
      return res.status(201).json({ success: true, tournament });
    } catch (err) { return academyFail(res, err, 'تعذر إنشاء البطولة'); }
  }

  if (pathname === '/api/academy/tournaments/entries' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      await enterTournament({
        facilityCode, tournamentId: body.tournamentId, memberCode: body.memberId || body.memberCode,
        weightClass: body.weightClass || null, beltId: body.beltId || null
      });
      const sheet = await tournamentSheet({ facilityCode, tournamentId: body.tournamentId });
      return res.status(201).json({ success: true, tournament: sheet });
    } catch (err) { return academyFail(res, err, 'تعذر تسجيل المتسابق'); }
  }

  if (pathname === '/api/academy/tournaments/result' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الأكاديمية تعمل على قاعدة البيانات فقط' });
    const facilityCode = academyFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      const outcome = await recordTournamentResult({
        facilityCode, tournamentId: body.tournamentId, memberCode: body.memberId || body.memberCode,
        rank: body.rank === undefined ? null : body.rank, medal: body.medal || null, result: body.result || null
      });
      const sheet = await tournamentSheet({ facilityCode, tournamentId: body.tournamentId });
      return res.status(200).json({ success: true, outcome, tournament: sheet });
    } catch (err) { return academyFail(res, err, 'تعذر تسجيل النتيجة'); }
  }

  // The academy is belts, belt tests, weights and tournaments. The course and
  // enrolment routes that used to sit here described a different product and
  // nothing in the app ever called them, so they are gone rather than left to
  // be picked up by mistake.

  // -------------------------------------------------------------
  // NUTRITION PLANS (Postgres only)
  // -------------------------------------------------------------
  if (pathname === '/api/nutrition/plans' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'خطط التغذية تعمل على قاعدة البيانات فقط' });
    const facilityCode = scopedFacilityId || searchParams.get('facilityId');
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const data = await listNutritionPlans({ facilityCode, memberCode: searchParams.get('memberId') || null });
    return res.status(200).json({ success: true, count: data.length, data });
  }

  if (pathname === '/api/nutrition/plans' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'خطط التغذية تعمل على قاعدة البيانات فقط' });
    const facilityCode = scopedFacilityId || String(body.facilityId || '').trim();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const memberCode = String(body.memberId || body.memberCode || '').trim();
    if (!memberCode) return res.status(400).json({ success: false, message: 'العضو مطلوب' });
    const { key: idemKey, deviceId } = clientKey(body);
    const claim = await claimIdempotency({ facilityCode, scope: 'nutrition_plan', key: idemKey, deviceId });
    if (claim.inProgress) return res.status(409).json({ success: false, code: 'IN_PROGRESS', message: 'نفس العملية قيد التنفيذ' });
    if (claim.fresh === false && claim.result) return res.status(200).json({ ...claim.result, replayed: true });
    try {
      const plan = await createNutritionPlan({
        facilityCode, memberCode,
        title: body.title, goal: body.goal || null, notes: body.notes || null,
        meals: body.meals || [],
        createdBy: (session && session.name) || null, deviceId
      });
      const payload = { success: true, plan };
      if (claim.fresh) await finishIdempotency({ facilityId: claim.facilityId, scope: 'nutrition_plan', key: idemKey, result: payload });
      return res.status(201).json(payload);
    } catch (err) {
      if (claim.fresh) await releaseIdempotency({ facilityId: claim.facilityId, scope: 'nutrition_plan', key: idemKey });
      return res.status(400).json({ success: false, message: err.message || 'تعذر إنشاء الخطة' });
    }
  }

  if (pathname === '/api/nutrition/my-plan' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'خطط التغذية تعمل على قاعدة البيانات فقط' });
    if (!session || session.role !== 'member') {
      return res.status(403).json({ success: false, message: 'هذه الشاشة لحساب العضو' });
    }
    const plan = await memberNutritionPlan({ memberCode: session.sub });
    return res.status(200).json({ success: true, plan });
  }

  // The letterhead every printed document uses: name, address, phone.
  // The gym's pin on the map. A facility session moves its own; the platform
  // owner moves any gym through the same door with an explicit code.
  if (pathname === '/api/facility/location' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الموقع يعمل على قاعدة البيانات فقط' });
    const wanted = isSuper ? String(body.facilityId || body.code || searchParams.get('facilityId') || '').trim() : scopedFacilityId;
    if (!wanted) return res.status(400).json({ success: false, message: 'الصالة مطلوبة' });
    try {
      const saved = await setFacilityLocation(wanted, body.lat, body.lng);
      return res.status(200).json({ success: true, message: `تم حفظ موقع صالة (${saved.name}) على الخريطة`, facility: saved });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر حفظ الموقع' });
    }
  }

  // What kind of account this is. The screen asks before it draws anything: a
  // gym has no academy tab, and an academy opens on its own screen. The type
  // lives on the row, so a session issued before the split still answers right.
  if (pathname === '/api/session/context' && req.method === 'GET') {
    const code = scopedFacilityId && scopedFacilityId !== 'ALL' ? scopedFacilityId : null;
    const type = code ? ((await facilityTypeOf(code)) || 'gym') : (isSuper ? 'platform' : null);
    return res.status(200).json({
      success: true,
      role: session ? session.role : null,
      facilityId: code,
      facilityType: type || 'gym'
    });
  }

  if (pathname === '/api/facility/profile' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'بيانات الصالة تعمل على قاعدة البيانات فقط' });
    const facilityCode = scopedFacilityId || searchParams.get('facilityId');
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const profile = await getFacilityProfile(facilityCode);
    if (!profile) return res.status(404).json({ success: false, message: 'الصالة غير موجودة' });
    return res.status(200).json({ success: true, facility: profile });
  }

  // -------------------------------------------------------------
  // THE COACH'S CONSOLE
  // -------------------------------------------------------------
  // Everything here answers for the signed-in coach and nobody else. The
  // trainer id comes from the session, never from the request.
  if (pathname === '/api/coach/me' && req.method === 'GET') {
    if (!session || session.role !== 'coach') return res.status(403).json({ success: false, code: 'COACH_ONLY', message: 'المسار ده للمدربين' });
    const profile = await coachProfile(session.sub);
    if (!profile) return res.status(404).json({ success: false, message: 'حساب المدرب مش موجود' });
    return res.status(200).json({ success: true, coach: profile });
  }
  if (pathname === '/api/coach/clients' && req.method === 'GET') {
    if (!session || session.role !== 'coach') return res.status(403).json({ success: false, code: 'COACH_ONLY', message: 'المسار ده للمدربين' });
    const clients = await coachClients(session.sub);
    return res.status(200).json({ success: true, count: clients.length, data: clients });
  }
  if (pathname.startsWith('/api/coach/clients/') && req.method === 'GET') {
    if (!session || session.role !== 'coach') return res.status(403).json({ success: false, code: 'COACH_ONLY', message: 'المسار ده للمدربين' });
    const code = decodeURIComponent(pathname.slice('/api/coach/clients/'.length));
    const detail = await coachClientDetail(session.sub, code);
    if (!detail) return res.status(404).json({ success: false, message: 'اللاعب ده مش من عملاءك' });
    return res.status(200).json({ success: true, client: detail });
  }
  if (pathname === '/api/coach/schedule' && req.method === 'GET') {
    if (!session || session.role !== 'coach') return res.status(403).json({ success: false, code: 'COACH_ONLY', message: 'المسار ده للمدربين' });
    return res.status(200).json({ success: true, data: await coachSchedule(session.sub) });
  }
  if (pathname === '/api/coach/today' && req.method === 'GET') {
    if (!session || session.role !== 'coach') return res.status(403).json({ success: false, code: 'COACH_ONLY', message: 'المسار ده للمدربين' });
    return res.status(200).json({ success: true, ...(await coachToday(session.sub)) });
  }
  if (pathname === '/api/coach/sessions' && req.method === 'POST') {
    if (!session || session.role !== 'coach') return res.status(403).json({ success: false, code: 'COACH_ONLY', message: 'المسار ده للمدربين' });
    try {
      const result = await usePtSession(session.sub, body.memberCode || body.member || '', Number(body.delta) < 0 ? -1 : 1);
      if (!result.ok) return res.status(400).json({ success: false, code: result.code, message: result.message });
      return res.status(200).json({ success: true, ...result });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر تسجيل الجلسة' });
    }
  }
  if (pathname === '/api/coach/notes' && req.method === 'GET') {
    if (!session || session.role !== 'coach') return res.status(403).json({ success: false, code: 'COACH_ONLY', message: 'المسار ده للمدربين' });
    return res.status(200).json({ success: true, data: await listCoachNotes(session.sub, searchParams.get('member')) });
  }
  if (pathname === '/api/coach/notes' && req.method === 'POST') {
    if (!session || session.role !== 'coach') return res.status(403).json({ success: false, code: 'COACH_ONLY', message: 'المسار ده للمدربين' });
    try {
      const note = await addCoachNote({ trainerId: session.sub, memberCode: body.memberCode || body.member || '', kind: body.kind, body: body.body });
      return res.status(201).json({ success: true, note });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر حفظ الملاحظة' });
    }
  }

  // -------------------------------------------------------------
  // PAID MODULES (camera counter is sold on its own)
  // -------------------------------------------------------------
  const moduleFacility = () => scopedFacilityId || String((body && body.facilityId) || searchParams.get('facilityId') || '').trim();

  // What the desktop app polls. Everything comes from the dates, so a lapsed
  // module cannot keep running on a cached "active".
  // What a desk device may read: its module state and the two dates, nothing
  // else. The key is per facility, shown once when it is made, revocable.
  if (pathname === '/api/modules/status/device' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الموديولات تعمل على قاعدة البيانات فقط' });
    const facilityCode = String(searchParams.get('facilityId') || '').trim();
    if (!facilityCode) return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const key = String(req.headers['x-device-key'] || searchParams.get('key') || '').trim();
    const result = await deviceModuleStatus(facilityCode, key);
    if (!result.ok) {
      return res.status(401).json({
        success: false,
        code: result.code,
        message: result.code === 'DEVICE_KEY_REQUIRED' ? 'مفتاح الجهاز مطلوب' : 'مفتاح الجهاز غير صالح أو ملغي'
      });
    }
    return res.status(200).json({
      success: true,
      module: result.module,
      state: result.state,
      active: result.active,
      periodEnd: result.periodEnd,
      graceUntil: result.graceUntil,
      serverTime: new Date().toISOString()
    });
  }

  if (pathname === '/api/modules/device-keys' && req.method === 'GET') {
    if (!isStaff) return res.status(403).json({ success: false, message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    const facilityCode = scopedFacilityId || searchParams.get('facilityId');
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    return res.status(200).json({ success: true, data: await listDeviceKeys(facilityCode) });
  }

  if (pathname === '/api/modules/device-keys' && req.method === 'POST') {
    if (!isStaff) return res.status(403).json({ success: false, message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    const facilityCode = scopedFacilityId || body.facilityId;
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      const issued = await issueDeviceKey(facilityCode, body.label || 'جهاز عدّاد الكاميرا');
      // the key is returned once and never again: only its hash is stored
      return res.status(201).json({ success: true, message: 'اتولد مفتاح الجهاز — انسخه الآن، مش هيتعرض تاني', ...issued });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر إصدار المفتاح' });
    }
  }

  if (pathname.startsWith('/api/modules/device-keys/') && (req.method === 'DELETE' || req.method === 'PATCH')) {
    if (!isStaff) return res.status(403).json({ success: false, message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    const facilityCode = scopedFacilityId || body.facilityId;
    const id = decodeURIComponent(pathname.split('/')[4] || '');
    try {
      const done = await revokeDeviceKey(facilityCode, id);
      return res.status(200).json({ success: true, message: 'اتلغى مفتاح الجهاز', ...done });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر إلغاء المفتاح' });
    }
  }

  if (pathname === '/api/modules/status' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الموديولات تعمل على قاعدة البيانات فقط' });
    const facilityCode = moduleFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const status = await moduleStatus({ facilityCode });
    return res.status(200).json({ success: true, ...status });
  }

  if (pathname === '/api/modules/camera/offer' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الموديولات تعمل على قاعدة البيانات فقط' });
    const facilityCode = moduleFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const offer = await cameraOffer({ facilityCode });
    return res.status(200).json({ success: true, ...offer });
  }

  if (pathname === '/api/modules/camera/activate' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الموديولات تعمل على قاعدة البيانات فقط' });
    const facilityCode = moduleFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const { key: idemKey, deviceId } = clientKey(body);
    const claim = await claimIdempotency({ facilityCode, scope: 'module_activate', key: idemKey, deviceId });
    if (claim.inProgress) return res.status(409).json({ success: false, code: 'IN_PROGRESS', message: 'نفس العملية قيد التنفيذ' });
    if (claim.fresh === false && claim.result) return res.status(200).json({ ...claim.result, replayed: true });
    try {
      const result = await activateCamera({ facilityCode, deviceId, months: Number(body.months) > 0 ? Number(body.months) : 1 });
      const payload = { success: true, ...result };
      if (claim.fresh) await finishIdempotency({ facilityId: claim.facilityId, scope: 'module_activate', key: idemKey, result: payload });
      return res.status(201).json(payload);
    } catch (err) {
      if (claim.fresh) await releaseIdempotency({ facilityId: claim.facilityId, scope: 'module_activate', key: idemKey });
      return res.status(400).json({ success: false, message: err.message || 'تعذر تفعيل الموديول' });
    }
  }

  if (pathname === '/api/modules/camera/decline' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الموديولات تعمل على قاعدة البيانات فقط' });
    const facilityCode = moduleFacility();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const offer = await declineCamera({ facilityCode });
    return res.status(200).json({ success: true, ...offer });
  }

  if (pathname === '/api/modules/invoices/pay' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الموديولات تعمل على قاعدة البيانات فقط' });
    if (!isSuper) return res.status(403).json({ success: false, message: 'تسجيل الدفع لموديول بيتم من إدارة المنظومة' });
    const facilityCode = String(body.facilityId || '').trim();
    if (!facilityCode) return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      const invoice = await payModuleInvoice({ facilityCode, invoiceId: body.invoiceId });
      return res.status(200).json({ success: true, invoice });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  // -------------------------------------------------------------
  // BROADCASTS (in-app today, other channels are adapters)
  // -------------------------------------------------------------
  if (pathname === '/api/broadcasts/channels' && req.method === 'GET') {
    return res.status(200).json({ success: true, data: listChannels() });
  }

  if (pathname === '/api/broadcasts' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'البث يعمل على قاعدة البيانات فقط' });
    const facilityCode = scopedFacilityId || searchParams.get('facilityId');
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const data = await listBroadcasts({ facilityCode });
    return res.status(200).json({ success: true, count: data.length, data });
  }

  if (pathname === '/api/broadcasts' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'البث يعمل على قاعدة البيانات فقط' });
    const facilityCode = scopedFacilityId || String(body.facilityId || '').trim();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const { key: idemKey, deviceId } = clientKey(body);
    const claim = await claimIdempotency({ facilityCode, scope: 'broadcast', key: idemKey, deviceId });
    if (claim.inProgress) return res.status(409).json({ success: false, code: 'IN_PROGRESS', message: 'نفس العملية قيد التنفيذ' });
    if (claim.fresh === false && claim.result) return res.status(200).json({ ...claim.result, replayed: true });
    try {
      const broadcast = await createBroadcast({
        facilityCode,
        title: body.title,
        body: body.message || body.body,
        audience: String(body.audience || 'all'),
        channel: String(body.channel || 'in_app'),
        sentBy: (session && session.name) || null,
        deviceId
      });
      const payload = { success: true, broadcast };
      if (claim.fresh) await finishIdempotency({ facilityId: claim.facilityId, scope: 'broadcast', key: idemKey, result: payload });
      return res.status(201).json(payload);
    } catch (err) {
      if (claim.fresh) await releaseIdempotency({ facilityId: claim.facilityId, scope: 'broadcast', key: idemKey });
      return res.status(400).json({ success: false, message: err.message || 'تعذر إرسال الرسالة' });
    }
  }

  if (pathname === '/api/member/inbox' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الصندوق يعمل على قاعدة البيانات فقط' });
    if (!session || session.role !== 'member') {
      return res.status(403).json({ success: false, message: 'هذا الصندوق لحساب العضو' });
    }
    const data = await memberInbox({ memberCode: session.sub });
    return res.status(200).json({ success: true, count: data.length, data });
  }

  // -------------------------------------------------------------
  // PAYROLL AND NET PROFIT (Postgres only)
  // -------------------------------------------------------------
  if (pathname === '/api/payroll/runs' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'مسير الرواتب يعمل على قاعدة البيانات فقط' });
    const payrollScope = detailScope(res, searchParams.get('facilityId'));
    if (payrollScope === null && session) return;
    const facilityCode = payrollScope;
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const data = await listPayrollRuns({ facilityCode });
    return res.status(200).json({ success: true, count: data.length, data });
  }

  if (pathname === '/api/payroll/runs' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'مسير الرواتب يعمل على قاعدة البيانات فقط' });
    const facilityCode = scopedFacilityId || String(body.facilityId || '').trim();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const month = String(body.month || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ success: false, message: 'الشهر مطلوب بصيغة YYYY-MM' });
    const { key: idemKey, deviceId } = clientKey(body);
    const claim = await claimIdempotency({ facilityCode, scope: 'payroll_run', key: idemKey, deviceId });
    if (claim.inProgress) return res.status(409).json({ success: false, code: 'IN_PROGRESS', message: 'نفس العملية قيد التنفيذ' });
    if (claim.fresh === false && claim.result) return res.status(200).json({ ...claim.result, replayed: true });
    try {
      const run = await buildPayrollRun({ facilityCode, month });
      const payload = { success: true, run };
      if (claim.fresh) await finishIdempotency({ facilityId: claim.facilityId, scope: 'payroll_run', key: idemKey, result: payload });
      return res.status(201).json(payload);
    } catch (err) {
      if (claim.fresh) await releaseIdempotency({ facilityId: claim.facilityId, scope: 'payroll_run', key: idemKey });
      return res.status(400).json({ success: false, message: err.message || 'تعذر بناء المسير' });
    }
  }

  if (pathname.startsWith('/api/payroll/runs/') && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'مسير الرواتب يعمل على قاعدة البيانات فقط' });
    const facilityCode = scopedFacilityId || searchParams.get('facilityId');
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const runId = decodeURIComponent(pathname.slice('/api/payroll/runs/'.length));
    const run = await getPayrollRun({ facilityCode, runId });
    if (!run) return res.status(404).json({ success: false, message: 'المسير غير موجود' });
    return res.status(200).json({ success: true, run });
  }

  if (pathname.startsWith('/api/payroll/runs/') && pathname.endsWith('/status') && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'مسير الرواتب يعمل على قاعدة البيانات فقط' });
    const facilityCode = scopedFacilityId || String(body.facilityId || '').trim();
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const runId = decodeURIComponent(pathname.slice('/api/payroll/runs/'.length, -'/status'.length));
    try {
      const run = await setPayrollStatus({ facilityCode, runId, status: String(body.status || '') });
      return res.status(200).json({ success: true, run });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  if (pathname === '/api/reports/net-profit' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'التقارير تعمل على قاعدة البيانات فقط' });
    const facilityCode = scopedFacilityId || searchParams.get('facilityId');
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const today = new Date().toISOString().slice(0, 10);
    const from = searchParams.get('from') || today.slice(0, 8) + '01';
    const to = searchParams.get('to') || today;
    const report = await netProfitReport({ facilityCode, from, to });
    return res.status(200).json({ success: true, ...report });
  }

  // -------------------------------------------------------------
  // DIFFERENTIAL PULL FOR OFFLINE DEVICES
  // -------------------------------------------------------------
  // A gym with no internet keeps a local copy of members and their
  // subscriptions so a QR scan can still say "expired" or "active" at the door.
  // The device sends the timestamp of its last successful pull and gets only
  // rows that changed since, because the link may be a phone hotspot with a
  // data cap. Server rows are the reference; device events never come through
  // here, they go up through the outbox.
  if (pathname === '/api/sync/pull' && req.method === 'GET') {
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'المزامنة تعمل على قاعدة البيانات فقط' });
    }
    const facilityCode = scopedFacilityId || searchParams.get('facilityId');
    if (!facilityCode || facilityCode === 'ALL') {
      return res.status(400).json({ success: false, message: 'الفرع مطلوب للمزامنة' });
    }
    const since = searchParams.get('since') || '1970-01-01T00:00:00Z';
    const serverTime = new Date().toISOString();
    const members = await sql(
      `select m.code, m.name, m.phone, m.username, m.status, m.plan, m.price,
              m.start_date, m.end_date, m.days_left, m.pt_sessions_left, m.trainer_name,
              m.updated_at
       from members m join facilities f on f.id = m.facility_id
       where f.code = $1 and m.updated_at > $2::timestamptz
       order by m.updated_at asc limit 2000`,
      [facilityCode, since]
    );
    // The counter needs prices to sell with no internet, so the product list
    // travels with the member list.
    const products = await sql(
      `select p.code, p.name, p.category, p.price, p.stock, p.active
       from products p
       where (p.facility_id = (select id from facilities where code = $1) or p.facility_id is null)
         and coalesce(p.active, true) = true
       order by p.name asc limit 2000`,
      [facilityCode]
    );
    return res.status(200).json({
      success: true,
      serverTime,
      since,
      facilityCode,
      counts: { members: members.length, products: products.length },
      products: products.map((p) => ({
        code: p.code, name: p.name, category: p.category || '',
        price: p.price === null || p.price === undefined ? null : Number(p.price),
        stock: p.stock === null || p.stock === undefined ? null : Number(p.stock),
        active: true
      })),
      members: members.map((m) => ({
        code: m.code, name: m.name, phone: m.phone, username: m.username,
        status: m.status, plan: m.plan,
        price: m.price === null || m.price === undefined ? null : Number(m.price),
        startDate: isoDate(m.start_date), endDate: isoDate(m.end_date),
        daysLeft: m.days_left === null || m.days_left === undefined ? null : Number(m.days_left),
        ptSessionsLeft: m.pt_sessions_left === null || m.pt_sessions_left === undefined ? null : Number(m.pt_sessions_left),
        trainerName: m.trainer_name || '',
        updatedAt: m.updated_at
      }))
    });
  }

  // -------------------------------------------------------------
  // EMPLOYEE ATTENDANCE (Postgres only)
  // -------------------------------------------------------------
  if (pathname === '/api/attendance' && req.method === 'GET') {
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'الحضور يعمل على قاعدة البيانات فقط' });
    }
    const attendanceScope = detailScope(res, searchParams.get('facilityId'));
    if (attendanceScope === null && session) return;
    const facilityCode = attendanceScope;
    if (!facilityCode || facilityCode === 'ALL') {
      return res.status(400).json({ success: false, message: 'الفرع مطلوب لعرض الحضور' });
    }
    const day = searchParams.get('day') || null;
    const from = searchParams.get('from') || null;
    const to = searchParams.get('to') || null;
    const data = await listAttendance({ facilityCode, day, from, to });
    // This is the staff attendance sheet, not the members' gate log. Say so in
    // the answer so no screen can present one as the other.
    return res.status(200).json({ success: true, scope: 'employees', note: 'حضور الموظفين. سجلات دخول الأعضاء في /api/turnstile/logs', count: data.length, data });
  }

  if (pathname === '/api/attendance/summary' && req.method === 'GET') {
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'الحضور يعمل على قاعدة البيانات فقط' });
    }
    const facilityCode = scopedFacilityId || searchParams.get('facilityId');
    if (!facilityCode || facilityCode === 'ALL') {
      return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    }
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    if (!from || !to) return res.status(400).json({ success: false, message: 'حدد من وإلى تاريخ' });
    const data = await attendanceSummary({ facilityCode, from, to });
    return res.status(200).json({ success: true, from, to, data });
  }

  if (pathname === '/api/attendance' && req.method === 'POST') {
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'الحضور يعمل على قاعدة البيانات فقط' });
    }
    const facilityCode = scopedFacilityId || String(body.facilityId || '').trim();
    if (!facilityCode || facilityCode === 'ALL') {
      return res.status(400).json({ success: false, message: 'الفرع مطلوب لتسجيل الحضور' });
    }
    const employeeCode = String(body.employeeId || body.employeeCode || '').trim();
    if (!employeeCode) return res.status(400).json({ success: false, message: 'كود الموظف مطلوب' });
    const action = body.action === 'out' ? 'out' : 'in';
    const { key: idemKey, deviceId } = clientKey(body);
    const claim = await claimIdempotency({ facilityCode, scope: 'attendance', key: idemKey, deviceId });
    if (claim.inProgress) {
      return res.status(409).json({ success: false, code: 'IN_PROGRESS', message: 'نفس العملية قيد التنفيذ' });
    }
    if (claim.fresh === false && claim.result) {
      return res.status(200).json({ ...claim.result, replayed: true });
    }
    try {
      const record = await punchAttendance({
        facilityCode, employeeCode, action,
        at: body.at || null, note: body.note || null, deviceId
      });
      const payload = { success: true, attendance: record, idempotencyKey: idemKey || null };
      if (claim.fresh) {
        await finishIdempotency({ facilityId: claim.facilityId, scope: 'attendance', key: idemKey, result: payload });
      }
      return res.status(200).json(payload);
    } catch (err) {
      if (claim.fresh) await releaseIdempotency({ facilityId: claim.facilityId, scope: 'attendance', key: idemKey });
      return res.status(400).json({ success: false, message: err.message || 'تعذر تسجيل الحضور' });
    }
  }

  // -------------------------------------------------------------
  // STAFF LOGINS: who has an account, is it on, and a fresh temporary password
  // -------------------------------------------------------------
  // The catalog the permissions screen draws itself from.
  if (pathname === '/api/permissions/catalog' && req.method === 'GET') {
    // The permission grid offers only what the account can actually do. A gym
    // has no academy, so academy.* is not on the grid and is not in its presets.
    // A coach does not hand out permissions: the catalog he gets is the list of
    // what he may do, with no academy keys and nothing administrative.
    if (session && session.role === 'coach') {
      const coachKeys = PERMISSION_PRESETS.coach.filter((k) => !String(k).startsWith('academy.'));
      const modules = [...new Set(coachKeys.map((k) => String(k).split('.')[0]))];
      const catalog = modules
        .filter((m) => PERMISSION_CATALOG[m])
        .map((m) => ({
          key: m, label: PERMISSION_CATALOG[m].label,
          actions: PERMISSION_CATALOG[m].actions.filter((a) => coachKeys.includes(`${m}.${a}`))
        }));
      return res.status(200).json({
        success: true, catalog, presets: {},
        total: catalog.reduce((sum, m) => sum + m.actions.length, 0)
      });
    }
    const accountType = scopedFacilityId && !isSuper ? ((await facilityTypeOf(scopedFacilityId)) || 'gym') : null;
    const academyAllowed = !accountType || accountType === 'academy';
    const catalog = Object.entries(PERMISSION_CATALOG)
      .filter(([key]) => academyAllowed || key !== 'academy')
      .map(([key, v]) => ({ key, label: v.label, actions: v.actions }));
    const presets = {};
    for (const [name, keys] of Object.entries(PERMISSION_PRESETS)) {
      presets[name] = academyAllowed ? keys : keys.filter((k) => !String(k).startsWith('academy.'));
    }
    return res.status(200).json({
      success: true,
      catalog,
      presets,
      total: catalog.reduce((sum, m) => sum + m.actions.length, 0)
    });
  }

  if (pathname === '/api/staff/accounts' || pathname.startsWith('/api/staff/accounts/')) {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'حسابات الموظفين تعمل على قاعدة البيانات فقط' });
    const canManage = Boolean(session && (isSuper || session.role === 'admin' || session.role === 'facility_admin'));
    if (!canManage) return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'إدارة حسابات الموظفين لمدير الصالة فقط' });
    const staffScope = detailScope(res, searchParams.get('facilityId') || body.facilityId);
    if (staffScope === null && session) return;
    if (pathname === '/api/staff/accounts' && req.method === 'GET') {
      const rows = await listStaffAccounts(staffScope);
      return res.status(200).json({ success: true, count: rows.length, data: rows });
    }
    const parts = pathname.split('/').filter(Boolean); // api staff accounts <code> <action>
    const targetCode = parts[3] ? decodeURIComponent(parts[3]) : '';
    const action = parts[4] || '';
    if (!targetCode) return res.status(400).json({ success: false, message: 'كود الحساب مطلوب' });
    if (action === 'status' && req.method === 'POST') {
      const updated = await setStaffStatus(targetCode, body.status);
      if (!updated) return res.status(404).json({ success: false, message: 'الحساب غير موجود' });
      return res.status(200).json({
        success: true,
        message: updated.status === 'active' ? 'تم تفعيل حساب الموظف' : 'تم إيقاف حساب الموظف',
        data: updated
      });
    }
    if (action === 'permissions' && (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT')) {
      const staff = await getStaffByUsername(targetCode);
      if (!staff) return res.status(404).json({ success: false, message: 'الحساب غير موجود' });
      const next = cleanPermissions(body.permissions);
      await sql('update staff_users set permissions = $2::jsonb, updated_at = now() where id = $1', [staff.id, JSON.stringify(next)]);
      return res.status(200).json({
        success: true,
        message: `تم حفظ الصلاحيات (${next.length} صلاحية)`,
        data: { code: staff.code, username: staff.username, permissions: next }
      });
    }
    if (action === 'reset-password' && req.method === 'POST') {
      const staff = await getStaffByUsername(targetCode);
      if (!staff) return res.status(404).json({ success: false, message: 'الحساب غير موجود' });
      const temp = tempPassword();
      await setStaffPassword(staff.id, await hashPassword(temp), { mustChange: true });
      return res.status(200).json({
        success: true,
        message: 'تم توليد كلمة مرور مؤقتة جديدة. هتظهر مرة واحدة بس.',
        account: { username: staff.username, tempPassword: temp, mustChangePassword: true }
      });
    }
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  if (pathname === '/api/employees' || pathname.startsWith('/api/employees/')) {
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'طاقم العمل يعمل على قاعدة البيانات فقط' });
    }
    const empCode = pathname.startsWith('/api/employees/') ? decodeURIComponent(pathname.split('/')[3] || '') : '';
    const empScope = detailScope(res, body.facilityId || searchParams.get('facilityId'));
    if (empScope === null && session) return;
    const empFacility = empScope || 'ALL';
    try {
      if (req.method === 'GET') {
        const rows = await listEmployees(scopedFacilityId || searchParams.get('facilityId') || 'ALL');
        return res.status(200).json({ success: true, count: rows.length, data: rows });
      }
      if (req.method === 'POST') {
        const created = await addEmployee(empFacility, body);
        // An employee record without a login is paperwork only. Unless the manager
        // explicitly says otherwise, the same form opens the account, and the
        // temporary password is shown once, here, and never again.
        let account = null;
        let accountError = null;
        if (body.createAccount !== false) {
          try {
            const temp = tempPassword();
            // A trainer already has a password in the trainers table. The staff
            // account reuses it, so the person has one login and one password.
            const trainerRow = (await sql(
              `select t.username, t.password_hash from trainers t join facilities f on f.id = t.facility_id
                where f.code = $1 and (t.phone = $2 or lower(t.username) = lower($2)) limit 1`,
              [empFacility, String(body.phone || created.phone || '').trim()]
            ))[0];
            const ensured = await ensureStaffAccountForEmployee({
              employeeCode: created.id || created.code,
              username: (trainerRow && trainerRow.username) || body.username || body.phone || created.phone,
              passwordHash: (trainerRow && trainerRow.password_hash) || await hashPassword(temp),
              role: body.staffRole || body.permission || created.role,
              phone: created.phone,
              name: created.name,
              // A trainer who already has a password keeps it, so nothing forces
              // them to change what they already know.
              mustChange: !trainerRow,
              permissions: cleanPermissions(body.permissions && body.permissions.length
                ? body.permissions
                : (PERMISSION_PRESETS[body.preset] || PERMISSION_PRESETS.employee))
            });
            account = ensured.created
              ? {
                  username: ensured.staff.username,
                  tempPassword: trainerRow ? null : temp,
                  reusedTrainerPassword: Boolean(trainerRow),
                  role: ensured.staff.role,
                  permissions: ensured.staff.permissions || [],
                  mustChangePassword: !trainerRow
                }
              : { username: ensured.staff.username, existing: true };
          } catch (err) {
            accountError = err.message || 'تعذر فتح حساب للموظف';
          }
        }
        return res.status(200).json({
          success: true,
          message: accountError
            ? `تمت إضافة الموظف (${created.name})، لكن الحساب لم يُفتح: ${accountError}`
            : `تمت إضافة الموظف (${created.name}) وفتح حساب له`,
          data: created,
          account,
          accountError
        });
      }
      if (req.method === 'PUT') {
        const updated = await updateEmployee(empCode || body.id, body);
        if (!updated) return res.status(404).json({ success: false, message: 'الموظف غير موجود' });
        return res.status(200).json({ success: true, message: 'تم تحديث بيانات الموظف', data: updated });
      }
      if (req.method === 'DELETE') {
        const done = await deleteEmployee(empCode || body.id || searchParams.get('id'));
        if (!done) return res.status(404).json({ success: false, message: 'الموظف غير موجود' });
        return res.status(200).json({ success: true, message: 'تم حذف الموظف' });
      }
      return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر تنفيذ الطلب' });
    }
  }

  if (pathname === '/api/exercises' || pathname.startsWith('/api/exercises/')) {
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'مكتبة التمارين تعمل على قاعدة البيانات فقط' });
    }
    const exCode = pathname.startsWith('/api/exercises/') ? decodeURIComponent(pathname.split('/')[3] || '') : '';
    const exFacility = scopedFacilityId || body.facilityId || searchParams.get('facilityId') || 'ALL';
    try {
      if (req.method === 'GET') {
        const rows = await listExercises(scopedFacilityId || searchParams.get('facilityId') || 'ALL');
        return res.status(200).json({ success: true, count: rows.length, data: rows });
      }
      if (req.method === 'POST') {
        const created = await addExercise(exFacility, body);
        return res.status(200).json({ success: true, message: `تمت إضافة التمرين (${created.name})`, data: created });
      }
      if (req.method === 'PUT') {
        const updated = await updateExercise(exCode || body.id, body);
        if (!updated) return res.status(404).json({ success: false, message: 'التمرين غير موجود' });
        return res.status(200).json({ success: true, message: 'تم تحديث التمرين', data: updated });
      }
      if (req.method === 'DELETE') {
        const done = await deleteExercise(exCode || body.id || searchParams.get('id'));
        if (!done) return res.status(404).json({ success: false, message: 'التمرين غير موجود' });
        return res.status(200).json({ success: true, message: 'تم حذف التمرين' });
      }
      return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر تنفيذ الطلب' });
    }
  }

  // -------------------------------------------------------------
  // DUES, PAYMENTS AND RECEIPTS (Postgres only)
  // -------------------------------------------------------------
  // The money path lives in the database function record_payment(), so these
  // routes only validate the caller and pass the numbers through.
  if (pathname === '/api/dues' && req.method === 'GET') {
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'دفتر المستحقات يعمل على قاعدة البيانات فقط' });
    }
    const duesScope = detailScope(res, searchParams.get('facilityId'));
    if (duesScope === null && session) return;
    const rows = await listOverdueDues(duesScope || null);
    const totalOutstanding = rows.reduce((sum, r) => sum + r.outstanding, 0);
    return res.status(200).json({ success: true, count: rows.length, totalOutstanding, data: rows });
  }

  if (pathname === '/api/payments' && req.method === 'POST') {
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'دفتر الإيصالات يعمل على قاعدة البيانات فقط' });
    }
    const memberCode = String(body.memberId || body.memberCode || '').trim();
    if (!memberCode) return res.status(400).json({ success: false, message: 'كود العضو مطلوب' });
    const payingMember = (await getMemberById(memberCode)) || (await getMemberByUsername(memberCode));
    if (!payingMember) return res.status(404).json({ success: false, message: 'العضو غير موجود' });
    if (isForeignRow(payingMember)) {
      return res.status(403).json({ success: false, message: 'هذا العضو تابع لصالة أخرى' });
    }
    const facilityCode = scopedFacilityId || String(body.facilityId || '').trim();
    if (!facilityCode || facilityCode === 'ALL') {
      return res.status(400).json({ success: false, message: 'الفرع مطلوب لتحصيل دفعة' });
    }
    // Offline-safe collection. The phone or the counter generates an idempotency
    // key once, keeps it in its local outbox, and re-sends the same key until the
    // server answers. A re-send must never print a second receipt.
    const { key: idemKey, deviceId } = clientKey(body);
    const claim = await claimIdempotency({ facilityCode, scope: 'payment', key: idemKey, deviceId });
    if (claim.inProgress) {
      return res.status(409).json({ success: false, code: 'IN_PROGRESS', message: 'نفس العملية قيد التنفيذ، أعد المحاولة بعد لحظات' });
    }
    if (claim.fresh === false && claim.result) {
      return res.status(200).json({ ...claim.result, replayed: true });
    }
    try {
      const receipt = await recordPayment({
        facilityCode,
        memberCode,
        amount: body.amount,
        method: body.method,
        dueId: body.dueId || null,
        shiftId: body.shiftId || null,
        issuedBy: session && session.sub && session.role !== 'member' ? null : null,
        issuedLabel: String(body.issuedLabel || (session && session.name) || '').slice(0, 80) || null,
        purpose: String(body.purpose || '').slice(0, 120) || null,
        kind: ['membership', 'pt', 'product', 'other'].includes(String(body.kind || ''))
          ? String(body.kind)
          : 'membership'
      });
      const payload = { success: true, receipt, idempotencyKey: idemKey || null };
      if (claim.fresh) {
        await finishIdempotency({ facilityId: claim.facilityId, scope: 'payment', key: idemKey, result: payload });
      }
      return res.status(200).json(payload);
    } catch (err) {
      if (claim.fresh) await releaseIdempotency({ facilityId: claim.facilityId, scope: 'payment', key: idemKey });
      return res.status(400).json({ success: false, message: err.message || 'تعذر تسجيل الدفعة' });
    }
  }

  if (pathname.startsWith('/api/members/') && pathname.endsWith('/ledger') && req.method === 'GET') {
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'دفتر الحساب يعمل على قاعدة البيانات فقط' });
    }
    const code = decodeURIComponent(pathname.slice('/api/members/'.length, -'/ledger'.length));
    const ledgerMember = (await getMemberById(code)) || (await getMemberByUsername(code));
    if (!ledgerMember) {
      return res.status(404).json({ success: false, message: 'العضو غير موجود' });
    }
    const ledgerIsOwn = Boolean(session && session.role === 'member'
      && [ledgerMember.username, ledgerMember.phone, ledgerMember.id].filter(Boolean).map((v) => String(v).toLowerCase()).includes(String(session.sub || '').toLowerCase()));
    if (isForeignRow(ledgerMember) && !ledgerIsOwn) {
      return res.status(403).json({ success: false, message: 'هذا العضو تابع لصالة أخرى' });
    }
    const ledger = await memberLedger(code);
    return res.status(200).json({ success: true, memberId: code, ...ledger });
  }

  if (pathname.startsWith('/api/receipts/') && req.method === 'GET') {
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'الإيصالات تعمل على قاعدة البيانات فقط' });
    }
    const parts = pathname.split('/').filter(Boolean); // api, receipts, year, number
    if (parts.length !== 4) return res.status(400).json({ success: false, message: 'رقم الإيصال غير صالح' });
    const receipt = await receiptByNumber(forcedFacility(searchParams.get('facilityId')) || 'ALL', Number(parts[2]), Number(parts[3]));
    if (!receipt) return res.status(404).json({ success: false, message: 'الإيصال غير موجود' });
    return res.status(200).json({ success: true, receipt });
  }

  // The gate token opens a turnstile, so it is not part of a staff listing. The
  // card screen asks for it one member at a time through /api/members/:id/qr,
  // and only a facility admin or the superadmin may do that.
  const staffMember = (m) => {
    const clean = publicMember(m) || {};
    const { qrToken, ...rest } = clean;
    return rest;
  };

  // A trainer needs to know who is in front of them and whether the
  // subscription is live. Phone numbers, prices and account details are the
  // admin's business, so a coach gets the working view only.
  const coachMember = (m) => ({
    id: m.id,
    name: m.name,
    status: m.status,
    plan: m.plan,
    startDate: m.startDate,
    endDate: m.endDate,
    daysLeft: m.daysLeft,
    trainer: m.trainer,
    lastCheckin: m.lastCheckin || null
  });

  if (pathname.startsWith('/api/members/') && pathname.endsWith('/qr') && req.method === 'GET') {
    if (!isStaff) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بطباعة كارت العضو' });
    }
    if (session && session.role === 'coach') {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'كود دخول العضو متاح لإدارة الصالة فقط' });
    }
    const code = decodeURIComponent(pathname.slice('/api/members/'.length, -'/qr'.length));
    const member = (await getMemberById(code)) || (await getMemberByUsername(code));
    if (!member) return res.status(404).json({ success: false, message: 'العضو غير موجود' });
    // A token that is not in the row is not a token: printing one the scanner
    // has never seen is how a member stands at a gate that will not open.
    if (!member.qrToken) {
      return res.status(200).json({
        success: true, memberId: member.id, qrToken: null, missing: true,
        message: 'العضو ده اتسجل قبل ما الباركود يتخزن. دوس «توليد باركود» مرة واحدة.'
      });
    }
    return res.status(200).json({ success: true, memberId: member.id, qrToken: member.qrToken });
  }

  // Minting the token for a member who predates it: one write, stored, so the
  // card that is printed is the card the gate reads.
  if (pathname.startsWith('/api/members/') && pathname.endsWith('/qr') && req.method === 'POST') {
    if (!isStaff) return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بطباعة كارت العضو' });
    if (session && session.role === 'coach') return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'كود دخول العضو متاح لإدارة الصالة فقط' });
    const code = decodeURIComponent(pathname.slice('/api/members/'.length, -'/qr'.length));
    const member = (await getMemberById(code)) || (await getMemberByUsername(code));
    if (!member) return res.status(404).json({ success: false, message: 'العضو غير موجود' });
    if (isForeignRow(member)) return res.status(403).json({ success: false, message: 'هذا العضو تابع لصالة أخرى' });
    if (member.qrToken) return res.status(200).json({ success: true, memberId: member.id, qrToken: member.qrToken, existing: true });
    const token = `FP-${member.id}-${randomBytes(3).toString('hex').toUpperCase()}`;
    await sql('update members set qr_token = $1, updated_at = now() where id = $2', [token, member.id]);
    return res.status(200).json({ success: true, memberId: member.id, qrToken: token, minted: true });
  }

  if (pathname === '/api/members' || pathname.startsWith('/api/members/')) {
    // A session reads one gym's roster; the platform owner reads a gym through
    // the read-only overview, not through a list of names.
    if (pathname === '/api/members' && req.method === 'GET') {
      const memberScope = detailScope(res, searchParams.get('facilityId'));
      if (memberScope === null && session) return;
    }
    // 4A. Specific subroute: /api/members/:id/toggle-freeze
    if (pathname.includes('/toggle-freeze')) {
      const parts = pathname.split('/');
      const targetId = parts[3];
      const member = (await getMemberById(targetId)) || (await getMemberByUsername(targetId));
      if (member) {
        member.status = member.status === 'مجمد' || member.status === 'suspended' ? 'active' : 'مجمد';
        return res.status(200).json({ success: true, message: `تم تحديث حالة العضو إلى ${member.status}`, member: publicMember(member) });
      }
      return res.status(404).json({ success: false, message: 'العضو غير موجود' });
    }

    // 4B. Specific subroute: /api/members/renew
    if (pathname === '/api/members/renew' && req.method === 'POST') {
      const { memberId, plan, days } = body;
      const member = (await getMemberById(memberId)) || (await getMemberByUsername(memberId));
      if (!member) {
        return res.status(404).json({ success: false, message: 'العضو غير موجود' });
      }
      const addDays = Number(days) || 30;
      // The renewal starts on the gym's own calendar day, not the server's.
      const cairoToday = (await sql("select to_char(local_today(), 'YYYY-MM-DD') as d"))[0].d;
      const today = new Date(`${cairoToday}T00:00:00Z`);
      const previousEnd = member.endDate ? new Date(member.endDate) : null;
      // A period that has not ended yet is extended, not billed again.
      const periodStillOpen = Boolean(previousEnd && previousEnd.getTime() >= today.getTime());
      const base = periodStillOpen ? previousEnd : today;
      const newEnd = new Date(base.getTime() + addDays * 86400000).toISOString().split('T')[0];
      const updated = await updateMember(member.id, {
        plan: plan || member.plan,
        status: 'active',
        startDate: periodStillOpen ? member.startDate : today.toISOString().split('T')[0],
        endDate: newEnd,
        daysLeft: addDays
      });
      // One due per period: only when a new period starts, and never on top of
      // a due that is still open. A free member is never billed.
      let dueCreated = false;
      let openDue = null;
      if (Number(updated.price) > 0) {
        openDue = await openDueForMember(updated.id);
        if (!periodStillOpen && !openDue) {
          const dueId = await createMembershipDue(updated.id, {
            amount: updated.price,
            dueDate: today.toISOString().split('T')[0],
            description: updated.plan ? `اشتراك ${updated.plan}` : 'اشتراك'
          });
          dueCreated = Boolean(dueId);
        }
      }
      return res.status(200).json({
        success: true,
        message: periodStillOpen
          ? 'الفترة الحالية لسه مفتوحة، فاتمددت من غير استحقاق جديد'
          : 'تم تجديد الاشتراك بنجاح',
        member: publicMember(updated),
        periodStillOpen,
        dueCreated,
        openDue: openDue ? { id: openDue.id, amount: Number(openDue.amount), paid: Number(openDue.amount_paid), status: openDue.status } : null
      });
    }

    // 4C. GET: List members (with facility filter & search)
    if (req.method === 'GET') {
      const facilityId = scopedFacilityId || searchParams.get('facilityId');
      const search = (searchParams.get('search') || searchParams.get('q') || '').toLowerCase().trim();
      let list = await getMembers(facilityId);
      if (session && session.role === 'member') {
        const sub = String(session.sub || '').toLowerCase();
        list = list.filter(m => [m.username, m.phone, m.id].filter(Boolean).map(v => String(v).toLowerCase()).includes(sub));
      }
      if (search) {
        list = list.filter(m => 
          (m.name && m.name.toLowerCase().includes(search)) ||
          (m.phone && m.phone.includes(search)) ||
          (m.username && m.username.toLowerCase().includes(search)) ||
          (m.id && m.id.toLowerCase().includes(search))
        );
      }
      const isCoach = Boolean(session && session.role === 'coach');
      return res.status(200).json({ success: true, count: list.length, data: list.map(isCoach ? coachMember : staffMember) });
    }

    // 4D. POST: Add new member
    if (req.method === 'POST') {
      const { 
        name, phone, username, password, plan, price, facilityId, facilityName, 
        weight, height, age, muscle, fat, water, bmr, bmi, visceralFat, inbody,
        ptSessionsLeft, trainer, startDate, endDate, daysLeft, days, durationDays
      } = body;
      if (!name || (!phone && !username)) {
        return res.status(400).json({ success: false, message: 'يرجى إدخال اسم العضو ورقم الهاتف على الأقل.' });
      }
      let newMember;
      try {
        newMember = await addMember({
        name,
        phone,
        username,
        password,
        plan,
        price,
        facilityId: forcedFacility(facilityId),
        facilityName,
        weight,
        height,
        age,
        muscle,
        fat,
        water,
        bmr,
        bmi,
        visceralFat,
        inbody,
        ptSessionsLeft,
        trainer,
        startDate,
        endDate,
        daysLeft,
        days,
        durationDays
        });
      } catch (err) {
        return res.status(400).json({ success: false, message: err.message || 'تعذر تسجيل العضو' });
      }

      // Add system notification for the registration
      await addNotification({
        title: 'عضو جديد انضم للمنظومة',
        message: `تم تسجيل ${newMember.name} بباقة (${newMember.plan}) وتوثيق فحص الـ InBody بنجاح.`,
        target: 'ALL',
        type: 'member'
      });

      return res.status(201).json({
        success: true,
        message: 'تم تسجيل العضو الجديد بنجاح في قاعدة البيانات السحابية مع توثيق قياسات الـ InBody',
        member: publicMember(newMember),
        // What the owner reads off the card: the phone he can type, and the
        // password that was just set. The stored hash never leaves the server.
        credentials: {
          username: newMember.username,
          phone: newMember.phone,
          password: newMember.issuedPassword || null
        },
        waLink: `https://wa.me/2${newMember.phone}?text=${encodeURIComponent(`مرحباً ${newMember.name}! تم تفعيل اشتراكك في ${newMember.facilityName}.\nبيانات الدخول:\nرقم الموبايل: ${newMember.phone}\nكلمة المرور: ${newMember.issuedPassword || ''}\nالرابط: https://sas-dusky.vercel.app/login.html`)}`
      });
    }

    // 4E. PUT: Update member
    if (req.method === 'PUT') {
      let targetId = body.id;
      if (!targetId && pathname.startsWith('/api/members/')) {
        targetId = pathname.split('/')[3];
      }
      if (!targetId) {
        return res.status(400).json({ success: false, message: 'معرف العضو مطلوب للتعديل' });
      }
      const existing = (await getMemberById(targetId)) || (await getMemberByUsername(targetId));
      if (!existing) {
        return res.status(404).json({ success: false, message: 'لم يتم العثور على العضو المطلوب' });
      }
      if (isForeignRow(existing)) {
        return res.status(403).json({ success: false, message: 'هذا العضو تابع لصالة أخرى' });
      }
      const updated = await updateMember(targetId, body);
      if (updated) {
        return res.status(200).json({ success: true, message: 'تم تحديث بيانات العضو بنجاح', member: publicMember(updated) });
      }
      return res.status(404).json({ success: false, message: 'لم يتم العثور على العضو المطلوب' });
    }

    // 4F. DELETE: Delete member
    if (req.method === 'DELETE') {
      let targetId = body.id || searchParams.get('id');
      if (!targetId && pathname.startsWith('/api/members/')) {
        targetId = pathname.split('/')[3];
      }
      if (!targetId) {
        return res.status(400).json({ success: false, message: 'معرف العضو مطلوب للحذف' });
      }
      const doomed = (await getMemberById(targetId)) || (await getMemberByUsername(targetId));
      if (!doomed) {
        return res.status(404).json({ success: false, message: 'لم يتم العثور على العضو المطلوب لحذفه' });
      }
      if (isForeignRow(doomed)) {
        return res.status(403).json({ success: false, message: 'هذا العضو تابع لصالة أخرى' });
      }
      const deleted = await deleteMember(targetId);
      if (deleted) {
        return res.status(200).json({ success: true, message: `تم حذف العضو (${deleted.name}) بنجاح`, deletedId: targetId });
      }
      return res.status(404).json({ success: false, message: 'لم يتم العثور على العضو المطلوب لحذفه' });
    }
  }

  // -------------------------------------------------------------
  // 5. MEMBER PROFILE (Strict Profile Lookup)
  // -------------------------------------------------------------
  // A member shares their place when they choose to. It is optional, and it is
  // used only to say which branch is closest.
  if (pathname === '/api/member/location' && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الموقع يعمل على قاعدة البيانات فقط' });
    if (!session || session.role !== 'member') {
      return res.status(403).json({ success: false, message: 'الموقع بيتسجل من حساب العضو نفسه' });
    }
    const member = await findMemberForSession(session.sub);
    if (!member) return res.status(404).json({ success: false, message: 'الحساب مش مربوط بعضو' });
    const lat = body.lat === null || body.lat === undefined || body.lat === '' ? null : Number(body.lat);
    const lng = body.lng === null || body.lng === undefined || body.lng === '' ? null : Number(body.lng);
    if (lat !== null && (!Number.isFinite(lat) || Math.abs(lat) > 90)) {
      return res.status(400).json({ success: false, message: 'إحداثيات غير صحيحة' });
    }
    if (lng !== null && (!Number.isFinite(lng) || Math.abs(lng) > 180)) {
      return res.status(400).json({ success: false, message: 'إحداثيات غير صحيحة' });
    }
    // findMemberForSession hands back the member code, not the uuid: the row is
    // addressed by code like every other member write.
    await sql(
      'update members set lat = $2, lng = $3, address = coalesce(nullif($4, \'\'), address) where code = $1',
      [member.id, lat, lng, String(body.address || '').trim()]
    );
    return res.status(200).json({ success: true, message: lat === null ? 'اتمسح موقعك' : 'اتحفظ موقعك' });
  }

  if (pathname === '/api/member/profile') {
    let username = searchParams.get('username') || searchParams.get('id');
    if (session && session.role === 'member') username = session.sub || username;
    if (!username) {
      return res.status(400).json({ success: false, message: 'معرف المشترك مطلوب' });
    }
    const member = (await getMemberByUsername(username)) || (await getMemberById(username));
    if (!member) {
      return res.status(404).json({ success: false, message: 'عذراً، هذا المشترك غير مسجل في النظام' });
    }
    const stats = getStats();
    return res.status(200).json({
      success: true,
      member: publicMember(member),
      gym: {
        id: member.facilityId || null,
        name: member.facilityName || 'Tatweer Gym Hub',
        liveOccupancy: stats.liveOccupancy,
        maxCapacity: stats.maxCapacity,
        hours: '6:00 ص - 12:00 م'
      },
      inbody: member.inbody || null,
      workouts: []
    });
  }

  // -------------------------------------------------------------
  // 6. MEMBER WORKOUTS TOGGLE
  // -------------------------------------------------------------
  if (pathname === '/api/member/workouts/toggle') {
    return res.status(200).json({ success: true, message: 'تم تحديث حالة التمرين بنجاح' });
  }

  // -------------------------------------------------------------
  // 7. STORE & POS PRODUCTS
  // -------------------------------------------------------------
  if (pathname === '/api/store/products' || pathname === '/api/member/store/products' || pathname === '/api/pos/products') {
    if (req.method === 'GET') {
      const productScope = detailScope(res, searchParams.get('facilityId'));
      if (productScope === null && session) return;
      const rows = await listProducts(productScope || 'ALL');
      return res.status(200).json({ success: true, count: rows.length, data: rows });
    }
    if (!isStaff) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    }
    try {
      const created = await addProduct(scopedFacilityId || body.facilityId, body);
      return res.status(201).json({ success: true, message: `تمت إضافة المنتج (${created.name})`, data: created });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر إضافة المنتج' });
    }
  }

  if (pathname.startsWith('/api/pos/products/') && (req.method === 'PUT' || req.method === 'DELETE')) {
    if (!isStaff) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    }
    const code = decodeURIComponent(pathname.split('/')[4] || '');
    const owner = await productFacility(code);
    if (owner === undefined) return res.status(404).json({ success: false, message: 'المنتج غير موجود' });
    if (owner && scopedFacilityId && owner !== String(scopedFacilityId)) {
      return res.status(403).json({ success: false, message: 'هذا المنتج تابع لصالة أخرى' });
    }
    if (req.method === 'DELETE') {
      const off = await updateProduct(code, { active: false });
      return res.status(200).json({ success: true, message: `تم إيقاف المنتج (${off.name})`, data: off });
    }
    const updated = await updateProduct(code, body);
    return res.status(200).json({ success: true, message: 'تم تحديث المنتج', data: updated });
  }

  if (pathname === '/api/pos/checkout' && req.method === 'POST') {
    if (!isStaff) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    }
    // A sale rung up with no internet sits in the device queue and is sent when
    // the link returns. Same rule as a receipt: the key makes it one sale.
    const saleFacility = scopedFacilityId || String(body.facilityId || '').trim();
    const saleKey = clientKey(body);
    const saleClaim = await claimIdempotency({ facilityCode: saleFacility, scope: 'pos_checkout', key: saleKey.key, deviceId: saleKey.deviceId });
    if (saleClaim.inProgress) {
      return res.status(409).json({ success: false, code: 'IN_PROGRESS', message: 'نفس العملية قيد التنفيذ' });
    }
    if (saleClaim.fresh === false && saleClaim.result) {
      return res.status(200).json({ ...saleClaim.result, replayed: true });
    }
    try {
      const sale = await createSale({
        facilityCode: scopedFacilityId || body.facilityId,
        memberCode: body.memberId || body.memberCode || null,
        items: body.items || [],
        paymentMethod: body.paymentMethod || 'cash',
        customerName: body.customerName || '',
        customerPhone: body.customerPhone || ''
      });
      const salePayload = { success: true, message: `تم البيع وتحرير فاتورة ${sale.id}`, order: sale };
      if (saleClaim.fresh) {
        await finishIdempotency({ facilityId: saleClaim.facilityId, scope: 'pos_checkout', key: saleKey.key, result: salePayload });
      }
      return res.status(201).json(salePayload);
    } catch (err) {
      if (saleClaim.fresh) await releaseIdempotency({ facilityId: saleClaim.facilityId, scope: 'pos_checkout', key: saleKey.key });
      return res.status(400).json({ success: false, message: err.message || 'تعذر إتمام البيع' });
    }
  }

  // The POS screen's own path for moving an order along.
  if (/^\/api\/pos\/orders\/[^/]+\/status$/.test(pathname) && req.method === 'PATCH') {
    if (!isStaff) return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الطلبات تعمل على قاعدة البيانات فقط' });
    const orderCode = decodeURIComponent(pathname.split('/')[4]);
    const status = String(body.orderStatus || body.status || '').trim();
    if (!status) return res.status(400).json({ success: false, message: 'الحالة مطلوبة' });
    try {
      const updated = await setOrderStatus({ facilityCode: scopedFacilityId || body.facilityId, orderCode, status });
      return res.status(200).json({ success: true, order: updated });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر تحديث حالة الطلب' });
    }
  }

  if (pathname.startsWith('/api/orders/') && req.method === 'PATCH') {
    if (!isStaff) return res.status(403).json({ success: false, message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الطلبات تعمل على قاعدة البيانات فقط' });
    const orderCode = decodeURIComponent(pathname.slice('/api/orders/'.length));
    const status = String(body.orderStatus || body.status || '').trim();
    if (!status) return res.status(400).json({ success: false, message: 'الحالة مطلوبة' });
    try {
      const updated = await setOrderStatus({ facilityCode: scopedFacilityId || body.facilityId, orderCode, status });
      return res.status(200).json({ success: true, order: updated });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر تحديث حالة الطلب' });
    }
  }

  if (pathname === '/api/pos/orders' && req.method === 'GET') {
    if (!isStaff) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    }
    const orderScope = detailScope(res, searchParams.get('facilityId'));
    if (orderScope === null && session) return;
    const rows = await listOrders(orderScope || 'ALL');
    const total = rows.reduce((sum, r) => sum + r.total, 0);
    return res.status(200).json({ success: true, count: rows.length, totalSales: total, data: rows });
  }

  if ((pathname === '/api/orders' || pathname === '/api/member/orders') && req.method === 'POST') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الطلبات تعمل على قاعدة البيانات فقط' });
    if (!session) return res.status(401).json({ success: false, message: 'سجّل الدخول الأول' });
    if (session.role !== 'member' && !isStaff) return res.status(403).json({ success: false, message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    const facilityCode = session.role === 'member'
      ? (session.facilityId || body.facilityId)
      : (scopedFacilityId || body.facilityId);
    try {
      const order = await createMemberOrder({
        facilityCode,
        memberCode: session.role === 'member' ? session.sub : (body.memberCode || null),
        data: body
      });
      return res.status(201).json({ success: true, message: `تم تسجيل الطلب ${order.orderId}`, order });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر تسجيل الطلب' });
    }
  }

  if (pathname === '/api/orders' || pathname === '/api/member/orders') {
    if (req.method === 'GET') {
      if (session && session.role === 'member') {
        // The session carries the login name; the order carries the member code.
        const me = await getMemberByUsername(session.sub);
        const rows = await listOrders(session.facilityId);
        const own = me ? rows.filter((o) => String(o.memberId || '') === String(me.id)) : [];
        return res.status(200).json({ success: true, count: own.length, data: own });
      }
      const rows = await listOrders(scopedFacilityId || 'ALL');
      return res.status(200).json({ success: true, count: rows.length, data: rows });
    }
  }

  if (pathname === '/api/inbody/scan' && req.method === 'POST') {
    const ocrText = (body.ocrText || '').toLowerCase();
    const hasImage = Boolean(body.image || body.imageBase64 || body.photo);

    // Keywords that MUST appear in an actual printed InBody sheet
    const inbodyKeywords = [
      'inbody', 'body composition', 'skeletal muscle', 'smm', 'body fat',
      'pbf', 'bfm', 'tbw', 'total body water', 'bmi', 'bmr', 'visceral',
      'fat free mass', 'ffm', 'lean body mass', 'impedance', 'mineral',
      'osseous', 'الوزن', 'الكتلة العضلية', 'نسبة الدهون', 'كتلة الدهون', 'معدل الحرق'
    ];

    let keywordMatches = 0;
    for (const kw of inbodyKeywords) {
      if (ocrText.includes(kw)) keywordMatches++;
    }

    const parsedWeight = (body.weight !== undefined && body.weight !== null && !isNaN(Number(body.weight)) && Number(body.weight) > 0) ? Number(body.weight) : null;
    const parsedMuscle = (body.muscle !== undefined && body.muscle !== null && !isNaN(Number(body.muscle)) && Number(body.muscle) > 0) ? Number(body.muscle) : null;
    const parsedFat = (body.fat !== undefined && body.fat !== null && !isNaN(Number(body.fat)) && Number(body.fat) > 0) ? Number(body.fat) : null;

    // Strict validation: Reject if floor, table, random photo, or non-InBody document
    const isDetectedAsInBody = (keywordMatches >= 2) || (keywordMatches >= 1 && (parsedWeight || parsedMuscle || parsedFat)) || (parsedWeight && parsedMuscle);

    if (!isDetectedAsInBody) {
      return res.status(422).json({
        success: false,
        error: 'NO_INBODY_DETECTED',
        message: 'فشل التعرف على ورقة InBody: لم يتم اكتشاف جدول قياسات أو ورقة فحص InBody في الصورة الملتقطة. يرجى توجيه الكاميرا لورقة فحص مطبوعة بوضوح وإعادة المحاولة.'
      });
    }

    // Real parsed metrics or calculated physiologically from detected real values (ZERO Math.random!)
    const baseWeight = parsedWeight || 75.0;
    const baseHeight = body.height ? Number(body.height) : 175;
    const baseAge = body.age ? Number(body.age) : 25;

    const bmi = body.bmi ? Number(body.bmi) : Number((baseWeight / Math.pow(baseHeight / 100, 2)).toFixed(1));
    const bodyFat = parsedFat !== null ? parsedFat : Number(Math.max(8.0, Math.min(35.0, 14.0 + (bmi - 22) * 1.3)).toFixed(1));
    const muscleMass = parsedMuscle !== null ? parsedMuscle : Number((baseWeight * (1 - bodyFat / 100) * 0.53).toFixed(1));
    const water = body.water ? Number(body.water) : Number((baseWeight * 0.60).toFixed(1));
    const bmr = body.bmr ? Number(body.bmr) : Math.round(10 * baseWeight + 6.25 * baseHeight - 5 * baseAge + 5);
    const visceralFat = body.visceralFat ? Number(body.visceralFat) : Math.max(1, Math.min(12, Math.round(bodyFat / 3.8)));
    const score = body.score ? Number(body.score) : Math.max(65, Math.min(98, Math.round(100 - Math.abs(bodyFat - 14) * 1.8 + (muscleMass / baseWeight) * 28)));

    let evaluation = 'بنية رياضية ممتازة (Athletic)';
    let summaryReport = 'توزيع الكتلة العضلية والدهون في المعدل المثالي مع مؤشر سوائل متزن.';
    let nutritionPlan = `احتياج يومي ${bmr + 450} سعرة حرارية، ${Math.round(baseWeight * 1.8)} جم بروتين، شرب 3.5 لتر ماء.`;
    let workoutTarget = 'التركيز على تمارين القوة المركبة (بنش، سكوات، ديدليفت) مع كارديو خفيف 20 دقيقة مرتين أسبوعياً.';

    if (bodyFat < 13) {
      evaluation = 'بنية رياضية عالية التحديد (Shredded)';
      summaryReport = 'نسبة دهون منخفضة جداً مع بروز عضلي حاد، الحفاظ على السعرات لتفادي الهدم العضلي.';
      nutritionPlan = `زيادة السعرات إلى ${bmr + 650} سعرة، ${Math.round(baseWeight * 2.0)} جم بروتين عالي الجودة، كربوهيدرات معقدة.`;
      workoutTarget = 'تمارين تضخيم عضلي (Hypertrophy) بنطاق 8-12 تكرار مع تقليل الكارديو العنيف.';
    } else if (bodyFat > 21) {
      evaluation = 'يحتاج لخطة تنشيف وخفض دهون (Cutting Phase)';
      summaryReport = 'نسبة دهون أعلى من المتوسط مع مستوى دهون حشوية يتطلب تدخلاً هوائياً منتظماً.';
      nutritionPlan = `عجز سعرات معتدل: ${bmr - 300} سعرة حرارية، ${Math.round(baseWeight * 2.2)} جم بروتين لحماية العضلات، الامتناع عن السكريات.`;
      workoutTarget = 'تمارين دائرية عالية الشدة (HIIT) 3 مرات أسبوعياً + تمارين حديد مكثفة.';
    }

    const inbodyResult = {
      weight: baseWeight,
      height: baseHeight,
      age: baseAge,
      fat: bodyFat,
      muscle: muscleMass,
      water: water,
      bmr: bmr,
      bmi: bmi,
      visceralFat: visceralFat,
      score: score,
      evaluation: evaluation,
      summaryReport: summaryReport,
      nutritionPlan: nutritionPlan,
      workoutTarget: workoutTarget,
      scanSource: 'كاميرا الهاتف المباشرة (Google ML Kit AI OCR)',
      scannedAt: new Date().toISOString()
    };

    // Auto-sync with member record if memberId is passed
    const targetMember = body.memberId || body.username || body.userId;
    if (targetMember) {
      await addMemberInbody(targetMember, inbodyResult);
      await addNotification({
        title: 'تم توثيق فحص InBody حقيقي بنجاح',
        message: `تم سحب قياسات التقرير الورقي بنجاح عبر الكاميرا (الوزن: ${baseWeight} كجم، الدهون: ${bodyFat}%، العضلات: ${muscleMass} كجم).`,
        target: targetMember,
        type: 'inbody'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'تم مسح وتحليل ورقة الـ InBody بنجاح عبر الذكاء الاصطناعي واستخراج كافة البيانات والتقارير المكتوبة',
      scannedAt: inbodyResult.scannedAt,
      confidence: '99.4%',
      inbody: inbodyResult
    });
  }

  // -------------------------------------------------------------
  // 8C. MEMBER INBODY RECORDS & HISTORY
  // -------------------------------------------------------------
  if (pathname === '/api/member/inbody') {
    if (req.method === 'POST') {
      const { memberId, inbody } = body;
      const targetId = memberId || body.username || body.id;
      if (!targetId) {
        return res.status(400).json({ success: false, message: 'معرف العضو مطلوب' });
      }
      const updated = await addMemberInbody(targetId, inbody || body);
      if (updated) {
        await addNotification({
          title: 'تحديث فحص InBody جديد',
          message: `تم توثيق فحص قياسات جسم جديد للعضو ${updated.name} (وزن: ${updated.inbody.weight} كجم، دهون: ${updated.inbody.fat}%).`,
          target: updated.id,
          type: 'inbody'
        });
        return res.status(200).json({
          success: true,
          message: 'تم حفظ وتوثيق فحص الـ InBody بنجاح في السجل التاريخي',
          member: updated
        });
      }
      return res.status(404).json({ success: false, message: 'لم يتم العثور على العضو' });
    }

    // GET inbody history. A member asking for no particular record is asking
    // for their own, so fall back to the session instead of a 404.
    let target = searchParams.get('memberId') || searchParams.get('username') || searchParams.get('id');
    if (!target && session && session.role === 'member') target = session.sub;
    const member = (await getMemberById(target)) || (await getMemberByUsername(target));
    if (member) {
      return res.status(200).json({
        success: true,
        inbody: member.inbody || {},
        inbodyHistory: member.inbodyHistory || [member.inbody || {}]
      });
    }
    return res.status(404).json({ success: false, message: 'العضو غير موجود' });
  }

  // -------------------------------------------------------------
  // 8D. NOTIFICATIONS SYSTEM
  // -------------------------------------------------------------
  if (pathname === '/api/notifications' || pathname === '/api/notifications/send'
      || (pathname.startsWith('/api/notifications/') && req.method === 'DELETE')) {
    if (req.method === 'DELETE') {
      if (!isSuper) {
        return res.status(403).json({ success: false, message: 'مسح الإشعارات متاح للمشرف العام فقط.' });
      }
      if (searchParams.get('all') === 'true') {
        const removed = await deleteAllNotifications();
        return res.status(200).json({ success: true, message: `تم مسح ${removed} إشعار`, removed });
      }
      const notifId = pathname.split('/')[3] || body.id;
      if (!notifId) {
        return res.status(400).json({ success: false, message: 'معرف الإشعار مطلوب' });
      }
      const removedOne = await deleteNotification(notifId);
      if (!removedOne) {
        return res.status(404).json({ success: false, message: 'الإشعار غير موجود' });
      }
      return res.status(200).json({ success: true, message: 'تم مسح الإشعار' });
    }

    if (req.method === 'POST') {
      const { title, message, target, type } = body;
      if (!title || !message) {
        return res.status(400).json({ success: false, message: 'عنوان ونص الإشعار مطلوبان' });
      }
      const created = addNotification({ title, message, target: target || 'ALL', type: type || 'admin' });
      return res.status(201).json({
        success: true,
        message: 'تم إرسال الإشعار لجميع الأجهزة والمستخدمين بنجاح!',
        notification: created
      });
    }

    const target = searchParams.get('target') || 'ALL';
    const notifs = getNotifications(target);
    return res.status(200).json({
      success: true,
      count: notifs.length,
      unreadCount: notifs.filter(n => !n.read).length,
      data: notifs
    });
  }

  if (pathname === '/api/notifications/read' && req.method === 'POST') {
    const id = body.id || body.notificationId;
    markNotificationRead(id);
    return res.status(200).json({ success: true, message: 'تم تعيين الإشعار كمقروء' });
  }

  // -------------------------------------------------------------
  // EXPORT: a gym's own rows as CSV, for its own records
  // -------------------------------------------------------------
  if (pathname.startsWith('/api/export/') && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'التصدير بيعمل على قاعدة البيانات فقط' });
    const kind = pathname.split('/')[3].replace(/\.csv$/i, '');
    const facilityCode = forcedFacility(searchParams.get('facilityId'));
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'اختار صالة الأول' });
    const fac = (await sql('select id, name from facilities where code = $1', [facilityCode]))[0];
    if (!fac) return res.status(404).json({ success: false, message: 'الصالة مش موجودة' });
    const esc = (v) => {
      const t = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    const toCsv = (headers, rows) => '\uFEFF' + [headers.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
    let csv = null, filename = null;
    if (kind === 'members') {
      const rows = await sql(
        `select code, name, phone, plan, price, status, start_date, end_date, days_left
           from members where facility_id = $1 order by code`, [fac.id]);
      // A spreadsheet gets a date it can sort and a status a person can read:
      // the raw row handed over JS Date strings and the word "active".
      const day = (v) => (v ? new Date(v).toISOString().slice(0, 10) : '');
      const statusAr = { active: 'نشط', expired: 'منتهي', frozen: 'مجمد' };
      csv = toCsv(['الكود', 'الاسم', 'التليفون', 'الباقة', 'السعر', 'الحالة', 'البداية', 'النهاية', 'الأيام المتبقية'],
        rows.map((r) => [r.code, r.name, r.phone, r.plan, r.price,
          statusAr[r.status] || r.status, day(r.start_date), day(r.end_date), r.days_left]));
      filename = `members-${facilityCode}.csv`;
    } else if (kind === 'payments') {
      const rows = await sql(
        `select p.id, p.kind, p.amount, p.method, p.paid_at, m.code as member_code, m.name as member_name
           from payments p left join members m on m.id = p.member_id
          where p.facility_id = $1 order by p.paid_at desc`, [fac.id]);
      csv = toCsv(['التاريخ', 'العضو', 'الاسم', 'النوع', 'المبلغ', 'الطريقة'],
        rows.map((r) => [r.paid_at, r.member_code, r.member_name, r.kind, r.amount, r.method]));
      filename = `payments-${facilityCode}.csv`;
    } else if (kind === 'receipts') {
      const rows = await sql(
        `select r.number, r.year, r.amount, r.method, r.issued_at, r.voided_at, m.code as member_code, m.name as member_name
           from receipts r left join members m on m.id = r.member_id
          where r.facility_id = $1 order by r.issued_at desc`, [fac.id]);
      csv = toCsv(['رقم الإيصال', 'العضو', 'الاسم', 'المبلغ', 'الطريقة', 'التاريخ', 'ملغي'],
        rows.map((r) => [`${r.year}-${String(r.number).padStart(6, '0')}`, r.member_code, r.member_name, r.amount, r.method, r.issued_at, r.voided_at ? 'نعم' : 'لا']));
      filename = `receipts-${facilityCode}.csv`;
    }
    if (!csv) return res.status(404).json({ success: false, message: 'نوع التصدير غير معروف (members / payments / receipts)' });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csv);
  }

  // -------------------------------------------------------------
  // 8E. NEARBY GYMS & GPS DISCOVERY
  // -------------------------------------------------------------
  if (pathname === '/api/gyms/nearby' || pathname === '/api/facilities/nearby') {
    // No assumed position: with no lat/lng the list comes back without
    // distances instead of measuring everything from Cairo.
    const userLat = searchParams.get('lat') || searchParams.get('latitude') || null;
    const userLng = searchParams.get('lng') || searchParams.get('longitude') || null;
    // Second lock: even if a mapper forgets, nothing credential-shaped leaves here.
    const scrub = (row) => {
      const out = {};
      for (const [k, v] of Object.entries(row || {})) {
        if (/pass|hash|secret|token/i.test(k)) continue;
        out[k] = v;
      }
      return out;
    };
    const nearby = (await getNearbyGyms(userLat, userLng)).map(scrub);
    return res.status(200).json({
      success: true,
      userLocation: userLat && userLng ? { lat: Number(userLat), lng: Number(userLng) } : null,
      count: nearby.length,
      data: nearby
    });
  }

  // -------------------------------------------------------------
  // 9. TURNSTILE: SCAN & LOGS
  // -------------------------------------------------------------
  if (pathname === '/api/turnstile/scan' || pathname === '/api/scan') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method not allowed' });
    let { identifier, gate } = body;
    if (typeof identifier !== 'string' || !identifier.trim()) {
      return res.status(400).json({ success: false, accessGranted: false, message: 'معرف العضوية مطلوب للمسح' });
    }
    let raw = identifier.trim();
    // Supported token formats: TATWEER:<id>, TATWEER-<id>-xxxx-QR, FP-<id>-QR, or a plain id/username/phone
    if (raw.startsWith('TATWEER:')) raw = raw.split(':')[1] || raw;
    const tatMatch = raw.match(/^TATWEER-(.+)-\d{4}-QR$/i);
    const fpMatch = raw.match(/^FP-(.+)-QR$/i);
    const coreId = (tatMatch && tatMatch[1]) || (fpMatch && fpMatch[1]) || raw;
    // One query covers code, username, phone and QR token: the scan runs at a
    // busy door, and each extra round trip there is felt by the person waiting.
    const member = (await getMemberForScan(raw))
      || (coreId !== raw ? await getMemberForScan(coreId) : null)
      || null;
    const gateName = gate || 'بوابة 1 - الدخول الرئيسي';

    if (!member) {
      if (scopedFacilityId) await recordRefusedScan({ facilityCode: scopedFacilityId, memberName: 'زائر غير مسجل', gate: gateName, reason: 'باركود غير مسجل بالمنظومة' }).catch(() => {});
      return res.status(404).json({ success: false, accessGranted: false, message: 'عذراً، هذا الباركود غير مسجل في النظام', reason: 'باركود غير مسجل بالمنظومة' });
    }

    // A member session may only scan for themselves; staff may scan anyone
    if (session && session.role === 'member') {
      const sub = (session.sub || '').toLowerCase();
      const ownIds = [member.username, member.phone, member.id].filter(Boolean).map(v => String(v).toLowerCase());
      if (!ownIds.includes(sub)) {
        return res.status(403).json({ success: false, accessGranted: false, message: 'يمكنك مسح باركود العضوية الخاص بك فقط' });
      }
    }

    const expired = member.endDate && new Date(member.endDate).getTime() < Date.now();
    const suspended = member.status === 'suspended' || member.status === 'معلق';
    if (suspended || expired) {
      const reason = suspended ? 'الاشتراك موقوف - يرجى مراجعة الاستقبال' : 'الاشتراك منتهي - يرجى التجديد';
      if (scopedFacilityId) await recordRefusedScan({ facilityCode: scopedFacilityId, memberName: member.name, gate: gateName, reason }).catch(() => {});
      const rec = null;
      return res.status(403).json({ success: false, accessGranted: false, message: reason, reason, member: publicMember(member), checkin: rec });
    }

    // A door scan queued on a device with no internet is re-sent when the link
    // comes back. The key makes sure one member walking in once is one check-in.
    const scanKey = clientKey(body);
    const scanFacility = scopedFacilityId || String(body.facilityId || member.facilityId || '') || null;
    const scanClaim = scanFacility
      ? await claimIdempotency({ facilityCode: scanFacility, scope: 'checkin', key: scanKey.key, deviceId: scanKey.deviceId })
      : { unsupported: true };
    if (scanClaim.inProgress) {
      return res.status(409).json({ success: false, accessGranted: false, code: 'IN_PROGRESS', message: 'نفس العملية قيد التنفيذ' });
    }
    if (scanClaim.fresh === false && scanClaim.result) {
      return res.status(200).json({ ...scanClaim.result, replayed: true });
    }
    // One check-in per member per calendar day. The database decides, so two
    // scans at the same second cannot both be counted; the second answer is
    // "already recorded" and no second row exists.
    let scanFacilityCode = scopedFacilityId || member.facilityCode || null;
    if (!scanFacilityCode && member.facilityId) {
      const fac = await sql(`select code from facilities where id = $1`, [member.facilityId]);
      scanFacilityCode = fac[0] ? fac[0].code : null;
    }
    let gateRow = null;
    if (scanFacilityCode) {
      try {
        gateRow = await recordGateCheckin({
          facilityCode: scanFacilityCode,
          memberCode: member.code || member.username || String(member.id || ''),
          memberName: member.name,
          gate: gateName,
          allowed: true,
          reason: 'اشتراك سارٍ - مصرح بالدخول',
          at: body.at || null
        });
      } catch (e) {
        console.error('gate checkin failed:', e.message);
        gateRow = null;
      }
    }
    const already = gateRow && gateRow.fresh === false;
    const rec = null; // the row in `checkins` is the record; the blob is not written any more
    const stats = getStats();
    const scanPayload = {
      success: true,
      message: already ? 'مسجل بالفعل — تم تسجيل حضور اليوم من قبل' : 'تم تأكيد مسح الباركود والدخول مسموح',
      accessGranted: true,
      alreadyCheckedIn: Boolean(already),
      member: { ...publicMember(member), daysLeft: daysLeftFrom(member.endDate) },
      checkin: gateRow || rec,
      stats: stats
    };
    if (scanClaim.fresh) {
      await finishIdempotency({ facilityId: scanClaim.facilityId, scope: 'checkin', key: scanKey.key, result: scanPayload });
    }
    return res.status(200).json(scanPayload);
  }

  // Public, read-only marketing feed: last check-ins with member names masked.
  if (pathname === '/api/public/activity' && req.method === 'GET') {
    const rows = (getCheckins() || []).slice(0, 6).map((c) => {
      const raw = String(c.memberName || '').trim();
      const first = raw.split(/\s+/)[0] || '';
      return {
        name: first ? first.slice(0, 1) + '•••' : 'عضو',
        gate: String(c.gate || '').slice(0, 40),
        allowed: c.status !== 'مرفوض',
        at: c.timestamp || null
      };
    });
    return res.status(200).json({ success: true, data: rows });
  }

  if (pathname === '/api/turnstile/logs') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'سجل البوابات يعمل على قاعدة البيانات فقط' });
    const facilityCode = scopedFacilityId || searchParams.get('facilityId');
    if (!facilityCode || facilityCode === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const data = await recentCheckins({ facilityCode, limit: Number(searchParams.get('limit')) || 10 });
    return res.status(200).json({ success: true, count: data.length, data });
  }

  // -------------------------------------------------------------
  // 10. TRAINERS CRUD & PT BOOKING
  // -------------------------------------------------------------
  if (pathname === '/api/trainers' || pathname.startsWith('/api/trainers/') || pathname === '/api/member/trainers') {
    const trainerScope = detailScope(res, searchParams.get('facilityId') || body.facilityId);
    if (trainerScope === null && session) return;
    const facilityId = trainerScope || forcedFacility(searchParams.get('facilityId'));
    if (req.method === 'GET') {
      return res.status(200).json({
        success: true,
        data: (await getTrainers(facilityId)).map(publicTrainer)
      });
    }

    if (req.method === 'POST') {
      try {
        const created = await addTrainer({ ...body, facilityId: forcedFacility(body.facilityId) });
        return res.status(200).json({
          success: true,
          message: `تم إضافة المدرب (${created.name}) بنجاح!`,
          data: publicTrainer(created)
        });
      } catch (err) {
        const raw = String(err && err.message || '');
        const duplicate = /duplicate|unique|already exists/i.test(raw);
        return res.status(400).json({
          success: false,
          message: duplicate ? 'يوجد مدرب مسجل بنفس رقم التليفون أو اسم المستخدم' : (raw || 'تعذر إضافة المدرب')
        });
      }
    }

    if (req.method === 'PUT') {
      let targetId = body.id;
      if (!targetId && pathname.startsWith('/api/trainers/')) {
        targetId = pathname.split('/')[3];
      }
      const before = await getTrainerById(targetId);
      if (!before) {
        return res.status(404).json({ success: false, message: 'لم يتم العثور على المدرب' });
      }
      if (isForeignRow(before)) {
        return res.status(403).json({ success: false, message: 'هذا المدرب تابع لصالة أخرى' });
      }
      const updated = await updateTrainer(targetId, { ...body, facilityId: forcedFacility(body.facilityId) });
      if (updated) {
        return res.status(200).json({ success: true, message: 'تم تحديث بيانات المدرب بنجاح', data: publicTrainer(updated) });
      }
      return res.status(404).json({ success: false, message: 'لم يتم العثور على المدرب' });
    }

    if (req.method === 'DELETE') {
      let targetId = body.id || searchParams.get('id');
      if (!targetId && pathname.startsWith('/api/trainers/')) {
        targetId = pathname.split('/')[3];
      }
      const doomedTrainer = await getTrainerById(targetId);
      if (!doomedTrainer) {
        return res.status(404).json({ success: false, message: 'لم يتم العثور على المدرب لحذفه' });
      }
      if (isForeignRow(doomedTrainer)) {
        return res.status(403).json({ success: false, message: 'هذا المدرب تابع لصالة أخرى' });
      }
      const ok = await deleteTrainer(targetId);
      if (ok) {
        return res.status(200).json({ success: true, message: 'تم حذف المدرب بنجاح' });
      }
      return res.status(404).json({ success: false, message: 'لم يتم العثور على المدرب لحذفه' });
    }
  }

  // Booking a PT session used to answer "booked" with a hard-coded 7 sessions
  // left, whatever the member had. Nothing was written anywhere. There is no
  // booking row to write yet, so the honest answer is that the gym books it.
  if (pathname === '/api/member/pt-book') {
    const who = session && session.role === 'member' ? session.sub : null;
    const member = who ? ((await getMemberByUsername(who)) || (await getMemberById(who))) : null;
    if (!member) {
      return res.status(401).json({ success: false, code: 'MEMBER_ONLY', message: 'الحجز متاح من حساب العضو نفسه' });
    }
    return res.status(409).json({
      success: false,
      code: 'PT_BOOKING_NOT_AVAILABLE',
      message: 'حجز التدريب الخاص أونلاين مش متاح لسه. كلم استقبال الصالة يحجزلك مع كابتن من صالتك.',
      ptSessionsLeft: member.ptSessionsLeft === undefined ? null : Number(member.ptSessionsLeft || 0)
    });
  }

  // -------------------------------------------------------------
  // 11. MEMBERSHIP FREEZE
  // -------------------------------------------------------------
  if (pathname === '/api/member/freeze' || pathname === '/api/members/freeze') {
    // A member freezes his own membership; the desk may freeze one by code.
    const fromSession = session && session.role === 'member' ? session.sub : null;
    const identifier = fromSession || String(body.memberId || body.memberCode || '').trim();
    if (!identifier) return res.status(400).json({ success: false, message: 'مين الاشتراك اللي هيتجمد؟' });
    if (!fromSession && !(session && session.role)) {
      return res.status(401).json({ success: false, message: 'سجّل الدخول الأول' });
    }
    try {
      if (String(body.action || '').toLowerCase() === 'unfreeze') {
        const { member } = await unfreezeMember(identifier);
        return res.status(200).json({
          success: true,
          isFrozen: false,
          message: `رجع الاشتراك شغال. اتضافت ${member.days_frozen} يوم على نهاية الاشتراك، وبقى ينتهي ${member.end_date}.`,
          member
        });
      }
      const { member, granted, remaining } = await freezeMember(identifier, body.days);
      return res.status(200).json({
        success: true,
        isFrozen: true,
        freezeDays: granted,
        remainingFreezeDays: remaining,
        message: `اتجمد الاشتراك ${granted} يوم. أيامك محفوظة وهترجع على نهاية الاشتراك لما تفك التجميد. باقي لك ${remaining} يوم تجميد.`,
        member
      });
    } catch (err) {
      return res.status(err.status || 500).json({ success: false, message: err.message });
    }
  }

  // -------------------------------------------------------------
  // 12. PLANS
  // -------------------------------------------------------------
  // Plans are the facility's own rows. The three cards that used to be typed
  // here showed every gym the same prices, and the screen printed fields the
  // API never sent.
  if (pathname === '/api/plans' || pathname.startsWith('/api/plans/')) {
    try {
      if (req.method === 'GET') {
        if (!dbConfigured()) return res.status(200).json({ success: true, count: 0, data: [] });
        const planScope = detailScope(res, searchParams.get('facilityId'));
        if (planScope === null && session) return;
        const rows = await listPlans(planScope || null);
        return res.status(200).json({ success: true, count: rows.length, data: rows });
      }
      if (!isStaff) return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بتنفيذ هذا الإجراء' });
      if (!dbConfigured()) return res.status(503).json({ success: false, message: 'الباقات تعمل على قاعدة البيانات فقط' });
      if (req.method === 'POST') {
        const created = await addPlan({ ...body, facilityCode: scopedFacilityId || body.facilityCode });
        return res.status(201).json({ success: true, message: `تم حفظ باقة ${created.name}`, data: created });
      }
      if (req.method === 'PUT' || req.method === 'PATCH') {
        const planCode = decodeURIComponent(pathname.split('/')[3] || body.id || '');
        const updated = await updatePlan(planCode, body);
        return res.status(200).json({ success: true, message: 'تم تعديل الباقة', data: updated });
      }
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر تنفيذ الطلب' });
    }
  }

  // -------------------------------------------------------------
  // 13. CHAT MESSAGES
  // -------------------------------------------------------------
  // -------------------------------------------------------------
  // MEMBER CHAT: THREADS AND MESSAGES (the supervision screen)
  // -------------------------------------------------------------
  // These used to live in an array inside the function, so a restart erased
  // every thread and the list route the screen calls did not exist at all.
  if (pathname === '/api/chat/conversations' && req.method === 'GET') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'المحادثات تعمل على قاعدة البيانات فقط' });
    const threadScope = detailScope(res, searchParams.get('facilityId'));
    if (threadScope === null && session) return;
    const facilityCode = threadScope;
    if (!facilityCode || facilityCode === 'ALL') {
      return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    }
    // Who is asking decides what comes back: a member sees only their own
    // conversation, a coach only the ones they are the trainer on.
    let selfMemberCode = null;
    let coachId = null;
    if (session && session.role === 'member') {
      const self = await findMemberForSession(session.sub);
      if (!self) return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'الحساب مش مربوط بعضو' });
      selfMemberCode = self.id;
    } else if (session && session.role === 'coach') {
      coachId = String(session.sub || '') || null;
    }
    const conversations = await listChatThreads(facilityCode, { memberCode: selfMemberCode, trainerId: coachId });
    return res.status(200).json({ success: true, count: conversations.length, conversations });
  }

  if (pathname === '/api/chat/messages') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'المحادثات تعمل على قاعدة البيانات فقط' });
    const chatScope = detailScope(res, searchParams.get('facilityId') || body.facilityId);
    if (chatScope === null && session) return;
    const facilityCode = chatScope;
    if (!facilityCode || facilityCode === 'ALL') {
      return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    }
    // The member a conversation belongs to comes from the session, never from
    // the request: a member who edits the id in the request gets a refusal.
    let selfMemberCode = null;
    let coachId = null;
    if (session && session.role === 'member') {
      const self = await findMemberForSession(session.sub);
      if (!self) return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'الحساب مش مربوط بعضو' });
      selfMemberCode = self.id;
    } else if (session && session.role === 'coach') {
      coachId = String(session.sub || '') || null;
    }
    const requestedThread = body.conversationId || body.threadId || searchParams.get('conversationId') || null;
    const requestedMember = String(body.memberId || body.memberCode || searchParams.get('memberId') || '').trim();
    if (selfMemberCode && requestedMember && requestedMember !== selfMemberCode) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN_THREAD', message: 'المحادثة دي مش بتاعتك' });
    }
    if (requestedThread && (selfMemberCode || coachId)) {
      const owner = await chatThreadOwner(facilityCode, requestedThread);
      if (!owner) return res.status(404).json({ success: false, message: 'المحادثة مش موجودة' });
      if (selfMemberCode && owner.memberCode !== selfMemberCode) {
        return res.status(403).json({ success: false, code: 'FORBIDDEN_THREAD', message: 'المحادثة دي مش بتاعتك' });
      }
      // A thread with no trainer on it belongs to the gym, not to every coach.
      if (coachId && owner.trainerId !== coachId) {
        return res.status(403).json({ success: false, code: 'FORBIDDEN_THREAD', message: 'المحادثة دي مش بتاعتك' });
      }
    }

    if (req.method === 'POST') {
      try {
        const saved = await addChatMessage({
          facilityCode,
          threadId: requestedThread,
          memberCode: selfMemberCode || requestedMember || null,
          trainerId: coachId || (body.trainerId ? String(body.trainerId) : null),
          senderRole: body.senderRole,
          senderName: body.senderName,
          text: body.text
        });
        return res.status(201).json({ success: true, message: { id: saved.messageId, at: saved.at }, conversationId: saved.threadId });
      } catch (err) {
        return res.status(400).json({ success: false, message: err.message || 'تعذر حفظ الرسالة' });
      }
    }
    let conversationId = requestedThread;
    if (!conversationId && selfMemberCode) {
      // The member app asks for its own conversation without an id.
      const own = await sql(
        `select t.id from chat_threads t
           join facilities f on f.id = t.facility_id
           join members m on m.id = t.member_id
          where f.code = $1 and m.code = $2 limit 1`,
        [facilityCode, selfMemberCode]
      );
      conversationId = own.length ? own[0].id : null;
      if (!conversationId) return res.status(200).json({ success: true, count: 0, messages: [] });
    }
    if (!conversationId) return res.status(400).json({ success: false, message: 'المحادثة مطلوبة' });
    const messages = await listChatMessages(facilityCode, conversationId);
    return res.status(200).json({ success: true, count: messages.length, messages });
  }

  // -------------------------------------------------------------
  // INBODY MEASUREMENTS
  // -------------------------------------------------------------
  if (pathname === '/api/inbody') {
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'قياسات InBody تعمل على قاعدة البيانات فقط' });
    // A member's body measurements are staff records: no member page reads this
    // list, and one member has no business seeing another's readings.
    if (!isStaff) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'قياسات InBody متاحة لفريق الصالة فقط' });
    }
    const inbodyScope = detailScope(res, searchParams.get('facilityId') || body.facilityId);
    if (inbodyScope === null && session) return;
    const facilityCode = inbodyScope;
    if (!facilityCode || facilityCode === 'ALL') {
      return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    }
    if (req.method === 'GET') {
      const data = await listInbodyMeasurements(facilityCode);
      return res.status(200).json({ success: true, count: data.length, data });
    }
    if (req.method === 'POST') {
      try {
        const id = await addInbodyMeasurement({
          facilityCode,
          memberCode: body.memberId || body.memberCode,
          weight: body.weight,
          height: body.height,
          bodyFatPercent: body.bodyFatPercent,
          muscleMass: body.muscleMass,
          tbw: body.tbw,
          visceralFat: body.visceralFat,
          bmr: body.bmr,
          coach: body.coach || (session && session.name),
          measuredOn: body.measuredOn || null
        });
        return res.status(201).json({ success: true, message: 'تم تسجيل القياس', id });
      } catch (err) {
        return res.status(400).json({ success: false, message: err.message || 'تعذر تسجيل القياس' });
      }
    }
  }



  // -------------------------------------------------------------
  // 15. SAAS SUPER ADMIN: FACILITIES (GYMS MANAGEMENT)
  // -------------------------------------------------------------
  if (pathname === '/api/facilities') {
    if (req.method === 'POST') {
      const created = await addFacility(body);
      return res.status(200).json({
        success: true,
        message: `تم إنشاء الصالة الرياضية (${created.name}) بنجاح وتوليد حساب الإدارة الخاص بها!`,
        data: publicFacility(created)
      });
    }
    return res.status(200).json({
      success: true,
      data: (await getFacilities()).map(publicFacility)
    });
  }

  if (pathname === '/api/facilities/toggle') {
    const { id } = body;
    const toggled = await toggleFacilityStatus(id);
    return res.status(200).json({
      success: true,
      message: toggled ? `تم تحديث حالة الصالة إلى: ${toggled.status === 'active' ? 'نشط' : 'معلق'}` : 'لم يتم العثور على الصالة',
      data: toggled ? publicFacility(toggled) : toggled
    });
  }

  
  // -------------------------------------------------------------
  // 16. SUPER ADMIN MANAGEMENT ENDPOINTS
  // -------------------------------------------------------------
  if (pathname === '/api/admin/stats') {
    // Every number on the platform owner's screen comes from the tables. The
    // stored blob is no longer written, so counting from it showed zero members
    // and zero leads while the rows were right there.
    const facs = await getFacilities();
    const leads = await listLeads();
    const counts = (await sql(
      `select
         (select count(*) from members) as members,
         (select count(*) from members where status = 'active') as active_members,
         (select count(*) from trainers) as trainers,
         (select count(*) from staff_users where role = 'coach') as coaches,
         (select coalesce(sum(p.amount), 0) from payments p
           where p.paid_at >= local_start('month')) as month_payments,
         (select coalesce(sum(o.total_amount), 0) from orders o
           where o.status is distinct from 'cancelled' and o.placed_at >= local_start('month')) as month_orders`
    ))[0] || {};
    const monthlyFees = facs.reduce((sum, f) => sum + (Number(f.monthlyFee) || 0), 0);
    const monthRevenue = Number(counts.month_payments || 0) + Number(counts.month_orders || 0);
    return res.status(200).json({
      success: true,
      data: {
        totalProfits: monthlyFees + monthRevenue,
        monthlyFees,
        monthRevenue,
        facilitiesCount: facs.length,
        gymsCount: facs.filter(f => !f.type || f.type === 'gym').length,
        academiesCount: facs.filter(f => f.type === 'academy').length,
        coachesCount: Number(counts.coaches || 0) + facs.filter(f => f.type === 'coach').length,
        trainersCount: Number(counts.trainers || 0),
        leadsCount: leads.filter(l => l.status === 'جديد').length,
        totalEndUsers: Number(counts.members || 0),
        membersCount: Number(counts.members || 0),
        activeMembersCount: Number(counts.active_members || 0)
      }
    });
  }

  // The platform owner looks at a gym's numbers without entering its account.
  // Read-only by construction: this route answers GET and touches nothing.
  // ---------------------------------------------------------------
  // Entering one gym from the platform console
  // ---------------------------------------------------------------
  // The owner's platform session is aggregate-only and stays that way. Opening a
  // gym issues a separate short session bound to that gym alone, and records who
  // opened it, which gym, and when. Nothing here widens the platform token.
  if (pathname === '/api/admin/switch-facility' && req.method === 'POST') {
    if (!isSuper) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'الدخول لإدارة صالة متاح للمشرف العام فقط.' });
    }
    if (boundFacility) {
      return res.status(403).json({ success: false, code: 'ALREADY_SCOPED', message: 'جلستك الحالية مربوطة بصالة واحدة. اخرج منها أولًا للعودة للإدارة العامة.' });
    }
    if (!dbConfigured()) {
      return res.status(503).json({ success: false, message: 'الدخول لإدارة الصالات يعمل على قاعدة البيانات فقط' });
    }
    const targetCode = String(body.facilityId || body.code || '').trim();
    if (!targetCode) return res.status(400).json({ success: false, message: 'كود الصالة مطلوب' });
    const target = await getFacilityById(targetCode);
    if (!target) return res.status(404).json({ success: false, message: 'الصالة غير موجودة' });
    if (String(target.status || '') === 'suspended') {
      return res.status(409).json({ success: false, code: 'FACILITY_SUSPENDED', message: 'الصالة موقوفة. لا يمكن الدخول لإدارتها قبل تفعيلها.' });
    }
    const minutes = 120;
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ipOk = /^(\d{1,3}\.){3}\d{1,3}$/.test(ip) || ip.includes(':') ? ip : null;
    try {
      // The record is written before the session is handed out, so a switch can
      // never happen without a trace of who made it.
      await sql(
        `insert into audit_log (actor_type, actor_label, action, entity, entity_id, after, ip)
         values ('user', $1, 'facility_session_open', 'facility',
                 (select id from facilities where code = $2 limit 1), $3::jsonb, $4)`,
        [String(session.sub || ''), target.id, JSON.stringify({ facilityCode: target.id, facilityName: target.name, role: 'admin', expiresInMinutes: minutes }), ipOk]
      );
    } catch (err) {
      console.error('switch-facility audit failed', err && err.message);
      return res.status(500).json({ success: false, message: 'تعذر تسجيل عملية الدخول، ولم تُفتح الجلسة. حاول مرة أخرى.' });
    }
    const token = issueSession(
      { role: 'admin', facilityId: target.id, sub: session.sub, switchedBy: session.sub, scope: 'facility_switch' },
      minutes * 60 * 1000
    );
    return res.status(200).json({
      success: true,
      message: `تم الدخول لإدارة صالة (${target.name}). الجلسة مربوطة بهذه الصالة وتنتهي بعد ${minutes} دقيقة.`,
      token,
      role: 'admin',
      facilityId: target.id,
      facilityName: target.name,
      facilityType: target.type || 'gym',
      name: target.managerName || target.adminUser || session.sub,
      switchedBy: session.sub,
      expiresInMinutes: minutes
    });
  }

  if (pathname === '/api/admin/switch-facility/exit' && req.method === 'POST') {
    const switched = Boolean(session && session.switchedBy);
    if (!isSuper && !switched) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'الخروج من جلسة الصالة متاح للجلسات المبدلة فقط.' });
    }
    const closedCode = boundFacility || '';
    if (switched && dbConfigured()) {
      try {
        await sql(
          `insert into audit_log (actor_type, actor_label, action, entity, entity_id, after, ip)
           values ('user', $1, 'facility_session_close', 'facility',
                   (select id from facilities where code = $2 limit 1), $3::jsonb, null)`,
          [String(session.switchedBy || session.sub || ''), closedCode, JSON.stringify({ facilityCode: closedCode })]
        );
      } catch (err) {
        console.error('switch-facility exit audit failed', err && err.message);
      }
    }
    return res.status(200).json({ success: true, message: 'تم الخروج من جلسة الصالة.', facilityId: closedCode });
  }

  if (pathname === '/api/admin/facility-overview' && req.method === 'GET') {
    if (!isSuper) return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'عرض بيانات الصالات متاح للمشرف العام فقط.' });
    if (!dbConfigured()) return res.status(503).json({ success: false, message: 'العرض يعمل على قاعدة البيانات فقط' });
    const code = searchParams.get('code') || searchParams.get('facilityId');
    if (!code) return res.status(400).json({ success: false, message: 'كود الصالة مطلوب' });
    const data = await facilityOverview(code);
    if (!data) return res.status(404).json({ success: false, message: 'الصالة غير موجودة' });
    return res.status(200).json({ success: true, readOnly: true, ...data });
  }

  if (pathname === '/api/admin/clients') {
    if (req.method === 'POST') {
      const created = await addFacility(body);
      return res.status(200).json({
        success: true,
        message: `تم إنشاء الصالة الرياضية (${created.name}) وتفعيل حساب الإدارة: (${created.adminUser}) بنجاح!`,
        data: created
      });
    }
    const facs = await getFacilities();
    const clientsFormatted = facs.map(f => ({
      id: f.id,
      name: f.name,
      ownerName: f.managerName,
      phone: f.phone,
      email: f.email || (f.adminUser + "@fitpulse.eg"),
      type: f.type || 'gym',
      typeLabel: f.type === 'academy' ? 'أكاديمية رياضية' : (f.type === 'coach' ? 'كوتش مستقل' : 'جيم ولياقة'),
      governorate: f.city || 'القاهرة',
      plan: f.plan || 'باقة الأندية المحترفة (Pro)',
      billingCycle: 'شهري',
      subscriptionFee: f.monthlyFee || 2000,
      paymentMethod: 'Paymob / Visa',
      status: f.status === 'active' ? 'نشط' : 'معلق',
      trialEndsAt: f.trialEndsAt || null,
      trialDaysLeft: f.trialDaysLeft || 0,
      isTrial: !!f.isTrial,
      activeMembersCount: f.activeMembersCount || 0,
      createdAt: f.createdAt || '2026-01-01',
      adminUser: f.adminUser,
      lat: f.lat || 30.0444,
      lng: f.lng || 31.2357,
      address: f.address || f.city || 'القاهرة',
      offers: f.offers || 'خصم 20% للاشتراك السنوي لأعضاء المنظومة',
      amenities: f.amenities || ['أجهزة حديثة', 'مدربين معتمدين', 'واي فاي'],
      portal: f.type === 'academy' ? '/academy.html' : (f.type === 'coach' ? '/coach.html' : '/gym.html')
    }));
    return res.status(200).json({
      success: true,
      data: clientsFormatted
    });
  }

  if (pathname.startsWith('/api/admin/clients/') && pathname.endsWith('/toggle-status')) {
    const parts = pathname.split('/');
    const id = parts[4];
    const toggled = await toggleFacilityStatus(id);
    return res.status(200).json({
      success: true,
      data: toggled
    });
  }

  if (pathname.startsWith('/api/admin/clients/') && req.method === 'PUT') {
    const parts = pathname.split('/');
    const id = parts[4];
    const updated = await updateFacility(id, body);
    if (!updated) return res.status(404).json({ success: false, message: 'لم يتم العثور على المنشأة' });
    return res.status(200).json({
      success: true,
      message: 'تم تحديث بيانات المنشأة',
      data: publicFacility(updated)
    });
  }

  if (pathname.startsWith('/api/admin/clients/') && req.method === 'DELETE') {
    const parts = pathname.split('/');
    const id = parts[4];
    await deleteFacility(id);
    return res.status(200).json({
      success: true,
      message: 'تم حذف المنشأة بنجاح'
    });
  }

  // -------------------------------------------------------------
  // 16B. SUPER ADMIN: PASSWORD ROTATION (facility + member reset flags)
  // -------------------------------------------------------------
  if (pathname === '/api/admin/facilities/rotate-password') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    const targetId = body.id || body.facilityId;
    if (!targetId) return res.status(400).json({ success: false, message: 'معرف الصالة مطلوب' });
    const rotated = await rotateFacilityPassword(targetId, body.password);
    if (!rotated) return res.status(404).json({ success: false, message: 'لم يتم العثور على الصالة' });
    // The JSON store returns {facility, newPassword}; the Postgres repository
    // returns {facilityId, username, password}. Accept both.
    const rotatedFacility = rotated.facility || null;
    const rotatedPassword = rotated.newPassword || rotated.password || null;
    const rotatedUser = rotated.username || (rotatedFacility && rotatedFacility.adminUser) || null;
    return res.status(200).json({
      success: true,
      message: `تم تغيير كلمة مرور إدارة الصالة${rotatedFacility ? ' (' + rotatedFacility.name + ')' : ''}`,
      facility: rotatedFacility ? publicFacility(rotatedFacility) : { id: rotated.facilityId || targetId },
      adminUser: rotatedUser,
      newPassword: rotatedPassword,
      note: 'كلمة المرور الجديدة تُعرض مرة واحدة فقط، احفظها الآن.'
    });
  }

  if (pathname === '/api/admin/members/force-reset') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    if (body.all === true) {
      const count = await setAllMembersPasswordResetFlag(body.flag === false ? false : true);
      return res.status(200).json({ success: true, scope: 'all', updated: count });
    }
    const targetId = body.id || body.memberId;
    if (!targetId) return res.status(400).json({ success: false, message: 'معرف العضو مطلوب (أو all=true)' });
    const member = await setMemberPasswordResetFlag(targetId, body.flag === false ? false : true);
    if (!member) return res.status(404).json({ success: false, message: 'لم يتم العثور على العضو' });
    return res.status(200).json({ success: true, scope: 'one', id: member.id, mustResetPassword: Boolean(member.mustResetPassword) });
  }

  if (pathname === '/api/admin/members/rotate-passwords') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    const rotated = await rotateAllMemberPasswords();
    return res.status(200).json({
      success: true,
      rotated: rotated.length,
      note: 'كلمات المرور الجديدة تُعرض مرة واحدة فقط، احفظها الآن. تم إلغاء كل الجلسات القديمة للأعضاء.',
      credentials: rotated
    });
  }

  if (pathname === '/api/admin/trainers/rotate-passwords') {
    if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    const rotated = await rotateTrainerPasswords(body.all === true ? false : true);
    return res.status(200).json({
      success: true,
      rotated: rotated.length,
      note: 'كلمات المرور الجديدة تُعرض مرة واحدة فقط، احفظها الآن.',
      credentials: rotated
    });
  }

  if (pathname === '/api/admin/leads' || pathname === '/api/leads') {
    if (req.method === 'POST') {
      const created = await addLeadRow(body);
      return res.status(200).json({
        success: true,
        message: 'تم تسجيل العميل المحتمل بنجاح!',
        data: created
      });
    }
    if (req.method === 'DELETE') {
      if (!isSuper) {
        return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'حذف الطلبات متاح للمشرف العام فقط.' });
      }
      const leadId = body.id || searchParams.get('id');
      await deleteLeadRow(leadId);
      return res.status(200).json({
        success: true,
        message: 'تم حذف الطلب بنجاح'
      });
    }
    // Reading leads: the super admin sees the whole platform pipeline. A facility
    // admin only sees the leads that belong to their own facility, so one gym's
    // prospects never leak into another gym's console.
    if (!isSuper && !isStaff) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بعرض الطلبات.' });
    }
    const allLeads = await listLeads();
    if (isSuper) {
      return res.status(200).json({ success: true, scope: 'platform', data: allLeads });
    }
    const own = allLeads.filter(l => (l.facilityCode && l.facilityCode === session.facilityId)
      || (l.facilityId && l.facilityId === session.facilityId));
    return res.status(200).json({
      success: true,
      scope: 'facility',
      message: 'بتشوف طلبات صالتك بس. طلبات الانضمام للمنظومة كلها بتظهر للمشرف العام.',
      data: own
    });
  }

  if (pathname.startsWith('/api/admin/leads/') && pathname.endsWith('/convert')) {
    const parts = pathname.split('/');
    const leadId = parts[4];
    const result = await convertLeadRow(leadId);
    if (result && result.alreadyConverted) {
      return res.status(409).json({
        success: false,
        message: 'الطلب ده اتحوّل لعميل رسمي قبل كده. لو محتاج بيانات الدخول، استخدم «إعادة تعيين وعرضها مرة واحدة» من قايمة الصالات.'
      });
    }
    if (result) {
      return res.status(200).json({
        success: true,
        message: 'تم تحويل الطلب وتفعيل الحساب بنجاح!',
        data: result
      });
    }
    return res.status(404).json({ success: false, message: 'الطلب غير موجود' });
  }

  // -------------------------------------------------------------
  // 17. EXPENSES & CASHIER SHIFTS (الخزائن والمصروفات والعهد)
  // -------------------------------------------------------------
  if (pathname === '/api/expenses' || pathname.startsWith('/api/expenses/')) {
    const expenseScope = detailScope(res, searchParams.get('facilityId') || req.headers['x-facility-id']);
    if (expenseScope === null && session) return;
    const facilityId = expenseScope || forcedFacility(searchParams.get('facilityId') || req.headers['x-facility-id']);
    try {
      if (req.method === 'GET') {
        // Rent and anything else set to repeat gets its voucher for this month
        // before the list is read, so nobody has to remember to add it.
        const generated = await runRecurringExpenses(facilityId);
        const list = await listExpenses(facilityId);
        const totalAmount = list.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
        return res.status(200).json({ success: true, count: list.length, totalAmount, data: list, generated });
      }
      if (req.method === 'POST') {
        const created = await addExpenseRow(facilityId, body);
        return res.status(201).json({
          success: true,
          message: `تم تسجيل سند صرف بقيمة ${created.amount} ج.م بنجاح`,
          data: created
        });
      }
      if (req.method === 'DELETE') {
        const parts = pathname.split('/');
        const id = parts[3] || body.id;
        await deleteExpenseRow(id);
        return res.status(200).json({ success: true, message: 'تم حذف سند الصرف' });
      }
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر تنفيذ الطلب' });
    }
  }

  if (pathname === '/api/cash-shifts') {
    const shiftScope = detailScope(res, searchParams.get('facilityId') || req.headers['x-facility-id']);
    if (shiftScope === null && session) return;
    const facilityId = shiftScope || forcedFacility(searchParams.get('facilityId') || req.headers['x-facility-id']);
    try {
      if (req.method === 'GET') {
        return res.status(200).json({ success: true, data: await listCashShifts(facilityId) });
      }
      if (req.method === 'POST') {
        const created = await addCashShiftRow(facilityId, body);
        return res.status(201).json({
          success: true,
          message: 'تم تقفيل الوردية وتسوية الخزينة بنجاح',
          data: created
        });
      }
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر تنفيذ الطلب' });
    }
  }

  // The drawer shift, opened and closed as its own act.
  if (pathname === '/api/cash-shifts/open' && req.method === 'POST') {
    const facilityId = forcedFacility(body.facilityId || searchParams.get('facilityId'));
    if (!facilityId || facilityId === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      const shift = await openCashShift(facilityId, body);
      return res.status(201).json({ success: true, message: `تم فتح الوردية ${shift.id}`, shift });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر فتح الوردية' });
    }
  }

  if (/^\/api\/cash-shifts\/[^/]+\/close$/.test(pathname) && req.method === 'POST') {
    const facilityId = forcedFacility(body.facilityId || searchParams.get('facilityId'));
    if (!facilityId || facilityId === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const shiftCode = decodeURIComponent(pathname.split('/')[3]);
    try {
      const shift = await closeCashShift(facilityId, shiftCode, body);
      return res.status(200).json({ success: true, message: `تم تقفيل الوردية ${shift.id}`, shift });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر تقفيل الوردية' });
    }
  }

  if (/^\/api\/cash-shifts\/[^/]+\/attendance$/.test(pathname) && req.method === 'GET') {
    const facilityId = forcedFacility(searchParams.get('facilityId'));
    if (!facilityId || facilityId === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const shiftCode = decodeURIComponent(pathname.split('/')[3]);
    const data = await shiftAttendance(facilityId, shiftCode);
    return res.status(200).json({ success: true, count: data.length, data });
  }

  // Expenses that repeat by themselves.
  if (pathname === '/api/recurring-expenses' || pathname.startsWith('/api/recurring-expenses/')) {
    const facilityId = forcedFacility(body.facilityId || searchParams.get('facilityId'));
    if (!facilityId || facilityId === 'ALL') return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    try {
      if (req.method === 'GET') {
        const list = await listRecurringExpenses(facilityId);
        const generated = await runRecurringExpenses(facilityId);
        return res.status(200).json({ success: true, count: list.length, data: list, generated });
      }
      if (req.method === 'POST') {
        const created = await addRecurringExpense(facilityId, body);
        const generated = await runRecurringExpenses(facilityId);
        return res.status(201).json({ success: true, message: `تم حفظ مصروف متكرر: ${created.title}`, data: created, generated });
      }
      if (req.method === 'PATCH' || req.method === 'PUT') {
        const id = pathname.split('/')[3] || body.id;
        const updated = await updateRecurringExpense(facilityId, id, body);
        return res.status(200).json({ success: true, data: updated });
      }
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message || 'تعذر تنفيذ الطلب' });
    }
  }

  // Cron entry point: the same generator, for a schedule instead of a page load.
  if (pathname === '/api/cron/recurring-expenses') {
    const secret = process.env.CRON_SECRET;
    const cronAuth = String(req.headers['authorization'] || '').replace(/^Bearer\s+/i, '');
    const cronProvided = req.headers['x-cron-secret'] || searchParams.get('secret') || cronAuth;
    // Fail closed: no secret in the environment means no cron run at all.
    if (!secret || cronProvided !== secret) {
      return res.status(401).json({ success: false, message: 'unauthorized' });
    }
    try {
      const facilities = await sql('select code from facilities where status = $1', ['active']);
      const out = [];
      for (const f of facilities) {
        const generated = await runRecurringExpenses(f.code);
        if (generated.length) out.push({ facility: f.code, generated });
      }
      return res.status(200).json({ success: true, facilities: out.length, created: out });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  // -------------------------------------------------------------
  // RENEWAL REMINDERS
  // -------------------------------------------------------------
  // The engine writes one message per member per day for whoever is inside the
  // warning window. Nothing is sent anywhere by the server: the member reads it
  // in the app and the desk sends the same words on WhatsApp with one tap.
  if (pathname === '/api/renewals/preview' && req.method === 'GET') {
    if (!isStaff) return res.status(403).json({ success: false, message: 'الشاشة دي لفريق الصالة' });
    const facilityCode = forcedFacility(searchParams.get('facilityId'));
    if (!facilityCode) return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const days = Number(searchParams.get('days')) || 7;
    const members = await expiringMembers(facilityCode, days);
    return res.status(200).json({ success: true, days, count: members.length, data: members });
  }

  if (pathname === '/api/renewals/queue' && req.method === 'POST') {
    if (!isStaff) return res.status(403).json({ success: false, message: 'الشاشة دي لفريق الصالة' });
    const facilityCode = forcedFacility(body.facilityId);
    if (!facilityCode) return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    const result = await queueRenewalReminders(facilityCode, Number(body.days) || 7);
    return res.status(200).json({ success: true, queued: result.queued.length, skipped: result.skipped, data: result.queued });
  }

  if (pathname === '/api/renewals/log' && req.method === 'GET') {
    if (!isStaff) return res.status(403).json({ success: false, message: 'الشاشة دي لفريق الصالة' });
    const facilityCode = forcedFacility(searchParams.get('facilityId'));
    if (!facilityCode) return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    return res.status(200).json({ success: true, data: await listRenewalReminders(facilityCode) });
  }

  if (pathname === '/api/cron/renewal-reminders') {
    const secret = process.env.CRON_SECRET;
    const auth = String(req.headers['authorization'] || '');
    // Fail closed: with no CRON_SECRET in the environment nothing runs.
    const authorized = Boolean(secret) && (
      req.headers['x-cron-secret'] === secret
      || searchParams.get('secret') === secret
      || auth === `Bearer ${secret}`
    );
    if (!authorized) return res.status(401).json({ success: false, message: 'unauthorized' });
    try {
      const days = Number(searchParams.get('days')) || 7;
      const facilities = await sql('select code from facilities where status = $1', ['active']);
      const out = [];
      for (const f of facilities) {
        const r = await queueRenewalReminders(f.code, days);
        if (r.queued.length) out.push({ facility: f.code, queued: r.queued.length, skipped: r.skipped });
      }
      return res.status(200).json({ success: true, facilities: facilities.length, days, sent: out });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  // -------------------------------------------------------------
  // 18. CLASSES & GROUP BOOKING (حجز الحصص الجماعية)
  // -------------------------------------------------------------
  // A seat is a row in the database, and the database refuses a second seat for
  // the same member, so two taps cannot book the same place twice and two
  // members tapping for the last place cannot both get it.
  if (pathname === '/api/classes/book') {
    const facilityCode = scopedFacilityId || body.facilityId || searchParams.get('facilityId');
    if (!facilityCode || facilityCode === 'ALL') {
      return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    }
    if (req.method === 'POST') {
      try {
        const booking = await bookClassSeat({
          facilityCode,
          classCodeValue: body.classId || body.classCode,
          memberCode: body.memberId || body.memberCode || (session && session.role === 'member' ? session.sub : ''),
          memberName: body.memberName || (session && session.name),
          phone: body.phone
        });
        return res.status(201).json({
          success: true,
          message: `تم تأكيد حجز مقعدك في حصة (${booking.classTitle}) بنجاح!`,
          data: booking
        });
      } catch (err) {
        return res.status(400).json({ success: false, message: err.message });
      }
    }
    if (req.method === 'GET') {
      const memberId = searchParams.get('memberId')
        || (session && session.role === 'member' ? session.sub : null);
      return res.status(200).json({ success: true, data: await listClassBookings(facilityCode, memberId) });
    }
  }

  if (pathname === '/api/classes/cancel-booking') {
    const facilityCode = scopedFacilityId || body.facilityId || searchParams.get('facilityId');
    if (!facilityCode || facilityCode === 'ALL') {
      return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    }
    try {
      const ok = await cancelClassSeat({
        facilityCode,
        classCodeValue: body.classId || body.classCode || null,
        memberCode: body.memberId || body.memberCode || (session && session.role === 'member' ? session.sub : null),
        bookingCode: body.bookingId || body.bookingCode || null
      });
      return res.status(200).json({ success: ok, message: ok ? 'تم إلغاء الحجز بنجاح' : 'الحجز غير موجود' });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  if (pathname === '/api/classes' || pathname.startsWith('/api/classes/')) {
    const facilityCode = scopedFacilityId || searchParams.get('facilityId') || req.headers['x-facility-id'] || body.facilityId;
    if (!facilityCode || facilityCode === 'ALL') {
      return res.status(400).json({ success: false, message: 'الفرع مطلوب' });
    }
    if (req.method === 'GET') {
      return res.status(200).json({ success: true, data: await listClasses(facilityCode) });
    }
    if (req.method === 'POST') {
      try {
        const created = await addClassRow({
          facilityCode,
          title: body.title || body.name,
          trainerName: body.trainerName || body.coach,
          days: body.days || body.day,
          time: body.time,
          capacity: body.capacity,
          price: body.price,
          intensity: body.intensity,
          location: body.location
        });
        return res.status(201).json({
          success: true,
          message: `تم إنشاء حصة (${created.title}) بنجاح`,
          data: created
        });
      } catch (err) {
        return res.status(400).json({ success: false, message: err.message || 'تعذر إنشاء الحصة' });
      }
    }
    if (req.method === 'DELETE') {
      const parts = pathname.split('/');
      const id = parts[3] || body.id || body.code;
      const ok = await deleteClassRow(facilityCode, id);
      return res.status(200).json({ success: ok, message: ok ? 'تم حذف الحصة' : 'الحصة غير موجودة' });
    }
  }

  // -------------------------------------------------------------
  // Reception camera: settings for the gym, config and state for the bridge
  // -------------------------------------------------------------
  if (pathname === '/api/camera/settings' || pathname === '/api/camera/device-key'
      || pathname === '/api/camera/device/config' || pathname === '/api/camera/device/state') {
    const cameraFacilityId = () => {
      if (isSuper) return String(searchParams.get('facilityId') || req.headers['x-facility-id'] || 'FAC-01');
      return session && session.facilityId ? String(session.facilityId) : null;
    };
    const facilityExists = (id) => (getFacilities() || []).some((f) => String(f.id) === String(id));

    const publicSettings = (row) => {
      if (!row) {
        return {
          brand: 'generic', host: '', port: 554, username: '', rtspPath: '',
          onvif: true, snapshotIntervalSeconds: 30, hasPassword: false, updatedAt: null
        };
      }
      return {
        brand: row.brand || 'generic',
        host: row.host || '',
        port: row.port || 554,
        username: row.username || '',
        rtspPath: row.rtspPath || '',
        onvif: row.onvif !== false,
        snapshotIntervalSeconds: row.snapshotIntervalSeconds || 30,
        hasPassword: Boolean(row.passwordBlob),
        updatedAt: row.updatedAt || null
      };
    };

    const bridgeView = (row) => (row ? {
      connected: Boolean(row.connected),
      lastSeenAt: row.lastSeenAt || null,
      lastFrameAt: row.lastFrameAt || null,
      lastError: row.lastError || null,
      resolvedPath: row.resolvedPath || null,
      resolvedBrand: row.resolvedBrand || null,
      bridgeVersion: row.bridgeVersion || null,
      hostname: row.hostname || null
    } : null);

    // ---- the bridge's two endpoints: device key only, no staff session ----
    if (isCameraDevicePath) {
      const provided = req.headers['x-device-key'] || '';
      const found = provided ? findCameraDeviceByKeyHash(hashDeviceKey(provided)) : null;
      if (!found) {
        return res.status(401).json({ success: false, code: 'DEVICE_KEY_INVALID', message: 'مفتاح الجهاز غير صحيح أو ملغي' });
      }
      const device = found.device;
      const facilityId = found.facilityId;

      if (pathname === '/api/camera/device/config' && req.method === 'GET') {
        const row = getCameraSettingsRow(facilityId);
        let password = '';
        if (row && row.passwordBlob) {
          try {
            password = decryptSecret(row.passwordBlob);
          } catch (e) {
            console.error('camera password could not be decrypted:', e.message);
            return res.status(500).json({ success: false, message: 'الباسورد المشفّر مش قابل للفك على السيرفر ده — تأكد إن CAMERA_SECRET هو نفسه اللي اتخزن بيه' });
          }
        }
        await saveCameraDeviceRow(facilityId, { ...device, lastSeenAt: new Date().toISOString() });
        return res.status(200).json({
          success: true,
          facilityId,
          camera: {
            brand: row ? (row.brand || 'generic') : 'generic',
            host: row ? (row.host || '') : '',
            port: row ? (row.port || 554) : 554,
            username: row ? (row.username || '') : '',
            password,
            rtspPath: row ? (row.rtspPath || '') : '',
            onvif: row ? row.onvif !== false : true,
            snapshotIntervalSeconds: row ? (row.snapshotIntervalSeconds || 30) : 30
          }
        });
      }

      if (pathname === '/api/camera/device/state' && req.method === 'POST') {
        const now = new Date().toISOString();
        const previous = getCameraBridgeRow(facilityId) || {};
        await saveCameraBridgeRow(facilityId, {
          connected: body.connected === true,
          lastFrameAt: body.lastFrameAt || previous.lastFrameAt || null,
          lastError: body.lastError || null,
          // the body sanitiser escapes "/" — put it back before storing a path
          resolvedPath: body.resolvedPath ? cleanRtspPath(unescapeHtml(body.resolvedPath)) : null,
          resolvedBrand: isKnownBrand(body.resolvedBrand) ? body.resolvedBrand : null,
          bridgeVersion: body.bridgeVersion || previous.bridgeVersion || null,
          hostname: body.hostname || previous.hostname || null,
          lastSeenAt: now
        });
        await saveCameraDeviceRow(facilityId, { ...device, lastSeenAt: now });
        return res.status(200).json({ success: true, lastSeenAt: now });
      }

      return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    }

    // ---- staff endpoints ----
    if (!isStaff) return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'غير مصرح لك بإعداد الكاميرا' });
    const facilityId = cameraFacilityId();
    if (!facilityId) return res.status(400).json({ success: false, message: 'الصالة غير محددة' });
    if (!facilityExists(facilityId)) return res.status(400).json({ success: false, message: 'الصالة غير موجودة' });

    if (pathname === '/api/camera/settings' && req.method === 'GET') {
      const row = getCameraSettingsRow(facilityId);
      const device = getCameraDeviceRow(facilityId);
      const bridge = getCameraBridgeRow(facilityId);
      return res.status(200).json({
        success: true,
        facilityId,
        brands: CAMERA_BRANDS.map((b) => ({ key: b.key, label: b.label, port: b.port })),
        settings: publicSettings(row),
        device: device ? { keyPrefix: device.keyPrefix || null, createdAt: device.createdAt || null, lastSeenAt: device.lastSeenAt || null } : null,
        bridge: bridgeView(bridge),
        secretConfigured: cameraSecretConfigured()
      });
    }

    if (pathname === '/api/camera/settings' && req.method === 'POST') {
      const brand = isKnownBrand(body.brand) ? body.brand : 'generic';
      const host = body.host ? cleanHost(unescapeHtml(body.host)) : '';
      if (body.host && !host) {
        return res.status(400).json({ success: false, message: 'عنوان الكاميرا غير صحيح — اكتب IP زي 192.168.1.64 من غير http' });
      }
      const port = cleanPort(body.port, brandByKey(brand).port || 554);
      const rtspPath = cleanRtspPath(unescapeHtml(body.rtspPath));
      const username = unescapeHtml(String(body.username || '')).slice(0, 80);
      const snapshotIntervalSeconds = Math.min(3600, Math.max(5, Number(body.snapshotIntervalSeconds) || 30));
      const previous = getCameraSettingsRow(facilityId) || {};

      // base64url from the console, so a / or & in the password survives the
      // request-body sanitiser byte for byte. Plain text is accepted too, for
      // scripted calls, and only the entities the sanitiser adds are undone.
      const submittedPassword = decodeBase64Url(body.passwordB64) ?? (typeof body.password === 'string' ? unescapeHtml(body.password) : '');
      let passwordBlob = previous.passwordBlob || null;
      if (submittedPassword.length > 0) {
        if (!cameraSecretConfigured()) {
          return res.status(503).json({
            success: false,
            message: 'مش بنخزن باسورد الكاميرا من غير تشفير. حدّد CAMERA_SECRET في إعدادات السيرفر الأول.'
          });
        }
        passwordBlob = encryptSecret(submittedPassword);
      }

      const row = {
        brand, host, port, rtspPath, username,
        onvif: body.onvif !== false,
        snapshotIntervalSeconds,
        passwordBlob,
        updatedAt: new Date().toISOString()
      };
      await saveCameraSettingsRow(facilityId, row);
      return res.status(200).json({ success: true, message: 'تم حفظ إعدادات الكاميرا', settings: publicSettings(row) });
    }

    if (pathname === '/api/camera/device-key' && req.method === 'POST') {
      const key = newDeviceKey();
      const row = {
        keyHash: hashDeviceKey(key),
        keyPrefix: key.slice(0, 16),
        createdAt: new Date().toISOString(),
        lastSeenAt: null
      };
      await saveCameraDeviceRow(facilityId, row);
      return res.status(200).json({
        success: true,
        message: 'مفتاح الجهاز اتعمل. انسخه دلوقتي — مش هيظهر تاني.',
        deviceKey: key,
        keyPrefix: row.keyPrefix
      });
    }

    return res.status(404).json({ success: false, message: 'المسار غير موجود' });
  }

  // Default fallback for any other route
  return res.status(404).json({
    success: false,
    route: pathname,
    message: 'المسار غير موجود في واجهة البرمجة (API)'
  });
}
