import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../../theme/app_theme.dart';
import '../../../services/local_cache_service.dart';
import '../exercise_library_screen.dart';

class WorkoutsTab extends StatefulWidget {
  final VoidCallback? onRequestInbody;

  const WorkoutsTab({super.key, this.onRequestInbody});

  @override
  State<WorkoutsTab> createState() => _WorkoutsTabState();
}

class _WorkoutsTabState extends State<WorkoutsTab> {
  // 1. OFFLINE-FIRST & CONNECTIVITY STATE
  bool _isOffline = false;
  int _pendingSyncCount = 0;

  // 2. EQUIPMENT-AWARE GENERATOR STATE
  List<String> _selectedEquipment = ['dumbbells', 'barbell', 'bench', 'cables'];

  // 3. REALISTIC PROGRESSION & VOLUME LOAD STATE
  int _totalVolumeLoadKg = 5240; // Total kg lifted today
  final Map<String, int> _oneRepMax = {
    'بنش بريس': 110,
    'سكوات بار حر': 140,
    'ديدليفت': 160,
  };

  // 4. WEARABLE & AUTOMATED TRACKING STATE
  bool _isWearableSynced = true;
  int _wearableSteps = 8420;
  int _wearableHeartRate = 128;
  int _wearableCalories = 540;

  // InBody stats
  double _weight = 74.5;
  int _height = 178;
  int _age = 26;
  double _bodyFat = 14.8;
  double _muscleMass = 38.2;
  int _bmr = 1750;

  // Base workouts repository with equipment tags
  final List<Map<String, dynamic>> _masterWorkouts = [
    {
      'title': 'بنش بريس بار حر (Barbell Bench Press)',
      'subtitle': '4 مجموعات × 10 تكرارات',
      'muscle': 'صدر أوسط',
      'equipment': 'barbell',
      'weightKg': 75,
      'reps': 10,
      'sets': 4,
      'done': true,
    },
    {
      'title': 'تجميع دمبلز مائل عالي (Incline Dumbbell Press)',
      'subtitle': '3 مجموعات × 12 تكرار',
      'muscle': 'صدر علوي',
      'equipment': 'dumbbells',
      'weightKg': 28,
      'reps': 12,
      'sets': 3,
      'done': true,
    },
    {
      'title': 'تفتيح كابل متقاطع (Cable Crossover Flyes)',
      'subtitle': '3 مجموعات × 15 تكرار',
      'muscle': 'عزل الصدر',
      'equipment': 'cables',
      'weightKg': 20,
      'reps': 15,
      'sets': 3,
      'done': false,
    },
    {
      'title': 'ترايسبس ضغط كابل بالحبل (Rope Pushdown)',
      'subtitle': '4 مجموعات × 12 تكرار',
      'muscle': 'ترايسبس',
      'equipment': 'cables',
      'weightKg': 25,
      'reps': 12,
      'sets': 4,
      'done': false,
    },
    {
      'title': 'ترايسبس دمبل خلف الرأس (Overhead Dumbbell Ext)',
      'subtitle': '3 مجموعات × 12 تكرار',
      'muscle': 'ترايسبس رأس طويلة',
      'equipment': 'dumbbells',
      'weightKg': 22,
      'reps': 12,
      'sets': 3,
      'done': false,
    },
    {
      'title': 'تمارين الضغط بوزن الجسم (Push-ups Variations)',
      'subtitle': '3 مجموعات حتى الفشل العضلي',
      'muscle': 'صدر وقوة عامة',
      'equipment': 'bodyweight',
      'weightKg': 0,
      'reps': 20,
      'sets': 3,
      'done': false,
    },
    {
      'title': 'حبال المقاومة للكتف الجانبي (Band Lateral Raises)',
      'subtitle': '4 مجموعات × 15 تكرار',
      'muscle': 'أكتاف',
      'equipment': 'bands',
      'weightKg': 10,
      'reps': 15,
      'sets': 4,
      'done': false,
    },
  ];

  @override
  void initState() {
    super.initState();
    _loadCachedData();
  }

  Future<void> _loadCachedData() async {
    final eq = await LocalCacheService.getEquipment();
    final vol = await LocalCacheService.getVolumeLoad();
    final wear = await LocalCacheService.getWearableStats();
    final offlineWorkouts = await LocalCacheService.getOfflineWorkouts();

    if (mounted) {
      setState(() {
        _selectedEquipment = eq;
        _totalVolumeLoadKg = vol;
        _wearableSteps = wear['steps'] ?? 8420;
        _wearableHeartRate = wear['heartRate'] ?? 128;
        _wearableCalories = wear['activeCalories'] ?? 540;

        // Apply offline states
        for (var w in _masterWorkouts) {
          if (offlineWorkouts.containsKey(w['title'])) {
            w['done'] = offlineWorkouts[w['title']]['done'] ?? w['done'];
          }
        }
      });
    }
  }

