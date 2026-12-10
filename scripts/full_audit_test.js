const BASE_URL = 'https://sas-dusky.vercel.app';

const results = {
  passed: [],
  failed: [],
  warnings: []
};

async function testEndpoint(name, url, options = {}, expectedStatus = null) {
  try {
    const start = Date.now();
    const res = await fetch(url, options);
    const duration = Date.now() - start;
    let data = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else if (contentType.includes('audio/')) {
      const buf = await res.arrayBuffer();
      data = { audioBytes: buf.byteLength };
    } else {
      data = await res.text();
    }

    const isSuccess = expectedStatus ? res.status === expectedStatus : res.ok;
    if (isSuccess) {
      results.passed.push({ name, status: res.status, duration: `${duration}ms`, details: data });
      console.log(`✅ [PASS] ${name} (${res.status} in ${duration}ms)`);
    } else {
      results.failed.push({ name, status: res.status, duration: `${duration}ms`, error: data });
      console.log(`❌ [FAIL] ${name} (${res.status}):`, JSON.stringify(data).slice(0, 100));
    }
    return { ok: isSuccess, status: res.status, data };
  } catch (err) {
    results.failed.push({ name, status: 'EXCEPTION', error: err.message });
    console.log(`❌ [ERROR] ${name}:`, err.message);
    return { ok: false, status: 'EXCEPTION', error: err.message };
  }
}

