/**
 * Tatweer SAS - Gym Management System Landing Page Engine
 * Comprehensive Bilingual Support & Interactive Operations
 */

const translations = {
  ar: {
    tagline: "نظام إدارة الصالات الرياضية والنوادي",
    navFeatures: "وحدات النظام",
    navPillars: "المحاور الرئيسية",
    navCalculator: "حاسبة الأرباح",
    navPricing: "خطط الاشتراكات",
    navReviews: "قصص النجاح",
    navFaq: "الأسئلة الشائعة",
    btnGetStarted: "طلب نسخة تجريبية",
    heroBadge: "⚡ منصة سحابية شاملة لإدارة الصالات الرياضية والنوادي",
    heroTitlePart1: "أدر صالتك الرياضية بذكاء واحترافية",
    heroTitleHighlight: "من الاشتراكات حتى بوابات الدخول",
    heroTitlePart2: "",
    heroSubtitle: "نظام تشغيلي متكامل يجمع إدارة الأعضاء، والتحكم الذكي ببوابات الدخول، وجدولة المدربين والحصص، ونقاط البيع (POS)، والتقارير المالية لزيادة أرباح ناديك.",
    heroPrimaryCta: "ابدأ تجربة مجانية (14 يوم)",
    heroSecondaryCta: "مشاهدة عرض توضيحي (Demo)",
    trustNoCredit: "بوابة دخول بمسح QR مع سجل حضور",
    trustInstantSetup: "إيصالات مرقّمة قابلة للطباعة والمشاركة",
    trustSocCompliant: "تطبيقات مخصصة للمشتركين والمدربين",
    liveEngineActive: "بوابات الدخول متصلة ونشطة",
    cardMetric1Title: "الأعضاء داخل الصالة الآن",
    cardMetric2Title: "مبيعات الاشتراكات والـ POS اليوم",
    cardMetric2Val: "14,850 ج.م",
    cardMetric3Title: "جلسات التدريب الشخصي (PT)",
    chartTitle: "مراقبة الكثافة وساعات الذروة (Peak Hours)",
    chartSubtitle: "توزيع حضور الأعضاء المباشر على مدار اليوم لتجنب التكدس",
    chartManualLabel: "سعة الأمس",
    feedTitle: "سجل بوابات الدخول اللحظي",
    feedNow: "عرض توضيحي",
    feed1Text: "عضو - دخول عبر QR Code",
    feed2Text: "سارة العلي - تجديد باقة اللياقة (6 أشهر)",
    feed3Text: "قاعة CrossFit - اكتملت السعة (25/25 متدرب)",
    feedStatusLabel: "حالة البوابات الإلكترونية",
    feedStatusVal: "جاهزة للربط",
    trustedByTitle: "مصمّم لصالات اللياقة ومراكز CrossFit والاستوديوهات",
    featuresSectionBadge: "وحدات النظام المتكاملة",
    featuresSectionTitle: "كل ما تحتاجه لإدارة ناديك الرياضي بكفاءة واحترافية",
    featuresSectionSubtitle: "صُممت خصيصاً لتغطية دورة حياة المشترك، وضبط العمليات اليومية، وتعظيم الإيرادات المالية.",
    f1Title: "إدارة المشتركين والملفات الصحية",
    f1Desc: "تسجيل فوري، بيانات الطوارئ، قياسات InBody وتطور الأوزان، وإدارة مرنة لخطط وتجميد الاشتراكات (Freeze).",
    f2Title: "التحكم الذكي ببوابات الدخول (Access Control)",
    f2Desc: "مسح QR Code عبر التطبيق أو قارئ متصل بالكونسول، مع تحقق تلقائي من سريان الاشتراك لمنع الدخول غير المصرح به.",
    f3Title: "جدولة الحصص والمدربين (Scheduling & PT)",
    f3Desc: "حجز حصص التدريب الجماعي (CrossFit, Spinning, Yoga)، قوائم الانتظار، وتتبع جلسات PT وسجل جلسات المدربين.",
    f4Title: "نقطة البيع والفواتير (POS & Billing)",
    f4Desc: "إدارة متجر المكملات والبار، فواتير ضريبية إلكترونية، تعدد وسائل الدفع (نقدي، بطاقات، أقساط)، ومتابعة المصروفات.",
    f5Title: "التقارير والمؤشرات الحيوية (Analytics)",
    f5Desc: "معدلات الاحتفاظ بالأعضاء (Retention Rate)، تتبع تسرب المشتركين (Churn)، ساعات الذروة، وصافي الأرباح التفصيلي.",
    f6Title: "تطبيق متطور للمشترك والمدرب",
    f6Desc: "تطبيق جوال متكامل يتيح للمشتركين الدخول بالباركود، حجز الحصص، ومتابعة الحمية والتمارين مع مدربهم الشخصي.",
    calcBadge: "احسب العائد والتوفير المالي لناديك",
    calcTitle: "كم ستوفر صالتك الرياضية شهرياً مع Tatweer SAS؟",
    calcSubtitle: "حدد عدد المشتركين ومتوسط قيمة الاشتراك لاكتشاف العائد المباشر من ضبط الدخول وزيادة التجديدات.",
    calcTeamLabel: "عدد الأعضاء المسجلين بالجيم:",
    calcSalaryLabel: "متوسط قيمة الاشتراك الشهري (ج.م):",
    calcNote: "تقدير تقريبي يُحسب من مدخلاتك أعلاه؛ النتائج الفعلية تختلف من صالة لأخرى.",
    calcResultHoursLabel: "ساعات العمل الإداري الموفرة شهرياً",
    calcResultHoursSub: "توفير وقت موظفي الاستقبال ومتابعة الاشتراكات",
    calcResultMoneyLabel: "الزيادة التقديرية في الإيرادات الشهرية",
    calcResultMoneySub: "من منع التسلل وزيادة تجديد الاشتراكات ومبيعات الـ POS",
    calcCta: "احصل على استشارة مخصصة لناديك",
    pricingBadge: "باقات اشتراك مرنة",
    pricingTitle: "اختر الباقة المناسبة لحجم صالتك الرياضية",
    pricingSubtitle: "جميع الباقات تشمل التحديثات المستمرة والدعم الفني والربط مع بوابات الدخول الإلكترونية.",
    billingMonthly: "دفع شهري",
    billingAnnual: "دفع سنوي",
    billingDiscount: "وفر 20%",
    perMonth: "/ شهرياً",
    planStarterName: "الصالات الناشئة (Boutique)",
    planStarterDesc: "مثالية للاستوديوهات الرياضية وصالات التدريب الصغيرة حتى فرع واحد.",
    planStarterBtn: "ابدأ التجربة المجانية",
    p1Feat1: "حتى 300 عضو نشط",
    p1Feat2: "بوابة دخول واحدة بمسح QR",
    p1Feat3: "إدارة الاشتراكات والتجميد (Freeze)",
    p1Feat4: "إيصالات مرقّمة قابلة للطباعة والمشاركة",
    planProBadge: "الأكثر طلباً للنوادي",
    planProName: "الصالات الاحترافية (Pro Gym)",
    planProDesc: "الخيار الأفضل للصالات المتكاملة التي تقدم تدريباً شخصياً وحصصاً جماعية ونقطة بيع.",
    planProBtn: "اشترك الآن مع التجربة المجانية",
    p2Feat1: "حتى 1,500 عضو نشط",
    p2Feat2: "ربط غير محدود لبوابات الدخول والأجهزة",
    p2Feat3: "نقطة بيع كاملة (POS) لبيع المكملات والبار",
    p2Feat4: "جدولة حصص التدريب وسجل جلسات المدربين",
    p2Feat5: "تطبيق الجوال المخصص للمشتركين والمدربين",
    planEnterpriseName: "السلاسل والفروع الكبرى (Enterprise)",
    planEnterpriseDesc: "حل مخصص للمجمعات الرياضية وسلاسل الأندية متعددة الفروع مع ربط مركزي.",
    planEnterpriseBtn: "تحدث مع مستشار الأنظمة",
    p3Feat1: "فروع متعددة وأعضاء غير محدودين",
    p3Feat2: "تطبيق جوال خاص بهوية وشعار ناديك (White-Label)",
    p3Feat3: "إدارة الأصول وصيانة المعدات وتتبع الإهلاك",
    p3Feat4: "ربط مالي ومحاسبي مخصص (ERP Integration)",
    p3Feat5: "مدير حساب مخصص وتدريب ميداني لطاقم العمل",
    testimonialsBadge: "آراء أصحاب ومدراء الجيم",
    testimonialsTitle: "أول تشغيل، ثم قصص حقيقية",
    testimonialsSubtitle: "هذه المنصة في مرحلة التشغيل الأولى. ننشر هنا شهادات عملاء حقيقية بعد أول تشغيل، بدل أرقام لا نستطيع إثباتها.",
    test1Quote: "المنصة في مرحلة التشغيل الأولى. ننشر هنا قصص العملاء الحقيقية وأرقامهم بعد أول تشغيل فعلي، بدل شهادات لا نستطيع إثباتها.",
    test1Author: "فريق Tatweer SAS",
    test1Role: "بيان من الشركة",
    test2Quote: "المنصة في مرحلة التشغيل الأولى. ننشر هنا قصص العملاء الحقيقية وأرقامهم بعد أول تشغيل فعلي، بدل شهادات لا نستطيع إثباتها.",
    test2Author: "نورا القحطاني",
    test2Role: "مديرة العمليات، Pulse Ladies Fitness",
    test3Quote: "المنصة في مرحلة التشغيل الأولى. ننشر هنا قصص العملاء الحقيقية وأرقامهم بعد أول تشغيل فعلي، بدل شهادات لا نستطيع إثباتها.",
    test3Author: "م. طارق منصور",
    test3Role: "الرئيس التنفيذي، استوديوهات السيدات",
    faqBadge: "الأسئلة الأكثر شيوعاً",
    faqTitle: "إجابات شاملة لجميع استفساراتك التقنية والتشغيلية",
    faqSubtitle: "فريق خبرائنا جاهز لمساعدتك في تهيئة وبرمجة ناديك للعمل بأحدث التقنيات.",
    q1: "ما هي أنواع بوابات الدخول (Turnstiles) والأجهزة التي يدعمها النظام؟",
    a1: "يعمل النظام مع قارئ QR متصل بالكونسول أو كاميرا التطبيق، ويسجّل كل دخول في سجل الحضور، ويرفض الاشتراك المنتهي أو الموقوف تلقائياً. ربط أجهزة Turnstile أو قارئات البصمة مباشرةً يتم بتكامل يُضاف عند التركيب.",
    q2: "كيف يتعامل النظام مع تجميد الاشتراكات (Membership Freeze)؟",
    a2: "يمكنك تحديد شروط التجميد بدقة من لوحة التحكم (الحد الأقصى لأيام التجميد لكل باقة، عدد مرات التجميد المسموحة، وتطبيق رسوم تجميد اختيارية). عند التجميد يتم إيقاف صلاحية الدخول من البوابات تلقائياً.",
    q3: "هل يدعم النظام الفوترة الإلكترونية والمتطلبات الضريبية؟",
    a3: "يصدر النظام إيصالاً داخلياً مرقّماً لكل دفعة، قابلاً للطباعة والمشاركة على WhatsApp. الفاتورة الضريبية الإلكترونية المعتمدة من مصلحة الضرائب المصرية غير مدمجة بعد.",
    q4: "هل يتوفر تطبيق جوال لأعضاء الجيم والمدربين؟",
    a4: "نعم، يتوفر تطبيق متكامل لأنظمة iOS و Android يمكن الأعضاء من تسجيل الدخول بالباركود الرقمي، حجز الحصص الجماعية، تتبع نتائج InBody، وتجديد الاشتراك عبر Apple Pay وبطاقات الدفع.",
    ctaTitle: "جاهز لتطوير إدارة صالتك الرياضية اليوم؟",
    ctaSubtitle: "ابدأ تجربتك المجانية لمدة 14 يوماً مع كامل الميزات، أو اطلب عرضاً توضيحياً مباشراً مع فريق المتخصصين لدينا.",
    ctaInputPlaceholder: "أدخل بريدك الإلكتروني أو هاتف الجيم...",
    ctaSubmit: "طلب عرض تجريبي مجاني",
    ctaPrivacy: "سنقوم بجدولة عرض حي عبر Zoom يشرح ربط النظام مع أجهزتك وصالتك.",
    footerBio: "المنصة السحابية الرائدة المتخصصة في إدارة الصالات الرياضية ومراكز اللياقة، بوابات الدخول الذكية، ونقاط البيع المتكاملة.",
    footerCol1Title: "وحدات النظام",
    fLinkFeatures: "إدارة المشتركين",
    fLinkAutomations: "بوابات الدخول الذكية",
    fLinkCalculator: "جدولة الحصص والـ PT",
    fLinkPricing: "نقاط البيع والفواتير",
    footerCol2Title: "الموارد والدعم",
    fLinkDocs: "دليل ربط البوابات (Hardware)",
    fLinkCommunity: "أكاديمية إدارة النوادي",
    fLinkBlog: "مدونة اللياقة والأعمال",
    fLinkStatus: "حالة السيرفرات السحابية",
    footerCol3Title: "الشركة والقانونية",
    fLinkAbout: "عن Tatweer SAS",
    fLinkPrivacy: "سياسة الخصوصية",
    fLinkTerms: "شروط الخدمة",
    fLinkSecurity: "معايير الأمان والامتثال",
    footerCopy: "© 2026 Tatweer SAS Systems Inc. جميع الحقوق محفوظة.",
    footerCrafted: "صُمم باحترافية لدعم وتمكين صناعة اللياقة البدنية والرياضة",
    modalTitle: "عرض توضيحي لنظام Tatweer SAS Management",
    modalVideoTitle: "جولة سريعة داخل النظام وبوابات الدخول (3 دقائق)",
    modalVideoDesc: "شاهد كيف يتم تسجيل العضو، وفتح البوابة عبر QR Code، وجدولة حصص التدريب الشخصي بسلاسة تامة.",
    toastSuccessTitle: "تم تسجيل طلبك بنجاح!",
    toastSuccessDesc: "سيتواصل معك خبير الأنظمة الرياضية لتحديد موعد العرض التجريبي.",
    navLogin: "تسجيل الدخول",
    mobileSwitchLang: "تغيير اللغة",
    heroNewBadge: "جديد",
    heroPillText: "تطبيق Tatweer SAS متوفر الآن على iOS و Android",
    heroExploreApps: "استكشف التطبيقات",
    metricCapacity: "سعة 68%",
    metricMembersCount: "85 مشترك",
    metricScheduled: "42 مجدولة",
    metricDone: "36 منجزة",
    metricToday: "اليوم",
    feedTime1: "قبل 12 ثانية • بوابة 01",
    feedTime2: "قبل دقيقة واحدة • إلكتروني",
    feedTime3: "قبل 4 دقائق • كابتن يوسف",
    pillarsBadge: "الهيكلية الشاملة",
    pillarsTitle: "ثلاثة محاور متكاملة تقود نجاح صالتك",
    pillar1Title: "1. العمليات التشغيلية واليومية",
    pillar1Desc: "إدارة حركة الدخول عبر البوابات الإلكترونية، مراقبة الكثافة وساعات الذروة، وتنظيم جدول استخدام القاعات والمعدات الرياضية بدون فوضى.",
    pillar2Title: "2. الإدارة المالية والاشتراكات",
    pillar2Desc: "باقات اشتراكات مرنة، سياسات التجميد (Freeze)، الفوترة الإلكترونية والضريبية، نقطة بيع POS للمكملات، وتتبع المصروفات وصيانة الأصول.",
    pillar3Title: "3. تجربة المشترك والمدرب",
    pillar3Desc: "تطبيق موبايل ذكي لحجز حصص CrossFit واليوغا، قياسات InBody وتطور الأوزان، ومتابعة الحصص الشخصية (PT) وسجل حضور المدربين.",
    appsBadge: "تطبيقات الهواتف الذكية",
    appsSectionTitle: "تطبيقات متكاملة لكل من المشترك والإدارة في جيبك",
    appsSectionSubtitle: "واجهات وتجارب استخدام فائقة السلاسة صُممت خصيصاً لأجهزة iPhone و Android مع دعم المزامنة الفورية.",
    appsSubtitle: "تطبيقات جوال سريعة وسلسة لأجهزة iPhone و Android مع مسح QR لتسجيل الدخول، ومتابعة التمارين والمدفوعات.",
    succWaBtn: "محادثة فورية عبر WhatsApp لتفعيل العرض الآن",

    appMemberBadge: "تطبيق المشتركين واللاعبين",
    appMemberQrLive: "QR متجدد لحظياً",
    appMemberTitle: "تطبيق المشترك: دخول بالباركود، تتبع التمارين، والوجبات",
    appMemberDesc: "تجربة عصرية للمتدربين تمنحهم باركود دخول ديناميكي يتجدد كل 30 ثانية لمنع مشاركة العضوية، مع جدول تمارين اليوم، عداد الماكروز وشرب الماء، وحاسبة فحص InBody.",
    appMemberF1: "بوابات ذكية بـ QR ديناميكي",
    appMemberF2: "مؤقت فترات الراحة بالتمارين",
    appMemberF3: "حساب السعرات والماكروز والماء",
    appMemberF4: "تجميد وتجديد الاشتراك أونلاين",
    appMemberCta: "معاينة واجهة تطبيق المشترك مباشرة",
    appAdminBadge: "تطبيق الإدارة والمدربين",
    appAdminFullControl: "لوحة تحكم كاملة",
    appAdminTitle: "تطبيق الإدارة: سعة الصالة الحية والمبيعات في يدك",
    appAdminDesc: "يُمكّن صاحب الجيم والمدربين من متابعة إشغال الصالة لحظياً، قبول طلبات التجديد، تسجيل المتدربين، فحص تقارير الـ Check-in الأسبوعية، وإرسال الإشعارات الجماعية.",
    appAdminF1: "متابعة إشغال الصالة والبوابات",
    appAdminF2: "إيرادات ومبيعات POS اللحظية",
    appAdminF3: "فحص متابعات المتدربين (Check-ins)",
    appAdminF4: "إرسال إشعارات وتنبيهات جماعية",
    appAdminCta: "معاينة لوحة الإدارة المتنقلة مباشرة",
    appAdminSync: "تزامن سحابي فوري",
    appDownloadAndroidBtn: "تحميل تطبيق المنظومة لأجهزة أندرويد",
    appDownloadiOSBtn: "تحميل تطبيق المشترك لأجهزة آيفون",
    pgBadge: "بوابات الدفع الإلكتروني • الربط يُضاف عند التعاقد",
    pgTitlePart1: "سجّل كل دفعة",
    pgTitlePart2: "وأصدر لها إيصالاً مرقّماً",
    pgSubtitle: "كل دفعة تُسجَّل داخل Tatweer SAS بإيصال مرقّم يمكن طباعته أو مشاركته على WhatsApp. الربط الآلي مع بوابات الدفع المحلية (Paymob، فوري، InstaPay، المحافظ) غير مفعّل حالياً ويُضاف عند التعاقد مع البوابة.",
    pgPaymobTitle: "بوابة Paymob",
    pgPaymobRegion: "مصر والشرق الأوسط",
    pgPaymobDesc: "تُسجَّل مدفوعات Paymob داخل النظام كطريقة دفع (Visa / MasterCard / Meeza / محافظ) مع إيصال لكل دفعة. الربط الآلي مع Paymob غير مفعّل بعد.",
    pgPaymobStatus: "تسجيل الدفعة + إيصال مرقّم",
    pgFawryTitle: "Fawry Pay (فوري)",
    pgFawryOutlets: "+300k منفذ",
    pgFawryDesc: "تُسجَّل مدفوعات فوري داخل النظام كطريقة دفع مع إيصال. إصدار كود السداد تلقائياً وإشعار Webhook غير مفعّلين بعد.",
    pgFawryStatus: "تسجيل الدفعة + إيصال",
    pgInstapayTitle: "InstaPay (إنستاباي)",
    pgInstapayBadge: "البنك المركزي",
    pgInstapayDesc: "يُسجَّل تحويل InstaPay داخل النظام ويمكن ربطه بدفعة العضو. المطابقة البنكية الآلية غير مفعّلة بعد.",
    pgInstapayStatus: "تسجيل التحويل وربطه بالدفعة",
    pgAppleTitle: "Apple Pay & المحافظ",
    pgAppleBadge: "تطبيق الموبايل",
    pgAppleDesc: "تُسجَّل مدفوعات المحافظ الإلكترونية (فودافون كاش ومثيلاتها) داخل النظام كطريقة دفع مع إيصال. Apple Pay داخل التطبيق غير مفعّل بعد.",
    pgAppleStatus: "إيصال قابل للطباعة والمشاركة",
    pgChannelsTitle: "بوابات الدفع القابلة للربط مع Tatweer SAS",
    pgFeature1: "كل دفعة تُسجَّل بإيصال مرقّم",
    pgFeature2: "تسوية الوردية ومطابقة الدرج من نفس النظام",
    pgFeature3: "إشعارات دفع لحظية عبر WhatsApp",
    pgFeature4: "دعم الفواتير الضريبية المعتمدة",
    appsMainTitle1: "نظامك الرياضي بالكامل",
    appsMainTitle2: "في جيب المشترك والمدير 24/7",
    wizHeading: "استكمال تفعيل حسابك التجريبي",
    wizSubheading: "أدخل بياناتك بالكامل لإنشاء ملف نشاطك الرياضي وتفعيل الرابط المباشر:",
    wizFreeOfferTitle: "تجربة سحابية مجانية شاملة لمدة 14 يوماً",
    wizFreeOfferDesc: "ربط بوابات الدخول الذكية + الكاشير POS + اشتراكات الأعضاء + دعم فني متواصل.",
    wizGymNameLabel: "اسم الجيم / المنشأة الرياضية",
    wizGymOwnerLabel: "اسم المالك للجيم (رباعي)",
    wizGovLabel: "المحافظة في مصر",
    wizAddressLabel: "العنوان بالتفصيل",
    wizPtNameLabel: "اسم الكابتن (رباعي)",
    wizPtSpecialtyLabel: "التخصص التدريبي الرئيسي",
    wizPtLocationLabel: "مقر العمل التدريبي",
    wizAcademyNameLabel: "اسم الأكاديمية أو النادي الرياضي",
    wizAcademyOwnerLabel: "اسم مدير أو مسؤول الأكاديمية",
    wizAcademySportsLabel: "الرياضات المتوفرة بالأكاديمية (اختر ما ينطبق):",
    wizAcademyAddressLabel: "العنوان أو مقر التدريب",
    wizAcademyAgeLabel: "الفئات العمرية المشتركة:",
    wizPhoneLabel: "رقم الهاتف / WhatsApp للتواصل والتفعيل",
    wizEmailLabel: "البريد الإلكتروني (Gmail)",
    wizSubmitBtn: "تأكيد البيانات وتفعيل التجربة المجانية (14 يوماً)",
    wizPrevBtn: "السابق",
    wizNextBtn: "التالي",
    wizSecureNote: "تجربة آمنة • اتصال سحابي مشفر",
    succTitle: "تم استلام طلبك بنجاح!",
    succDesc: "أهلاً بك يا كابتن. تم تسجيل بيانات منشأتك بنجاح لتجهيز العرض التجريبي المخصص:",
    succGymLabel: "المنشأة الرياضية:",
    succOwnerLabel: "المالك / المسؤول:",
    succCapLabel: "السعة التقديرية المستهدفة:",
    succContactLabel: "بيانات الاتصال:",
    succExploreBtn: "استكشاف لوحة التحكم المباشرة",
    succOkBtn: "حسناً، تم",
    appModalTitle: "تحميل تطبيق Tatweer SAS",
    appModalSubtitle: "متاح رسميّاً على نظامي iOS و Android",
    appModalScanHint: "امسح الباركود بكاميرا هاتفك للفتح الفوري",
    appModalIosHint: "متوافق مع جميع أجهزة iPhone بنظام iOS 16 وأحدث",
    appModalDirectBtn: "فتح صفحة التحميل على App Store",
    appModalWebBtn: "تجربة نسخة الويب المباشرة الآن (Web App)",
    appModalSecure: "آمن ومشفّر",
    appModalSize: "حجم خفيف 24 MB",


  },

    nwNavLabel: "ميزات بتوفّر وقتك",
    nwBadge: "اللي كان بيتعمل بإيدك",
    nwTitle: "سيبك من الشيتات والدفاتر… شغلك في مكان واحد",
    nwSubtitle: "الحضور كان في شيت، والحجز في الواتساب، والشيفتات في دفتر، والتجديد بمكالمة. كل ده بقى بيتعمل من مكان واحد، وتشوف كل فرع من موبايلك.",
    nwAcademyTitle: "أكاديمية — أحزمة واختبارات وأوزان",
    nwAcademyDesc: "بدل دفاتر الأحزمة وشيتات الوزن، كل لاعب عنده سجله: في أنهي حزام، واختباره إمتى، ووزنه بيتحرك إزاي، والبطولات اللي بيشارك فيها.",
    nwAcademyChip1: "أحزمة وترقيات",
    nwAcademyChip2: "اختبارات",
    nwAcademyChip3: "متابعة وزن",
    nwCamsTitle: "كاميرات — تبص على فرعك من موبايلك",
    nwCamsDesc: "بدل برنامج لكل فرع وتنقّل بينهم، الكاميرات في نفس الشاشة اللي بتتابع منها شغلك. عايز تطمن على الصالة؟ تبص من موبايلك في ثانية.",
    nwCamsChip1: "بث مباشر",
    nwCamsChip2: "كل الفروع مع بعض",
    nwCamsChip3: "من الموبايل",
    nwBookTitle: "حصص وحجز",
    nwBookDesc: "بدل كل حجز يعدي على واتساب ومكالمات، العضو يشوف الجدول ويحجز مكانه قبل ما يجي. الاستقبال يفضى شوية، ومفيش لخبطة على الباب.",
    nwShiftsTitle: "شيفتات",
    nwShiftsDesc: "بدل دفتر الشيفتات والملاحظات، تعرف مين شغّال دلوقتي وفي أنهي وردية من موبايلك، من غير ما تكلم حد.",
    nwTourTitle: "بطولات",
    nwTourDesc: "بتعمل بطولة؟ سجّل الفرق، وطلّع الجدول والنتايج والترتيب من غير شيت إكسل ولا جمع أرقام بإيدك.",
    nwRolesTitle: "صلاحيات وأدوار",
    nwRolesDesc: "كل واحد يشوف اللي يخصه بس، وانت اللي بتحدد مين يوصل لإيه. ولو حصلت حاجة، تعرف مين عملها وامتى.",
    nwExTitle: "مكتبة تمارين بالفيديو",
    nwExDesc: "بدل ما كل عضو يسأل الكابتن عن كل تمرين، يشوف فيديو الشرح من موبايله ويعمله صح لوحده.",
    nwInboxTitle: "صندوق رسايل العضو",
    nwInboxDesc: "بدل ما التذكيرات ورسايل العضو تتوه في الواتساب، العضو يلاقي كل حاجة في مكان واحد على موبايله.",
    nwBranchTitle: "أقرب فرع",
    nwBranchDesc: "بدل ما تسأله انت فين، العضو يشوف أقرب فرع ليه على الخريطة ويختار اللي يناسبه.",
    nwFreezeTitle: "فك تجميد الاشتراك",
    nwFreezeDesc: "بدل ما العضو يستنى موافقة على فك التجميد، يطلبه من موبايله، وانت توافق بضغطة والاشتراك يرجع يعدّ.",
    nwStripText: "من غير تنزيل ولا إعداد — كل ده شغّال عندك من أول يوم.",
    nwStripCta: "شوف الباقات",
  en: {
    tagline: "Intelligent Gym & Fitness OS",
    navFeatures: "Core Modules",
    navPillars: "Pillars",
    navCalculator: "ROI Calculator",
    navPricing: "Pricing Plans",
    navReviews: "Case Studies",
    navFaq: "FAQ",
    btnGetStarted: "Request Demo",
    heroBadge: "⚡ The Next-Gen Cloud Platform for Modern Gyms & Fitness Clubs",
    heroTitlePart1: "Run Your Fitness Center Smartly",
    heroTitleHighlight: "From Memberships to Access Gates",
    heroTitlePart2: "",
    heroSubtitle: "An end-to-end gym operating system fusing member management, automated turnstile access control, PT & class scheduling, POS billing, and real-time revenue analytics.",
    heroPrimaryCta: "Start Free Trial (14 Days)",
    heroSecondaryCta: "Watch Live Interactive Demo",
    trustNoCredit: "QR check-in gate with an attendance log",
    trustInstantSetup: "Compliant E-Invoicing & VAT",
    trustSocCompliant: "Dedicated iOS & Android Mobile Apps",
    liveEngineActive: "Access Gates Online & Synced",
    cardMetric1Title: "Members Inside Gym Now",
    cardMetric2Title: "Today's Memberships & POS Sales",
    cardMetric2Val: "14,850 EGP",
    cardMetric3Title: "Personal Training (PT) Sessions",
    chartTitle: "Real-Time Gym Density & Peak Hours",
    chartSubtitle: "Live foot-traffic distribution across operating hours to prevent overcrowding",
    chartManualLabel: "Yesterday's Traffic",
    feedTitle: "Live Access Control Feed",
    feedNow: "DEMO",
    feed1Text: "Member - QR check-in",
    feed2Text: "Sarah Al-Ali - Renewed 6-Month Fitness Plan",
    feed3Text: "CrossFit Studio - Capacity Reached (25/25 Members)",
    feedStatusLabel: "Electronic Gates Status",
    feedStatusVal: "Ready to connect",
    trustedByTitle: "Built for fitness clubs, CrossFit boxes and studios",
    featuresSectionBadge: "Core Modules",
    featuresSectionTitle: "Everything You Need to Run a World-Class Fitness Facility",
    featuresSectionSubtitle: "Purpose-built to manage the full member lifecycle, enforce gate compliance, and scale club revenue.",
    f1Title: "Member Profiles & Subscriptions",
    f1Desc: "Instant onboarding, emergency contacts, InBody metrics history, flexible tiers, and automated membership freezing rules.",
    f2Title: "Smart Turnstile & Access Control",
    f2Desc: "QR scanning from the app or a reader wired to the console, with automatic membership validation that blocks unpaid entry.",
    f3Title: "Class Scheduling & PT Management",
    f3Desc: "Book CrossFit, Yoga & Spinning classes, manage room capacities, waitlists, track PT sessions, and compute trainer commissions.",
    f4Title: "POS & Financial Billing",
    f4Desc: "Supplements, merchandise and shake bar point-of-sale, electronic invoicing, split payments, and equipment depreciation tracking.",
    f5Title: "Retention Analytics & Live Reports",
    f5Desc: "Member retention and churn rates, peak hour heatmaps, trainer revenue breakdowns, and comprehensive P&L statements.",
    f6Title: "Member & Trainer Mobile App",
    f6Desc: "Digital QR gate pass, instant class booking, workout logging, InBody progress charts, and direct coach messaging.",
    calcBadge: "Calculate Your Gym's ROI",
    calcTitle: "How Much Will Your Gym Save & Earn with Tatweer SAS?",
    calcSubtitle: "Adjust active member count and monthly dues to reveal revenue gains from automated turnstiles and retention.",
    calcTeamLabel: "Active Gym Members:",
    calcSalaryLabel: "Average Monthly Membership (EGP):",
    calcNote: "A rough estimate calculated from the inputs above; real results vary by club.",
    calcResultHoursLabel: "Administrative Hours Saved Monthly",
    calcResultHoursSub: "Front desk time freed from manual registration & checks",
    calcResultMoneyLabel: "Estimated Monthly Revenue Uplift",
    calcResultMoneySub: "From eliminated leakage, higher renewals & POS retail",
    calcCta: "Get a Tailored Club Consultation",
    pricingBadge: "Transparent Pricing",
    pricingTitle: "Choose the Perfect Plan for Your Fitness Center",
    pricingSubtitle: "All plans include 24/7 technical support, regular updates, and hardware turnstile integration.",
    billingMonthly: "Monthly Billing",
    billingAnnual: "Annual Billing",
    billingDiscount: "Save 20%",
    perMonth: "/ month",
    planStarterName: "Boutique & Studio",
    planStarterDesc: "Tailored for martial arts studios, CrossFit boxes, and boutique fitness centers with 1 location.",
    planStarterBtn: "Start 14-Day Free Trial",
    p1Feat1: "Up to 300 active members",
    p1Feat2: "1 QR check-in gate",
    p1Feat3: "Subscription management & Freeze rules",
    p1Feat4: "Standard electronic invoicing & reports",
    planProBadge: "Most Popular For Clubs",
    planProName: "Professional Gym (Pro)",
    planProDesc: "The ultimate solution for full-service gyms featuring group classes, PT, and retail POS.",
    planProBtn: "Claim Free Trial & Subscribe",
    p2Feat1: "Up to 1,500 active members",
    p2Feat2: "Unlimited Turnstiles & Access Points",
    p2Feat3: "Full POS for supplements, bar & gear",
    p2Feat4: "Group class scheduling & Trainer commissions",
    p2Feat5: "Native iOS & Android Member & Coach App",
    planEnterpriseName: "Multi-Branch & Enterprise",
    planEnterpriseDesc: "Bespoke deployment for multi-location fitness chains and mega sports complexes.",
    planEnterpriseBtn: "Speak With Our Enterprise Team",
    p3Feat1: "Unlimited branches & members",
    p3Feat2: "Custom White-Label Mobile App with your branding",
    p3Feat3: "Asset maintenance & equipment depreciation",
    p3Feat4: "Custom ERP & Accounting system sync",
    p3Feat5: "Dedicated account director & on-site staff training",
    testimonialsBadge: "Gym Owner Success Stories",
    testimonialsTitle: "First deployments, then real stories",
    testimonialsSubtitle: "The platform is in its first deployments. Real customer stories go here after the first live installs, instead of numbers we cannot prove.",
    test1Quote: "The platform is in its first deployments. Real customer stories go here after the first live installs, instead of quotes we cannot prove.",
    test1Author: "Tatweer SAS team",
    test1Role: "Company statement",
    test2Quote: "The platform is in its first deployments. Real customer stories go here after the first live installs, instead of quotes we cannot prove.",
    test2Author: "Tatweer SAS team",
    test2Role: "Company statement",
    test3Quote: "The platform is in its first deployments. Real customer stories go here after the first live installs, instead of quotes we cannot prove.",
    test3Author: "Tatweer SAS team",
    test3Role: "Company statement",
    faqBadge: "Frequently Asked Questions",
    faqTitle: "Everything You Need to Know About Tatweer SAS",
    faqSubtitle: "Our fitness tech engineers are on standby to help configure your gym hardware and software.",
    q1: "What types of turnstiles and hardware access controllers are supported?",
    a1: "Tatweer SAS works with a QR reader connected to the console or with the app camera. Every scan is written to the attendance log, and expired or suspended memberships are refused automatically. Direct integration with turnstile hardware or fingerprint readers is added at installation.",
    q2: "How does membership freezing (Freeze rules) work?",
    a2: "You can configure exact freeze policies per tier (max frozen days, allowable occurrences, and optional freeze fees). When a member freezes, their turnstile gate access is instantly suspended until unfreezing.",
    q3: "Does the system support electronic invoicing and local tax compliance?",
    a3: "Tatweer SAS issues a numbered internal receipt for every payment, printable and shareable on WhatsApp. Certified e-invoicing with the Egyptian Tax Authority is not integrated yet.",
    q4: "Is there a dedicated mobile app for gym members and personal trainers?",
    a4: "Yes, native iOS and Android apps allow members to scan digital QR passes at turnstiles, book group classes, view InBody history, and pay dues with Apple Pay or credit cards.",
    ctaTitle: "Ready to Revolutionize Your Fitness Center Operations?",
    ctaSubtitle: "Launch your 14-day free trial today or schedule an interactive live demo with our gym automation specialists.",
    ctaInputPlaceholder: "Enter your work email or gym phone...",
    ctaSubmit: "Request Free Live Demo",
    ctaPrivacy: "We will arrange a personalized 1-on-1 Zoom walkthrough tailored to your gym size.",
    footerBio: "The leading cloud-based operating system for modern gyms, fitness centers, smart turnstile access control, and sports retail.",
    footerCol1Title: "Core Modules",
    fLinkFeatures: "Member Management",
    fLinkAutomations: "Smart Access Control",
    fLinkCalculator: "Class & PT Scheduling",
    fLinkPricing: "POS & Billing",
    footerCol2Title: "Resources & Hardware",
    fLinkDocs: "Turnstile Setup Guide",
    fLinkCommunity: "Gym Management Academy",
    fLinkBlog: "Fitness Business Blog",
    fLinkStatus: "Cloud Cluster Status",
    footerCol3Title: "Company & Legal",
    fLinkAbout: "About Tatweer SAS",
    fLinkPrivacy: "Privacy Policy",
    fLinkTerms: "Terms of Service",
    fLinkSecurity: "Security & Compliance",
    footerCopy: "© 2026 Tatweer SAS Systems Inc. All rights reserved.",
    footerCrafted: "Engineered with passion for the global fitness and sports industry",
    modalTitle: "Tatweer SAS Management System Live Tour",
    modalVideoTitle: "A Guided Walkthrough of Gym Operations & Turnstiles (3 mins)",
    modalVideoDesc: "Experience automated member onboarding, QR gate access verification, and group class bookings in real-time.",
    toastSuccessTitle: "Request Received!",
    toastSuccessDesc: "Our gym technology specialist will contact you shortly to schedule your demo.",
    navLogin: "Sign In",
    mobileSwitchLang: "Switch Language",
    heroNewBadge: "NEW",
    heroPillText: "Tatweer SAS App is now available on iOS and Android",
    heroExploreApps: "Explore Mobile Apps",
    metricCapacity: "68% Capacity",
    metricMembersCount: "85 Members",
    metricScheduled: "42 Scheduled",
    metricDone: "36 Completed",
    metricToday: "Today",
    feedTime1: "12s ago • Gate 01",
    feedTime2: "1m ago • Online",
    feedTime3: "4m ago • Coach Youssef",
    pillarsBadge: "Architecture & Engine",
    pillarsTitle: "Three Core Pillars Powering Your Gym's Growth",
    pillar1Title: "1. Daily & Turnstile Operations",
    pillar1Desc: "Smart turnstile gate access control, live peak-hour density monitoring, and chaos-free studio room management.",
    pillar2Title: "2. Financial & Membership Engine",
    pillar2Desc: "Flexible recurring plans, automated freeze rules, compliant tax e-invoicing, supplement POS retail, and asset depreciation.",
    pillar3Title: "3. Member & Coach Experience",
    pillar3Desc: "Smart mobile app for CrossFit & class bookings, InBody biometrics tracking, personal training sessions, and automated trainer payouts.",
    appsBadge: "Native Mobile Applications",
    appsSectionTitle: "Complete Mobile Ecosystem for Members and Management",
    appsSectionSubtitle: "Ultra-smooth mobile interfaces crafted specifically for iPhone and Android with real-time cloud synchronization.",
    appsSubtitle: "Fast, smooth iPhone and Android apps with QR check-in, workout tracking and payments.",
    succWaBtn: "Instant WhatsApp Chat to Launch Demo Now",

    appMemberBadge: "Member & Athlete App",
    appMemberQrLive: "Dynamic 30s QR",
    appMemberTitle: "Member App: Barcode Entry, Workout Logs & Meal Tracking",
    appMemberDesc: "A modern athlete experience providing a dynamic 30-second rotating QR pass to eliminate membership pass sharing, daily workout routines, water & macro counters, and InBody analytics.",
    appMemberF1: "Smart Turnstiles with Dynamic QR",
    appMemberF2: "Workout Interval Rest Timer",
    appMemberF3: "Calories, Macros & Water Tracker",
    appMemberF4: "Online Freeze & Instant Renewals",
    appMemberCta: "Preview Member App Interface",
    appAdminBadge: "Management & Coach App",
    appAdminFullControl: "Full Control Suite",
    appAdminTitle: "Manager App: Real-Time Gym Capacity & POS in Your Pocket",
    appAdminDesc: "Empowers club owners and coaches to monitor real-time occupancy, approve renewals, register new members, review weekly check-ins, and broadcast push notifications.",
    appAdminF1: "Live Turnstile & Gate Occupancy",
    appAdminF2: "Real-time Revenue & Retail POS Sales",
    appAdminF3: "Trainee Check-in Progress Reviews",
    appAdminF4: "Broadcast Push Notifications",
    appAdminCta: "Preview Manager Dashboard",
    appAdminSync: "Instant Cloud Sync",
    appDownloadAndroidBtn: "Download Tatweer SAS for Android",
    appDownloadiOSBtn: "Download Member App for iOS",
    pgBadge: "Payment gateways • Integration added on contract",
    pgTitlePart1: "Record every payment",
    pgTitlePart2: "and issue it a numbered receipt",
    pgSubtitle: "Every payment is recorded in Tatweer SAS with a numbered receipt you can print or share on WhatsApp. Automatic integration with local gateways (Paymob, Fawry, InstaPay, wallets) is not live today and is added when you contract with the gateway.",
    pgPaymobTitle: "Paymob Gateway",
    pgPaymobRegion: "Egypt & Middle East",
    pgPaymobDesc: "Paymob payments are recorded in the system as a payment method (Visa / MasterCard / Meeza / wallets) with a receipt per payment. Automatic Paymob integration is not live yet.",
    pgPaymobStatus: "Payment recorded + numbered receipt",
    pgFawryTitle: "Fawry Pay",
    pgFawryOutlets: "300,000+ Outlets",
    pgFawryDesc: "Fawry payments are recorded in the system as a payment method with a receipt. Automatic payment-code generation and webhook notifications are not live yet.",
    pgFawryStatus: "Payment recorded + receipt",
    pgInstapayTitle: "InstaPay Egypt",
    pgInstapayBadge: "Central Bank of Egypt",
    pgInstapayDesc: "InstaPay transfers are recorded in the system and can be linked to the member's payment. Automatic bank reconciliation is not live yet.",
    pgInstapayStatus: "Transfer recorded and linked to the payment",
    pgAppleTitle: "Apple Pay & Wallets",
    pgAppleBadge: "Mobile In-App",
    pgAppleDesc: "Mobile-wallet payments (Vodafone Cash and similar) are recorded in the system as a payment method with a receipt. In-app Apple Pay is not live yet.",
    pgAppleStatus: "Receipt you can print and share",
    pgChannelsTitle: "Payment gateways Tatweer SAS can connect to",
    pgFeature1: "Every payment recorded with a numbered receipt",
    pgFeature2: "Shift close and drawer reconciliation in the same system",
    pgFeature3: "Automated WhatsApp Payment Confirmations",
    pgFeature4: "Full Tax Invoicing & Regulatory Compliance",
    appsMainTitle1: "Your Entire Fitness Ecosystem",
    appsMainTitle2: "In Member & Manager Pockets 24/7",
    wizHeading: "Complete Your 14-Day Free Trial",
    wizSubheading: "Enter your facility details to generate your customized trial environment:",
    wizFreeOfferTitle: "14-Day Full-Featured Cloud Trial",
    wizFreeOfferDesc: "Smart turnstiles + POS & Cashier + Member & Coach Mobile App completely free.",
    wizGymNameLabel: "Gym / Sports Facility Name",
    wizGymOwnerLabel: "Owner / Manager Full Name",
    wizGovLabel: "Governorate / Region",
    wizAddressLabel: "Detailed Address",
    wizPtNameLabel: "Coach Full Name",
    wizPtSpecialtyLabel: "Main Training Specialty",
    wizPtLocationLabel: "Training Location",
    wizAcademyNameLabel: "Academy or Sports Club Name",
    wizAcademyOwnerLabel: "Academy Director Name",
    wizAcademySportsLabel: "Available Sports:",
    wizAcademyAddressLabel: "Facility Address",
    wizAcademyAgeLabel: "Age Groups:",
    wizPhoneLabel: "Phone / WhatsApp Contact",
    wizEmailLabel: "Official Email (Gmail)",
    wizSubmitBtn: "Confirm Details & Activate 14-Day Free Trial",
    wizPrevBtn: "Previous",
    wizNextBtn: "Next",
    wizSecureNote: "Secure • Encrypted Cloud Connection",
    succTitle: "Request Received Successfully!",
    succDesc: "Welcome Coach! Your gym details have been registered to configure your customized demo:",
    succGymLabel: "Facility Name:",
    succOwnerLabel: "Owner / Manager:",
    succCapLabel: "Target Capacity:",
    succContactLabel: "Contact Details:",
    succExploreBtn: "Explore Live Interactive Dashboard",
    succOkBtn: "Got it, Done",
    appModalTitle: "Download Tatweer SAS App",
    appModalSubtitle: "Officially available for iOS & Android",
    appModalScanHint: "Scan the QR code with your phone camera for instant launch",
    appModalIosHint: "Compatible with all iPhone models running iOS 16+",
    appModalDirectBtn: "Open Download Page on App Store",
    appModalWebBtn: "Launch Live Web App Experience",
    appModalSecure: "Secure & encrypted",
    appModalSize: "Lightweight 24 MB",

    nwNavLabel: "Features that save you time",
    nwBadge: "What you were doing by hand",
    nwTitle: "Off the sheets and notebooks. Your day in one place.",
    nwSubtitle: "Attendance was on a sheet, bookings on WhatsApp, shifts in a notebook, renewals by phone call. All of it now happens in one place, and you can check any branch from your phone.",
    nwAcademyTitle: "Academy — belts, tests and weights",
    nwAcademyDesc: "Instead of belt notebooks and weight sheets, every athlete has a record: which belt they hold, when their test is, how their weight is moving, and the tournaments they compete in.",
    nwAcademyChip1: "Belts & gradings",
    nwAcademyChip2: "Tests",
    nwAcademyChip3: "Weight tracking",
    nwCamsTitle: "Cameras — check your floor from your phone",
    nwCamsDesc: "Instead of a separate app for every branch and hopping between them, the cameras sit on the same screen you run your work from. Want to check on the floor? One look from your phone.",
    nwCamsChip1: "Live stream",
    nwCamsChip2: "All branches together",
    nwCamsChip3: "From your phone",
    nwBookTitle: "Classes & booking",
    nwBookDesc: "Instead of every booking running through WhatsApp and phone calls, members see the schedule and reserve their spot before they arrive. The front desk gets quieter, and there's no scramble at the door.",
    nwShiftsTitle: "Shifts",
    nwShiftsDesc: "Instead of the shift notebook, you see who is working now and on which shift from your phone, without calling anyone.",
    nwTourTitle: "Tournaments",
    nwTourDesc: "Running a tournament? Register the teams and pull the schedule, results and standings without a spreadsheet or adding up numbers by hand.",
    nwRolesTitle: "Roles & permissions",
    nwRolesDesc: "Everyone sees only what concerns them, and you decide who reaches what. If something happens, you know who did it and when.",
    nwExTitle: "Video exercise library",
    nwExDesc: "Instead of every member asking the coach about every exercise, they watch the demo from their phone and get the movement right on their own.",
    nwInboxTitle: "Member inbox",
    nwInboxDesc: "Instead of reminders and member messages getting lost in WhatsApp, the member finds everything in one place on their phone.",
    nwBranchTitle: "Nearest branch",
    nwBranchDesc: "Instead of you asking them where they are, members see the nearest branch on the map and pick the one that suits them.",
    nwFreezeTitle: "Unfreeze membership",
    nwFreezeDesc: "Instead of a member waiting on an approval to unfreeze, they request it from their phone, you approve in one tap, and the membership starts counting again.",
    nwStripText: "No download and no setup — this is running for you from day one.",
    nwStripCta: "See plans",
  }
};