  void _toggleWorkout(Map<String, dynamic> w) async {
    final wasDone = w['done'] as bool;
    final isDone = !wasDone;

    setState(() {
      w['done'] = isDone;
      if (isDone) {
        final added = (w['weightKg'] as int) * (w['reps'] as int) * (w['sets'] as int);
        _totalVolumeLoadKg += (added > 0 ? added : 450);
        if (_isOffline) _pendingSyncCount++;
      }
    });

    await LocalCacheService.saveWorkoutCompletionLocally(w['title'], isDone);
    await LocalCacheService.addVolumeLoad(isDone ? 450 : -450);
  }

  void _showEquipmentSelector() {
    final equipmentOptions = [
      {'key': 'dumbbells', 'name': 'دمبلز حرة', 'icon': LucideIcons.dumbbell},
      {'key': 'barbell', 'name': 'بار وأوزان أولمبية', 'icon': LucideIcons.layers},
      {'key': 'bench', 'name': 'بنش تدريب مستوي/مائل', 'icon': LucideIcons.box},
      {'key': 'cables', 'name': 'محطة كابلات وبكرات', 'icon': LucideIcons.activity},
      {'key': 'bodyweight', 'name': 'وزن الجسم وعقلة', 'icon': LucideIcons.user},
      {'key': 'bands', 'name': 'حبال وأستك مقاومة', 'icon': LucideIcons.repeat},
    ];

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setSheetState) => Container(
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
          ),
          padding: const EdgeInsets.all(22),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Row(
                    children: [
                      Icon(LucideIcons.sliders, color: AppTheme.primary, size: 22),
                      SizedBox(width: 8),
                      Text(
                        'تخصيص التمارين حسب المعدات المتاحة',
                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900),
                      ),
                    ],
                  ),
                  IconButton(
                    icon: const Icon(LucideIcons.x, size: 20),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              const Text(
                'اختر الأدوات المتوفرة أمامك الآن في الجيم أو المنزل، وسيقوم النظام بتوليد جدول تمارين يطابقها حصراً:',
                style: TextStyle(fontSize: 11, color: Color(0xFF64748B), height: 1.4),
              ),
              const SizedBox(height: 16),

              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: equipmentOptions.map((opt) {
                  final k = opt['key'] as String;
                  final isSelected = _selectedEquipment.contains(k);
                  return InkWell(
                    onTap: () {
                      setSheetState(() {
                        if (isSelected) {
                          if (_selectedEquipment.length > 1) _selectedEquipment.remove(k);
                        } else {
                          _selectedEquipment.add(k);
                        }
                      });
                      setState(() {});
                      LocalCacheService.saveEquipment(_selectedEquipment);
                    },
                    borderRadius: BorderRadius.circular(14),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      decoration: BoxDecoration(
                        color: isSelected ? AppTheme.primary : const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: isSelected ? AppTheme.primary : AppTheme.border),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            opt['icon'] as IconData,
                            size: 16,
                            color: isSelected ? Colors.white : const Color(0xFF475569),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            opt['name'] as String,
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.bold,
                              color: isSelected ? Colors.white : AppTheme.textPrimary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                }).toList(),
              ),

              const SizedBox(height: 20),
              ElevatedButton(
                onPressed: () => Navigator.pop(ctx),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.primary,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                ),
                child: const Text('تطبيق وتوليد جدول التمارين المخصص', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _showSmartScanSheet() {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        padding: const EdgeInsets.all(22),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 50,
              height: 50,
              decoration: BoxDecoration(
                color: Colors.blue.shade50,
                shape: BoxShape.circle,
              ),
              child: const Icon(LucideIcons.scanLine, color: AppTheme.primary, size: 26),
            ),
            const SizedBox(height: 12),
            const Text(
              'المسح الضوئي الذكي لمعدات الجيم (QR Scanner)',
              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 6),
            const Text(
              'وجه الكاميرا نحو الباركود الملصق على جهاز التمرين في الصالة للتعرف عليه وتسجيل جلستك وشرح التكنيك تلقائياً.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 11, color: Color(0xFF64748B), height: 1.4),
            ),
            const SizedBox(height: 18),
            Container(
              height: 140,
              width: double.infinity,
              decoration: BoxDecoration(
                color: const Color(0xFF0F172A),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Stack(
                children: [
                  Center(
                    child: Container(
                      width: 90,
                      height: 90,
                      decoration: BoxDecoration(
                        border: Border.all(color: AppTheme.accentLime, width: 2),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: const Center(
                        child: Icon(LucideIcons.camera, color: Colors.white54, size: 28),
                      ),
                    ),
                  ),
                  Positioned(
                    bottom: 10,
                    left: 0,
                    right: 0,
                    child: Text(
                      'جاري البحث عن باركود الجهاز...',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 10, color: Colors.white.withValues(alpha: 0.7)),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: () {
                Navigator.pop(ctx);
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('تم التعرف على الجهاز بنجاح: "جهاز سحب كابل عالي Lat Pulldown" وتم إدراجه بجدولك!'),
                    backgroundColor: AppTheme.success,
                  ),
                );
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.primary,
                minimumSize: const Size(double.infinity, 44),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
              child: const Text('محاكاة مسح جهاز الصالة', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    // Filter master workouts based on user selected equipment
    final availableWorkouts = _masterWorkouts.where((w) {
      final eq = w['equipment'] as String;
      return _selectedEquipment.contains(eq) || eq == 'bodyweight';
    }).toList();

    final completedCount = availableWorkouts.where((w) => w['done'] == true).length;
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return SingleChildScrollView(
      physics: const BouncingScrollPhysics(),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: EdgeInsets.only(
        left: 16,
        right: 16,
        top: 14,
        bottom: bottomInset + 110,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // 1. OFFLINE-FIRST STATUS BANNER
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: _isOffline ? const Color(0xFFFFFBEB) : const Color(0xFFECFDF5),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: _isOffline ? const Color(0xFFFDE68A) : const Color(0xFFA7F3D0),
              ),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Row(
                    children: [
                      Container(
                        width: 8,
                        height: 8,
                        decoration: BoxDecoration(
                          color: _isOffline ? Colors.amber.shade700 : const Color(0xFF047857),
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _isOffline
                              ? (_pendingSyncCount > 0
                                  ? 'وضع أوفلاين ($_pendingSyncCount تعديل بانتظار المزامنة)'
                                  : 'وضع عدم الاتصال بالجيم (Offline-First)')
                              : 'متصل ومحدث سحابياً بالكامل',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.bold,
                            color: _isOffline ? Colors.amber.shade900 : const Color(0xFF064E3B),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                InkWell(
                  onTap: () {
                    setState(() {
                      _isOffline = !_isOffline;
                      if (!_isOffline) _pendingSyncCount = 0;
                    });
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(_isOffline
                            ? 'تم التحويل لوضع الأوفلاين: البيانات والباركود مخزنة محلياً بالكامل!'
                            : 'تمت المزامنة السحابية التلقائية مع السيرفر بنجاح!'),
                        duration: const Duration(seconds: 2),
                        backgroundColor: _isOffline ? Colors.amber.shade800 : AppTheme.success,
                      ),
                    );
                  },
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: AppTheme.border),
                    ),
                    child: Text(
                      _isOffline ? 'مزامنة الآن' : 'تجربة الأوفلاين',
                      style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: AppTheme.primary),
                    ),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 14),

          // 2b. EXERCISE LIBRARY: the same 30 exercises the member page shows,
          // each with its video and cues. Videos stream on demand.
          InkWell(
            borderRadius: BorderRadius.circular(20),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const ExerciseLibraryScreen()),
            ),
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [AppTheme.primary, AppTheme.primaryDark],
                  begin: Alignment.topRight,
                  end: Alignment.bottomLeft,
                ),
                borderRadius: BorderRadius.circular(20),
                boxShadow: [
                  BoxShadow(
                    color: AppTheme.primary.withValues(alpha: 0.25),
                    blurRadius: 14,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              child: Row(
                children: [
                  Container(
                    width: 42,
                    height: 42,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.18),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Icon(LucideIcons.dumbbell, color: Colors.white, size: 20),
                  ),
                  const SizedBox(width: 12),
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'مكتبة التمارين',
                          style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w900, color: Colors.white),
                        ),
                        SizedBox(height: 3),
                        Text(
                          '٣٠ تمرين بالفيديو والخطوات — يشتغل من غير نت بعد أول مشاهدة',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white70),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  const Icon(Icons.arrow_back_ios_new_rounded, color: Colors.white, size: 14),
                ],
              ),
            ),
          ),

          const SizedBox(height: 14),

          // 3. REALISTIC PROGRESSION & VOLUME LOAD HERO CARD
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [Color(0xFF0F172A), Color(0xFF1E293B)],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.circular(24),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.25),
                  blurRadius: 14,
                  offset: const Offset(0, 6),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Row(
                        children: [
                          const Icon(LucideIcons.trendingUp, color: AppTheme.accentLime, size: 20),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'تتبع القوة والحجم التراكمي (Volume Load)',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900, color: Colors.white),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: AppTheme.accentLime.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: const Text(
                        '+14% قوة هذا الأسبوع',
                        style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: AppTheme.accentLime),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),

                Row(
                  children: [
                    Expanded(
                      flex: 4,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('إجمالي الأحمال المرفوعة اليوم:', style: TextStyle(fontSize: 10, color: Colors.white70)),
                          const SizedBox(height: 2),
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.baseline,
                            textBaseline: TextBaseline.alphabetic,
                            children: [
                              Text(
                                '$_totalVolumeLoadKg',
                                style: const TextStyle(
                                  fontSize: 28,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.white,
                                  fontFamily: 'Roboto',
                                ),
                              ),
                              const SizedBox(width: 4),
                              const Text('كجم مرفوع', style: TextStyle(fontSize: 12, color: AppTheme.accentLime, fontWeight: FontWeight.bold)),
                            ],
                          ),
                        ],
                      ),
                    ),
                    Expanded(
                      flex: 3,
                      child: Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.08),
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('أعلى وزن (1RM):', style: TextStyle(fontSize: 9, color: Colors.white60)),
                            const SizedBox(height: 2),
                            Text(
                              'بنش: ${_oneRepMax['بنش بريس']} كجم',
                              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.white),
                            ),
                            Text(
                              'سكوات: ${_oneRepMax['سكوات بار حر']} كجم',
                              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.white),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          const SizedBox(height: 14),

          // 4. WEARABLE AUTOMATION BAR (Smart Watch Sync)
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppTheme.border),
            ),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: Colors.indigo.shade50,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Icon(LucideIcons.watch, color: Colors.indigo, size: 20),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(
                            _isWearableSynced ? 'مزامنة الساعة الذكية متصلة' : 'مزامنة الأجهزة الرياضية',
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w900),
                          ),
                          const SizedBox(width: 6),
                          Container(
                            width: 6,
                            height: 6,
                            decoration: BoxDecoration(
                              color: _isWearableSynced ? AppTheme.success : Colors.grey,
                              shape: BoxShape.circle,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '$_wearableSteps خطوة • $_wearableHeartRate نبضة/دقيقة • $_wearableCalories سعرة نشطة',
                        style: const TextStyle(fontSize: 10, color: Color(0xFF64748B), fontWeight: FontWeight.bold),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  icon: const Icon(LucideIcons.qrCode, color: AppTheme.primary, size: 20),
                  tooltip: 'مسح باركود جهاز في الصالة',
                  onPressed: _showSmartScanSheet,
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // 2. EQUIPMENT-AWARE WORKOUT ROUTINE SECTION
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(24),
              border: Border.all(color: AppTheme.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Row(
                        children: [
                          Container(
                            width: 36,
                            height: 36,
                            decoration: BoxDecoration(
                              color: AppTheme.primary.withValues(alpha: 0.1),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: const Icon(LucideIcons.dumbbell, color: AppTheme.primary, size: 18),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Text(
                                  'جدول التمارين المولد ذكياً',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w900, color: AppTheme.textPrimary),
                                ),
                                Text(
                                  'مخصص لـ ${_selectedEquipment.length} معدات ($completedCount مكتمل)',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 10, color: AppTheme.textMuted),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    ElevatedButton.icon(
                      onPressed: _showEquipmentSelector,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.blue.shade50,
                        foregroundColor: AppTheme.primary,
                        elevation: 0,
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                      ),
                      icon: const Icon(LucideIcons.sliders, size: 13),
                      label: const Text('تغيير المعدات', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
                    ),
                  ],
                ),
                const SizedBox(height: 14),

                // Interactive Workout Items
                ...availableWorkouts.map((workout) {
                  final isDone = workout['done'] as bool;
                  return InkWell(
                    onTap: () => _toggleWorkout(workout),
                    borderRadius: BorderRadius.circular(16),
                    child: Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: isDone ? const Color(0xFFECFDF5).withValues(alpha: 0.6) : const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(
                          color: isDone ? const Color(0xFFA7F3D0) : AppTheme.border,
                        ),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 28,
                            height: 28,
                            decoration: BoxDecoration(
                              color: isDone ? AppTheme.success : Colors.white,
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: isDone ? AppTheme.success : const Color(0xFFCBD5E1),
                                width: 2,
                              ),
                            ),
                            child: isDone
                                ? const Icon(LucideIcons.check, color: Colors.white, size: 16)
                                : null,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  workout['title'],
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.bold,
                                    decoration: isDone ? TextDecoration.lineThrough : null,
                                    color: isDone ? AppTheme.textMuted : AppTheme.textPrimary,
                                  ),
                                ),
                                const SizedBox(height: 3),
                                Row(
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1.5),
                                      decoration: BoxDecoration(
                                        color: Colors.blue.shade50,
                                        borderRadius: BorderRadius.circular(6),
                                      ),
                                      child: Text(
                                        workout['muscle'],
                                        style: TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: Colors.blue.shade800),
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Text(
                                      workout['subtitle'],
                                      style: const TextStyle(fontSize: 10, color: AppTheme.textSecondary),
                                    ),
                                    const Spacer(),
                                    if (workout['weightKg'] > 0)
                                      Text(
                                        '${workout['weightKg']} كجم',
                                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: AppTheme.primary, fontFamily: 'Roboto'),
                                      ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                }),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // InBody Smart Biometric Card
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(24),
              border: Border.all(color: AppTheme.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 38,
                          height: 38,
                          decoration: BoxDecoration(
                            color: const Color(0xFFFFF1F2),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: const Icon(LucideIcons.activity, color: Color(0xFFE11D48), size: 20),
                        ),
                        const SizedBox(width: 10),
                        const Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'فحص InBody الحيوي الذكي',
                              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900, color: AppTheme.textPrimary),
                            ),
                            Text('مخزن محلياً ويعمل بدون إنترنت', style: TextStyle(fontSize: 10, color: Color(0xFF94A3B8))),
                          ],
                        ),
                      ],
                    ),
                    ElevatedButton.icon(
                      onPressed: () {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('تم تسجيل وحفظ طلب فحص InBody بنجاح وسيتم إرساله للاستقبال!'),
                            backgroundColor: AppTheme.success,
                          ),
                        );
                      },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFFFFF1F2),
                        foregroundColor: const Color(0xFFBE123C),
                        elevation: 0,
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                      icon: const Icon(LucideIcons.plusCircle, size: 14),
                      label: const Text('طلب فحص', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                    ),
                  ],
                ),
                const SizedBox(height: 14),

                GridView.count(
                  crossAxisCount: 3,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  crossAxisSpacing: 10,
                  mainAxisSpacing: 10,
                  childAspectRatio: 0.95,
                  children: [
                    _buildBioItem('الوزن الإجمالي', '$_weight', 'كجم', 'مثالي', Colors.green),
                    _buildBioItem('الطول', '$_height', 'سم', 'متناسق', Colors.teal),
                    _buildBioItem('العمر', '$_age', 'سنة', 'شباب', Colors.indigo),
                    _buildBioItem('نسبة الدهون', '$_bodyFat%', '', 'رياضي', Colors.amber),
                    _buildBioItem('الكتلة العضلية', '$_muscleMass', 'كجم', 'ممتاز', Colors.blue),
                    _buildBioItem('معدل الحرق', '$_bmr', 'Kcal', 'نشط', Colors.purple),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBioItem(String title, String val, String unit, String tag, MaterialColor color) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            title,
            style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF475569)),
            textAlign: TextAlign.center,
          ),
          FittedBox(
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.baseline,
              textBaseline: TextBaseline.alphabetic,
              children: [
                Text(
                  val,
                  style: TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w900,
                    color: color.shade800,
                    fontFamily: 'Roboto',
                  ),
                ),
                if (unit.isNotEmpty) ...[
                  const SizedBox(width: 2),
                  Text(unit, style: const TextStyle(fontSize: 9, color: Color(0xFF64748B), fontWeight: FontWeight.bold)),
                ],
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            decoration: BoxDecoration(
              color: color.shade50,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: color.shade200),
            ),
            child: Text(
              tag,
              style: TextStyle(fontSize: 9, fontWeight: FontWeight.w900, color: color.shade800),
            ),
          ),
        ],
      ),
    );
  }
}