async function runComprehensiveTestSuite() {
  console.log('====================================================');
  console.log('🚀 بدء الفحص الشامل لجميع وحدات المنظومة (Live Testing)');
  console.log('====================================================\n');

  // 1. Health & Core
  await testEndpoint('1.1 فحص لوحة الإحصائيات العامة (/api/stats)', `${BASE_URL}/api/stats`);
  await testEndpoint('1.2 فحص إحصائيات الإدارة العليا (/api/admin/stats)', `${BASE_URL}/api/admin/stats`);

  // 2. Authentication Tests
  await testEndpoint('2.1 تسجيل دخول Super Admin', `${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: process.env.SUPER_ADMIN_USERNAME || 'admin', password: process.env.SUPER_ADMIN_PASSWORD || '' })
  });

  await testEndpoint('2.2 تسجيل دخول بكلمة مرور خاطئة (Security Check - 401 Expected)', `${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin', password: 'wrong_password_test' })
  }, 401);

  // 3. Facilities (Gyms) Lifecycle
  const testFacUser = 'audit_gym_' + Date.now().toString().slice(-4);
  const facCreation = await testEndpoint('3.1 إضافة جيم جديد مع حساب إداري', `${BASE_URL}/api/facilities`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'نادي أبطال المنصورة التجريبي',
      city: 'المنصورة',
      managerName: 'كابتن ممدوح',
      phone: '01011223399',
      adminUser: testFacUser,
      adminPass: 'Pass1234'
    })
  });

  const createdFacId = facCreation?.data?.data?.id || 'FAC-01';

  await testEndpoint('3.2 تسجيل دخول صاحب الجيم المنشأ حديثاً', `${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: testFacUser, password: 'Pass1234' })
  });

  await testEndpoint('3.3 استرجاع قائمة الصالات المعتمدة (/api/facilities)', `${BASE_URL}/api/facilities`);

  // 4. Coaches & Trainers
  const testCoachUser = 'coach_audit_' + Date.now().toString().slice(-4);
  await testEndpoint('4.1 إضافة كابتن / مدرب جديد مع حسابه', `${BASE_URL}/api/trainers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'كابتن إبراهيم فؤاد',
      specialty: 'تأهيل إصابات وفتنس',
      phone: '01233445566',
      username: testCoachUser,
      password: 'CoachPass123',
      facilityId: createdFacId
    })
  });

  await testEndpoint('4.2 تسجيل دخول الكابتن بحسابه الجديد', `${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: testCoachUser, password: 'CoachPass123' })
  });

  await testEndpoint('4.3 استرجاع قائمة الكباتن (/api/trainers)', `${BASE_URL}/api/trainers`);

  // 5. Members & InBody Lifecycle
  const testMemberUser = 'trainee_' + Date.now().toString().slice(-4);
  const memberCreation = await testEndpoint('5.1 تسجيل عضو جديد مع قياسات الـ InBody الكاملة', `${BASE_URL}/api/members`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'عمر شريف حسني',
      phone: '01199887766',
      username: testMemberUser,
      password: 'UserPass123',
      plan: 'باقة VIP شاملة التدريب الخاص',
      price: 1200,
      weight: 82,
      height: 182,
      age: 26,
      muscle: 41,
      fat: 13.5,
      facilityId: createdFacId
    })
  });

  await testEndpoint('5.2 تسجيل دخول المتدرب بحسابه الجديد', `${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: testMemberUser, password: 'UserPass123' })
  });

  await testEndpoint('5.3 استرجاع قائمة الأعضاء (/api/members)', `${BASE_URL}/api/members`);

  // 6. Expenses Module (المصروفات وسندات الصرف)
  const expRes = await testEndpoint('6.1 تسجيل سند صرف فواتير ونثريات', `${BASE_URL}/api/expenses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'شراء أدوات تعقيم ونظافة دورات المياه',
      category: 'أدوات ومواد نظافة',
      amount: 450,
      paidBy: 'كاشير الوردية الصباحية',
      facilityId: createdFacId
    })
  });

  await testEndpoint('6.2 استعلام وفلترة المصروفات وحساب الإجمالي', `${BASE_URL}/api/expenses?facilityId=${createdFacId}`);

  // 7. Cash Shifts (الخزائن وتقفيل الورديات)
  await testEndpoint('7.1 تقفيل الوردية وتسوية درج الكاشير', `${BASE_URL}/api/cash-shifts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cashierName: 'محمد أحمد (كاشير)',
      shiftType: 'صباحية',
      openingBalance: 500,
      totalSales: 2800,
      totalExpenses: 450,
      expectedCash: 2850,
      actualCash: 2850,
      facilityId: createdFacId
    })
  });

  await testEndpoint('7.2 استرجاع سجل تسوية الورديات (/api/cash-shifts)', `${BASE_URL}/api/cash-shifts?facilityId=${createdFacId}`);

  // 8. Classes Scheduling & Booking (الكلاسات وحجز المقاعد)
  const classRes = await testEndpoint('8.1 إضافة كلاس جماعي جديد (Spinning Pro)', `${BASE_URL}/api/classes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'سبينينج حرق دهون (Spinning Pro)',
      trainerName: 'كابتن إبراهيم فؤاد',
      days: 'السبت - الثلاثاء',
      time: '07:00 م - 08:00 م',
      capacity: 12,
      location: 'استوديو 2',
      facilityId: createdFacId
    })
  });

  const createdClassId = classRes?.data?.data?.id || 'CLS-01';

  await testEndpoint('8.2 حجز مقعد للعضو في الكلاس', `${BASE_URL}/api/classes/book`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      classId: createdClassId,
      memberName: 'عمر شريف حسني',
      phone: '01199887766'
    })
  });

  await testEndpoint('8.3 استعراض جدول الكلاسات وتحديث المقاعد المتبقية', `${BASE_URL}/api/classes`);

  // 9. AI Voice Coach (ذكاء اصطناعي + نطق صوتي مصري)
  const aiCoachRes = await testEndpoint('9.1 استشارة الكوتش الذكي (Gemini Brain + InBody Awareness)', `${BASE_URL}/api/ai/voice-coach`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      raw_text: 'كابتن، أنا بلعب بنش بريس دلوقتي وحاسس بوجع خفيف في مفصل الكتف اليمين، أعمل إيه؟',
      context: {
        athlete_name: 'عمر',
        goal: 'قوة بدنية وبناء عضلي',
        live_session: { active_exercise_name: 'بنش بريس بالبار', current_weight_kg: 85, current_set_number: 3 },
        inbody: { weight_kg: 82, body_fat_percent: 13.5, skeletal_muscle_mass_kg: 41 }
      }
    })
  });

  if (aiCoachRes?.data?.reply_text) {
    console.log('\n💬 [نص رد الكوتش الذكي]:');
    console.log(aiCoachRes.data.reply_text);
    console.log('🔗 [رابط الصوت]:', aiCoachRes.data.reply_audio_url, '\n');
  }

  // 10. TTS Voice Engine (Microsoft Edge Neural Voice ar-EG-ShakirNeural)
  await testEndpoint('10.1 توليد ملف الصوت المصري (Edge Neural TTS)', `${BASE_URL}/api/ai/tts?text=${encodeURIComponent('عاش يا بطل، وقف تمرين البنش فوراً وريح كتفك')}`);

  console.log('\n====================================================');
  console.log(`📊 ملخص نتائج الفحص الشامل:`);
  console.log(`   - إجمالي الاختبارات الناجحة: ${results.passed.length}`);
  console.log(`   - إجمالي الاختبارات الفاشلة: ${results.failed.length}`);
  console.log('====================================================');
}

runComprehensiveTestSuite();