// State
let currentLang = 'ar';
let isAnnual = false;

// DOM Elements
const htmlEl = document.documentElement;
const langToggleBtn = document.getElementById('lang-toggle-btn');
const langLabel = document.getElementById('lang-label');
const mobileMenuBtn = document.getElementById('mobile-menu-btn');
const mobileMenu = document.getElementById('mobile-menu');
const btnBillingMonthly = document.getElementById('btn-billing-monthly');
const btnBillingAnnual = document.getElementById('btn-billing-annual');
const planPriceEls = document.querySelectorAll('.plan-price');

// ROI Calculator Elements
const teamSlider = document.getElementById('team-size-slider');
const teamDisplay = document.getElementById('team-size-display');
const salarySlider = document.getElementById('avg-salary-slider');
const salaryDisplay = document.getElementById('avg-salary-display');
const calcHoursVal = document.getElementById('calc-hours-val');
const calcMoneyVal = document.getElementById('calc-money-val');

// Lead Form, Success Modal & Toast
const leadForm = document.getElementById('lead-form');
const toast = document.getElementById('toast');
const toastTitle = document.getElementById('toast-title');
const toastMessage = document.getElementById('toast-message');
const successModal = document.getElementById('success-modal');
const closeSuccessBtn = document.getElementById('close-success-btn');
const okSuccessBtn = document.getElementById('ok-success-btn');
const enterDemoBtn = document.getElementById('enter-demo-btn');
const successUserContact = document.getElementById('success-user-contact');

// Demo Modal
const openDemoBtn = document.getElementById('open-demo-btn');
const closeDemoBtn = document.getElementById('close-demo-btn');
const demoModal = document.getElementById('demo-modal');

// Initialize Icons
function initIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// Language Switching Logic (EN - AR)
function setLanguage(lang) {
  currentLang = lang;
  const isAr = lang === 'ar';
  
  htmlEl.setAttribute('lang', lang);
  htmlEl.setAttribute('dir', isAr ? 'rtl' : 'ltr');
  
  // Set title
  document.title = isAr 
    ? 'Tatweer SAS - نظام إدارة الصالات الرياضية والنوادي الذكي'
    : 'Tatweer SAS - Intelligent Gym & Fitness Operating System';
  
  // Update button abbreviation indicator (EN - AR)
  if (langLabel) {
    if (isAr) {
      langLabel.innerHTML = '<span class="text-[#0245ec] font-extrabold">AR</span><span class="text-slate-300 mx-1">-</span><span class="text-slate-400">EN</span>';
    } else {
      langLabel.innerHTML = '<span class="text-slate-400">AR</span><span class="text-slate-300 mx-1">-</span><span class="text-[#0245ec] font-extrabold">EN</span>';
    }
  }

  const mobTag = document.getElementById('mobile-lang-tag');
  if (mobTag) {
    mobTag.textContent = isAr ? 'AR • عربي' : 'EN • English';
  }
  
  if (isAr) {
    htmlEl.classList.remove('font-en');
    htmlEl.classList.add('font-ar');
  } else {
    htmlEl.classList.remove('font-ar');
    htmlEl.classList.add('font-en');
  }

  // Update text for elements with data-i18n
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (translations[lang] && translations[lang][key]) {
      el.textContent = translations[lang][key];
    }
  });

  // Update placeholders
  document.querySelectorAll('[data-i18n-ph]').forEach(el => {
    const key = el.getAttribute('data-i18n-ph');
    if (translations[lang] && translations[lang][key]) {
      el.setAttribute('placeholder', translations[lang][key]);
    }
  });

  // Recalculate ROI displays with updated localized labels
  updateCalculator();
  updatePricing();
  initIcons();
}

// Gym ROI Calculator Logic
function updateCalculator() {
  const members = parseInt(teamSlider.value, 10);
  const avgDues = parseInt(salarySlider.value, 10);

  // Front desk & admin hours saved per month: ~0.25 hrs per member
  const hoursSaved = Math.round(members * 0.22);
  
  // Financial boost from stopped gate leakage (~8%) + renewal boost (~15%) + POS
  const revenueUplift = Math.round(members * avgDues * 0.22);

  if (currentLang === 'ar') {
    teamDisplay.textContent = `${members.toLocaleString('ar-EG')} عضو`;
    salaryDisplay.textContent = `${avgDues.toLocaleString('ar-EG')} ج.م / شهرياً`;
    calcHoursVal.textContent = `${hoursSaved.toLocaleString('ar-EG')} ساعة`;
    calcMoneyVal.textContent = `${revenueUplift.toLocaleString('ar-EG')} ج.م`;
  } else {
    teamDisplay.textContent = `${members.toLocaleString()} members`;
    salaryDisplay.textContent = `${avgDues.toLocaleString()} EGP / mo`;
    calcHoursVal.textContent = `${hoursSaved.toLocaleString()} hrs`;
    calcMoneyVal.textContent = `${revenueUplift.toLocaleString()} EGP`;
  }
}

// Pricing Toggle Logic
function updatePricing() {
  planPriceEls.forEach(el => {
    const monthly = el.getAttribute('data-monthly');
    const annual = el.getAttribute('data-annual');
    const price = isAnnual ? annual : monthly;
    if (currentLang === 'ar') {
      el.textContent = `${parseInt(price).toLocaleString('ar-EG')} ج.م`;
    } else {
      el.textContent = `${parseInt(price).toLocaleString()} EGP`;
    }
  });

  const periodLabel = isAnnual 
    ? (currentLang === 'ar' ? '/ سنوياً لكل شهر' : '/ mo, billed annually') 
    : (currentLang === 'ar' ? '/ شهرياً' : '/ month');
    
  document.querySelectorAll('.plan-period').forEach(el => {
    el.textContent = periodLabel;
  });
}

// FAQ Accordion Setup
function initFaq() {
  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach(item => {
    const questionBtn = item.querySelector('.faq-question');
    const answer = item.querySelector('.faq-answer');
    const icon = item.querySelector('.faq-icon');

    questionBtn.addEventListener('click', () => {
      const isOpen = !answer.classList.contains('hidden');

      // Close all other FAQs
      faqItems.forEach(otherItem => {
        otherItem.querySelector('.faq-answer').classList.add('hidden');
        const otherIcon = otherItem.querySelector('.faq-icon');
        if (otherIcon) otherIcon.style.transform = 'rotate(0deg)';
      });

      if (!isOpen) {
        answer.classList.remove('hidden');
        if (icon) icon.style.transform = 'rotate(180deg)';
      }
    });
  });
}

// Toast Display Helper
function showToast(title, message) {
  toastTitle.textContent = title;
  toastMessage.textContent = message;
  toast.classList.remove('opacity-0', '-translate-y-10', 'pointer-events-none');
  toast.classList.add('opacity-100', 'translate-y-0');

  setTimeout(() => {
    toast.classList.remove('opacity-100', 'translate-y-0');
    toast.classList.add('opacity-0', '-translate-y-10', 'pointer-events-none');
  }, 4500);
}

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
  // Pure daylight mode
  htmlEl.classList.remove('dark');
  localStorage.removeItem('theme');

  // Language switcher
  langToggleBtn.addEventListener('click', () => {
    const nextLang = currentLang === 'ar' ? 'en' : 'ar';
    setLanguage(nextLang);
  });

  // Mobile menu toggle
  mobileMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    mobileMenu.classList.toggle('hidden');
  });

  document.querySelectorAll('.mobile-nav-link').forEach(link => {
    link.addEventListener('click', () => {
      mobileMenu.classList.add('hidden');
    });
  });

  // Close mobile menu on click outside
  document.addEventListener('click', (e) => {
    if (!mobileMenu.contains(e.target) && !mobileMenuBtn.contains(e.target)) {
      mobileMenu.classList.add('hidden');
    }
  });

  // Close mobile menu on resize to desktop (>= 1024px)
  window.addEventListener('resize', () => {
    if (window.innerWidth >= 1024) {
      mobileMenu.classList.add('hidden');
    }
  });

  // Traditional Segmented Billing switcher
  window.setBillingPeriod = function(annual) {
    isAnnual = annual;
    const btnMonthly = document.getElementById('btn-billing-monthly');
    const btnAnnual = document.getElementById('btn-billing-annual');

    if (btnMonthly && btnAnnual) {
      if (isAnnual) {
        btnAnnual.className = 'segmented-btn px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-xs bg-white text-[#0245ec] flex items-center gap-2 cursor-pointer';
        btnMonthly.className = 'segmented-btn px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all text-slate-600 hover:text-slate-900 cursor-pointer';
      } else {
        btnMonthly.className = 'segmented-btn px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-xs bg-white text-[#0245ec] cursor-pointer';
        btnAnnual.className = 'segmented-btn px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all text-slate-600 hover:text-slate-900 flex items-center gap-2 cursor-pointer';
      }
    }
    updatePricing();
  };

  // ROI Calculator sliders
  teamSlider.addEventListener('input', updateCalculator);
  salarySlider.addEventListener('input', updateCalculator);

  // FAQ accordion
  initFaq();

  // Demo Modal open / close
  openDemoBtn.addEventListener('click', (e) => {
    e.preventDefault();
    demoModal.classList.remove('hidden');
    demoModal.classList.add('flex');
  });

  closeDemoBtn.addEventListener('click', () => {
    demoModal.classList.add('hidden');
    demoModal.classList.remove('flex');
  });

  demoModal.addEventListener('click', (e) => {
    if (e.target === demoModal) {
      demoModal.classList.add('hidden');
      demoModal.classList.remove('flex');
    }
  });

  // Lead form submission with real Backend API Integration (Safe guard if present)
  if (leadForm) {
    leadForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const contactVal = document.getElementById('lead-email')?.value;
      if (contactVal) {
        openOnboardingWizard();
      }
    });
  }

  // Wire all "Start Free Trial" & "Request Demo" buttons across landing page to launch the wizard
  document.querySelectorAll('a[href="#pricing"], a[href="#pricing-plans"], [data-i18n="btnGetStarted"], [data-i18n="heroPrimaryCta"], [data-i18n="planStarterBtn"], [data-i18n="planProBtn"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      // If button text is about demo / trial, open wizard directly
      const text = btn.textContent || '';
      if (text.includes('تجرب') || text.includes('عرض') || text.includes('Trial') || text.includes('Demo') || text.includes('ابدأ')) {
        e.preventDefault();
        openOnboardingWizard();
      }
    });
  });

  // Success Modal close handlers
  const hideSuccessModal = () => {
    if (successModal) {
      successModal.classList.add('hidden');
      successModal.classList.remove('flex');
    }
  };

  if (closeSuccessBtn) closeSuccessBtn.addEventListener('click', hideSuccessModal);
  if (okSuccessBtn) okSuccessBtn.addEventListener('click', hideSuccessModal);
  
  if (enterDemoBtn) {
    enterDemoBtn.addEventListener('click', () => {
      hideSuccessModal();
      window.location.href = '/gym.html';
    });
  }

  if (successModal) {
    successModal.addEventListener('click', (e) => {
      if (e.target === successModal) {
        hideSuccessModal();
      }
    });
  }

  // Initial runs
  updateCalculator();
  updatePricing();
  initIcons();
});

// ========================================================
// MULTI-STEP ONBOARDING WIZARD GLOBAL CONTROLLERS
// ========================================================
let currentWizardStep = 1;
let selectedBusinessType = 'gym';
let currentMembersCount = 50;

function openOnboardingWizard() {
  const modal = document.getElementById('onboarding-modal');
  if (modal) {
    currentWizardStep = 1;
    renderWizardStep();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (window.lucide) lucide.createIcons();
  }
}

function closeOnboardingWizard() {
  const modal = document.getElementById('onboarding-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function selectBusinessType(type) {
  selectedBusinessType = type;

  ['gym', 'pt', 'martial_arts'].forEach(t => {
    const card = document.getElementById('biz-opt-' + t);
    if (!card) return;
    const dot = card.querySelector('.check-dot');
    const indicator = card.querySelector('.check-indicator');
    
    if (t === type) {
      card.className = 'biz-option-card w-full text-right p-4 rounded-2xl border-2 border-blue-600 bg-blue-50/40 shadow-xs transition-all cursor-pointer flex items-center justify-between group';
      if (dot) dot.classList.remove('hidden');
      if (indicator) {
        indicator.className = 'w-5 h-5 rounded-full border-2 border-blue-600 bg-white flex items-center justify-center shrink-0 check-indicator';
      }
    } else {
      card.className = 'biz-option-card w-full text-right p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 transition-all cursor-pointer flex items-center justify-between group';
      if (dot) dot.classList.add('hidden');
      if (indicator) {
        indicator.className = 'w-5 h-5 rounded-full border-2 border-slate-300 bg-white flex items-center justify-center shrink-0 check-indicator';
      }
    }
  });

  updateStep3Fields();
}

function setMembersCount(val) {
  currentMembersCount = Number(val);
  const input = document.getElementById('input-current-mems');
  const slider = document.getElementById('slider-current-mems');
  if (input) input.value = val;
  if (slider) slider.value = Math.min(val, 500);

  // Update preset buttons styling
  document.querySelectorAll('.mem-preset-btn').forEach(btn => {
    btn.className = 'mem-preset-btn py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-xs text-slate-700 transition-all cursor-pointer';
  });
  if (window.event && window.event.target) {
    const target = window.event.target.closest('.mem-preset-btn');
    if (target) {
      target.className = 'mem-preset-btn py-2.5 px-3 rounded-xl border-2 border-slate-900 bg-slate-900 font-bold text-xs text-white transition-all cursor-pointer shadow-xs';
    }
  }

  updateGrowthPrediction();
}

function onMembersInput(val) {
  const num = Math.max(1, Number(val) || 1);
  currentMembersCount = num;
  const slider = document.getElementById('slider-current-mems');
  if (slider) slider.value = Math.min(num, 500);
  updateGrowthPrediction();
}

function onMembersSlider(val) {
  const num = Number(val);
  currentMembersCount = num;
  const input = document.getElementById('input-current-mems');
  if (input) input.value = num;
  updateGrowthPrediction();
}

function updateGrowthPrediction() {
  const current = currentMembersCount;
  // Calculate smart motivating target (3x or 150)
  const target = current <= 20 ? current * 4 : current <= 70 ? Math.round(current * 3) : Math.round(current * 2);

  const goalBadge = document.getElementById('projected-goal-badge');
  const cardCurrent = document.getElementById('stat-card-current');
  const cardTarget = document.getElementById('stat-card-target');

  if (goalBadge) goalBadge.textContent = target;
  if (cardCurrent) cardCurrent.textContent = current;
  if (cardTarget) cardTarget.textContent = target;
}

function renderWizardStep() {
  for (let i = 1; i <= 3; i++) {
    const stepEl = document.getElementById('wizard-step-' + i);
    if (stepEl) {
      if (i === currentWizardStep) {
        stepEl.classList.remove('hidden');
      } else {
        stepEl.classList.add('hidden');
      }
    }

    const tab = document.getElementById('step-tab-indicator-' + i);
    if (tab) {
      if (i === currentWizardStep) {
        tab.className = 'py-2 px-2.5 rounded-xl bg-slate-900 text-white flex items-center justify-center gap-1.5 transition-all text-xs font-bold shadow-xs cursor-pointer';
      } else if (i < currentWizardStep) {
        tab.className = 'py-2 px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center gap-1.5 transition-all text-xs font-semibold cursor-pointer';
      } else {
        tab.className = 'py-2 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center gap-1.5 transition-all text-xs font-medium cursor-pointer';
      }
    }
  }

  const progressBar = document.getElementById('step-progress-bar');
  const btnPrev = document.getElementById('btn-wizard-prev');
  const btnNext = document.getElementById('btn-wizard-next');

  if (currentWizardStep === 1) {
    if (progressBar) progressBar.style.width = '33%';
    if (btnPrev) btnPrev.classList.add('hidden');
    if (btnNext) btnNext.classList.remove('hidden');
  } else if (currentWizardStep === 2) {
    if (progressBar) progressBar.style.width = '66%';
    if (btnPrev) btnPrev.classList.remove('hidden');
    if (btnNext) btnNext.classList.remove('hidden');
    updateGrowthPrediction();
  } else if (currentWizardStep === 3) {
    if (progressBar) progressBar.style.width = '100%';
    if (btnPrev) btnPrev.classList.remove('hidden');
    if (btnNext) btnNext.classList.add('hidden');
    updateStep3Fields();
  }

  if (window.lucide) lucide.createIcons();
}

function goToWizardStep(stepNumber) {
  if (stepNumber >= 1 && stepNumber <= 3) {
    currentWizardStep = stepNumber;
    renderWizardStep();
  }
}

function updateStep3Fields() {
  const gymFields = document.getElementById('fields-for-gym');
  const ptFields = document.getElementById('fields-for-pt');
  const martialFields = document.getElementById('fields-for-martial');
  const heading = document.getElementById('step3-heading');
  const subheading = document.getElementById('step3-subheading');

  if (gymFields) gymFields.classList.add('hidden');
  if (ptFields) ptFields.classList.add('hidden');
  if (martialFields) martialFields.classList.add('hidden');

  if (selectedBusinessType === 'gym') {
    if (gymFields) gymFields.classList.remove('hidden');
    if (heading) heading.textContent = 'بيانات الجيم والمالك (صالة حديد وفيتنس)';
    if (subheading) subheading.textContent = 'أدخل اسم الجيم واسم المالك رباعياً والعنوان بدقة في مصر:';
  } else if (selectedBusinessType === 'pt') {
    if (ptFields) ptFields.classList.remove('hidden');
    if (heading) heading.textContent = 'بيانات الكابتن (مدرب شخصي بريفت)';
    if (subheading) subheading.textContent = 'أدخل اسمك رباعياً وتخصصك التدريبي الرئيسي ونطاق عملك:';
  } else if (selectedBusinessType === 'martial_arts') {
    if (martialFields) martialFields.classList.remove('hidden');
    if (heading) heading.textContent = 'بيانات الأكاديمية والرياضات القتالية';
    if (subheading) subheading.textContent = 'أدخل اسم الأكاديمية ومسؤول النشاط والرياضات المتوفرة لديك:';
  }
}

function nextWizardStep() {
  if (currentWizardStep < 3) {
    currentWizardStep++;
    renderWizardStep();
  }
}

function prevWizardStep() {
  if (currentWizardStep > 1) {
    currentWizardStep--;
    renderWizardStep();
  }
}

async function submitOnboarding(e) {
  e.preventDefault();
  
  const phone = (document.getElementById('reg-phone')?.value || '').trim();
  const email = (document.getElementById('reg-email')?.value || '').trim();

  if (!phone) {
    alert('يرجى إدخال رقم الموبايل (WhatsApp) لتفعيل العرض التجريبي.');
    return;
  }

  let entityName = '';
  let ownerName = '';
  let address = '';
  let governorate = 'القاهرة';
  let sports = [];
  let specialty = '';

  if (selectedBusinessType === 'gym') {
    entityName = (document.getElementById('reg-gym-name')?.value || '').trim() || 'صالة رياضية وفيتنس';
    ownerName = (document.getElementById('reg-gym-owner')?.value || '').trim();
    governorate = document.getElementById('reg-gym-gov')?.value || 'القاهرة';
    address = (document.getElementById('reg-gym-address')?.value || '').trim();
  } else if (selectedBusinessType === 'pt') {
    ownerName = (document.getElementById('reg-pt-name')?.value || '').trim();
    entityName = ownerName ? `كابتن ${ownerName} (تدريب شخصي)` : 'كابتن تدريب شخصي بريفت';
    specialty = document.getElementById('reg-pt-specialty')?.value || '';
    address = (document.getElementById('reg-pt-location')?.value || '').trim();
  } else if (selectedBusinessType === 'martial_arts') {
    entityName = (document.getElementById('reg-academy-name')?.value || '').trim() || 'أكاديمية فنون قتالية';
    ownerName = (document.getElementById('reg-academy-owner')?.value || '').trim();
    address = (document.getElementById('reg-academy-address')?.value || '').trim();
    
    document.querySelectorAll('#sports-pills-container input[type="checkbox"]:checked').forEach(cb => {
      sports.push(cb.value);
    });
  }

  const targetMembers = currentMembersCount <= 20 ? currentMembersCount * 4 : currentMembersCount <= 70 ? Math.round(currentMembersCount * 3) : Math.round(currentMembersCount * 2);

  const payload = {
    businessType: selectedBusinessType,
    businessTypeLabel: selectedBusinessType === 'pt' ? 'مدرب شخصي (Private Coach)' : selectedBusinessType === 'martial_arts' ? 'أكاديمية فنون قتالية ورياضات' : 'جيم وصالة حديد وفيتنس',
    gymName: entityName,
    ownerName: ownerName,
    governorate: governorate,
    address: address,
    phone: phone,
    email: email,
    contact: phone,
    currentMembers: currentMembersCount,
    targetMembers: targetMembers,
    sports: sports.join(' • '),
    specialty: specialty,
    trialDays: 14
  };

  let leadSaved = false;
  try {
    localStorage.setItem('tatweer_last_lead', JSON.stringify(payload));
    const res = await fetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok || result.success === false) {
      throw new Error(result.message || ('HTTP ' + res.status));
    }
    const leadData = result.data || result.lead || { ...payload, id: 'lead-' + Date.now(), createdAt: new Date().toISOString() };
    leadSaved = true;

    // Real-time zero-latency broadcast to any open Admin tabs
    try {
      const reg = JSON.parse(localStorage.getItem('tatweer_leads_registry') || '[]');
      const filtered = reg.filter(item => item.id !== leadData.id && item.phone !== leadData.phone);
      filtered.unshift(leadData);
      localStorage.setItem('tatweer_leads_registry', JSON.stringify(filtered));
      localStorage.setItem('tatweer_lead_timestamp', Date.now().toString());

      if (window.BroadcastChannel) {
        const bc = new BroadcastChannel('tatweer_leads_channel');
        bc.postMessage({ type: 'NEW_LEAD', lead: leadData });
      }
    } catch(e) {}
    
    let cleanPhone = phone.replace(/[^0-9]/g, '');
    if (cleanPhone.startsWith('01')) cleanPhone = '2' + cleanPhone;
    const waGreeting = ownerName ? `كابتن ${ownerName}` : 'كابتن';
    const waText = encodeURIComponent(`مرحباً ${waGreeting}، نرحب بك في منصة Tatweer SAS لإدارة (${entityName}). تم استلام طلبك لتفعيل النسخة التجريبية بطاقة استيعابية مستهدفة تصل إلى ${targetMembers} عضواً.`);
    const waUrl = result.lead?.waLink || `https://wa.me/${cleanPhone}?text=${waText}`;

    // Update success modal elements
    const succGym = document.getElementById('success-gym-name');
    const succOwner = document.getElementById('success-owner-name');
    const succContact = document.getElementById('success-user-contact');
    const succGoal = document.getElementById('success-goal-badge');
    const succWaBtn = document.getElementById('success-wa-btn');

    if (succGym) succGym.textContent = entityName;
    if (succOwner) succOwner.textContent = ownerName || 'كابتن النشاط';
    if (succContact) succContact.textContent = `${phone} ${email ? '• ' + email : ''}`;
    if (succGoal) succGoal.textContent = `${targetMembers} عضواً نشطاً خلال 90 يوماً`;
    if (succWaBtn) succWaBtn.href = waUrl;

  } catch (err) {
    console.error('Error submitting lead:', err);
  }

  if (!leadSaved) {
    closeOnboardingWizard();
    showToast('تعذر إرسال الطلب', 'حصلت مشكلة أثناء إرسال الطلب ولم يتم تسجيله. جرّب تاني، أو كلمنا على واتساب.');
    return;
  }

  closeOnboardingWizard();
  const successModal = document.getElementById('success-modal');
  if (successModal) {
    successModal.classList.remove('hidden');
    successModal.classList.add('flex');
    if (window.lucide) lucide.createIcons();
  }

  showToast('تم تسجيل طلبك بنجاح!', `أهلاً بك يا ${ownerName ? 'كابتن ' + ownerName : ''}. تم إعداد بيانات العرض التجريبي.`);
}

// ========================================================
// App Download Modal Controller (iOS & Android)
// ========================================================
function openAppModal(platform = 'ios') {
  const modal = document.getElementById('app-download-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  switchAppModalTab(platform);
  if (window.lucide) lucide.createIcons();
}

function closeAppModal() {
  const modal = document.getElementById('app-download-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function switchAppModalTab(platform) {
  const tabIos = document.getElementById('modal-tab-ios');
  const tabAndroid = document.getElementById('modal-tab-android');
  const hint = document.getElementById('modal-platform-hint');
  const btnLabel = document.getElementById('modal-btn-label');
  const directLink = document.getElementById('modal-direct-download');

  if (platform === 'ios') {
    if (tabIos) {
      tabIos.className = 'flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-white text-slate-900 shadow-xs transition-all cursor-pointer';
    }
    if (tabAndroid) {
      tabAndroid.className = 'flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-600 hover:text-slate-900 transition-all cursor-pointer';
    }
    if (hint) hint.textContent = 'متوافق مع جميع هواتف iPhone - افتحه وأضفه للشاشة الرئيسية';
    if (btnLabel) btnLabel.textContent = 'تشغيل تطبيق الأعضاء المباشر (iPhone)';
    if (directLink) {
      directLink.href = '/app/';
      directLink.removeAttribute('download');
      directLink.onclick = null;
    }
  } else {
    if (tabAndroid) {
      tabAndroid.className = 'flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-white text-slate-900 shadow-xs transition-all cursor-pointer';
    }
    if (tabIos) {
      tabIos.className = 'flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-600 hover:text-slate-900 transition-all cursor-pointer';
    }
    if (hint) hint.textContent = 'متوافق مع جميع هواتف Android بنظام 8.0 وأحدث';
    if (btnLabel) btnLabel.textContent = 'تحميل تطبيق المنظومة الكامل (TatweerGym-App.apk)';
    if (directLink) {
      directLink.href = '/downloads/TatweerGym-App.apk';
      directLink.setAttribute('download', 'TatweerGym-App.apk');
      directLink.onclick = (e) => handleApkDownload(e, 'TatweerGym-App.apk', 'Android App');
    }
  }
}

// Handler for direct APK download clicks from badges
function handleApkDownload(event, fileName = 'TatweerGym-App.apk', sourceName = 'Android') {
  if (typeof showToast === 'function') {
    showToast(
      'بدء تحميل التطبيق بصيغة APK 📱',
      `جاري الآن تنزيل حزمة التطبيق (${fileName}) إلى جهازك مباشرة. يمكنك تثبيته فور اكتمال التنزيل.`
    );
  }
}

/* Live access-control feed: shows the real check-in log when there is one,
   and leaves the rows above (labelled "demo") when there is not. */
(function () {
  var list = document.getElementById('live-feed-list');
  if (!list) return;
  var isAr = (document.documentElement.lang || 'ar').toLowerCase().indexOf('ar') === 0;
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ago(iso) {
    var t = Date.parse(iso || '');
    if (!t) return '';
    var s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 60) return isAr ? 'قبل ' + s + ' ثانية' : s + 's ago';
    var m = Math.round(s / 60);
    if (m < 60) return isAr ? 'قبل ' + m + ' دقيقة' : m + 'm ago';
    var h = Math.round(m / 60);
    if (h < 24) return isAr ? 'قبل ' + h + ' ساعة' : h + 'h ago';
    return isAr ? 'قبل ' + Math.round(h / 24) + ' يوم' : Math.round(h / 24) + 'd ago';
  }
  fetch('/api/public/activity', { headers: { Accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      var rows = (d && d.data) || [];
      if (!rows.length) return;
      list.innerHTML = rows.slice(0, 3).map(function (r) {
        var ok = r.allowed !== false;
        var color = ok ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700';
        var label = ok ? (isAr ? 'دخول عبر QR Code' : 'QR check-in') : (isAr ? 'دخول مرفوض' : 'Access denied');
        var meta = ago(r.at) + (r.gate ? ' • ' + esc(r.gate) : '');
        return '<div class="p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-xs flex items-start gap-2.5">' +
          '<div class="w-6 h-6 rounded-md ' + color + ' flex items-center justify-center shrink-0 mt-0.5">' +
          '<i data-lucide="' + (ok ? 'check' : 'x') + '" class="w-3.5 h-3.5"></i></div>' +
          '<div class="text-xs"><p class="font-bold text-slate-800">' + esc(r.name) + ' - ' + label + '</p>' +
          '<span class="text-[10px] text-slate-400">' + meta + '</span></div></div>';
      }).join('');
      if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
    })
    .catch(function () {});
})();
