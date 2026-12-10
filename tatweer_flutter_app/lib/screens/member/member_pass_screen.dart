import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../models/user_model.dart';
import '../../services/auth_service.dart';
import '../../services/app_update_service.dart';
import '../../services/notification_service.dart';
import '../../services/inbody_scanner_service.dart';
import '../../theme/app_theme.dart';
import '../login_screen.dart';
import 'tabs/workouts_tab.dart';
import 'tabs/coaches_tab.dart';
import 'tabs/store_tab.dart';
import 'nearby_gyms_sheet.dart';
import '../../features/voice_coach/domain/entities/coach_context.dart';
import '../../features/voice_coach/presentation/widgets/voice_coach_sheet.dart';

class MemberPassScreen extends StatefulWidget {
  final UserModel user;

  const MemberPassScreen({super.key, required this.user});

  @override
  State<MemberPassScreen> createState() => _MemberPassScreenState();
}

class _MemberPassScreenState extends State<MemberPassScreen> {
  int _currentIndex = 0;
  String _currentQrData = '';
  String _planName = 'اشتراك شهري أساسي';
  int _daysLeft = 30;
  int _freezeBalance = 30;
  String _memberId = '';
  String _memberName = '';
  String _memberStatus = 'active';
  String _trainerName = '';
  int _ptSessionsLeft = 0;
  String _endDate = '';
  Map<String, dynamic>? _inbodyData;

  @override
  void initState() {
    super.initState();
    _memberId = widget.user.username;
    _memberName = widget.user.name;
    _currentQrData = 'TATWEER:${widget.user.username}';
    _loadCachedProfile();
    _fetchLiveProfile();
  }

  Future<void> _loadCachedProfile() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final cachedStr = prefs.getString('cached_member_profile_${widget.user.username}');
      if (cachedStr != null && cachedStr.isNotEmpty) {
        final data = jsonDecode(cachedStr);
        if (mounted) {
          _applyProfileData(data);
        }
      }
    } catch (_) {}
  }

  void _applyProfileData(Map<String, dynamic> data) {
    if (data['member'] != null) {
      final m = data['member'];
      setState(() {
        _memberId = m['id']?.toString() ?? widget.user.username;
        _memberName = m['name']?.toString() ?? widget.user.name;
        _planName = m['plan']?.toString() ?? _planName;
        _daysLeft = (m['daysLeft'] is num) ? (m['daysLeft'] as num).toInt() : _daysLeft;
        _memberStatus = m['status']?.toString() ?? 'active';
        _trainerName = m['trainer']?.toString() ?? '';
        _ptSessionsLeft = (m['ptSessionsLeft'] is num) ? (m['ptSessionsLeft'] as num).toInt() : 0;
        _endDate = m['endDate']?.toString() ?? '';
        if (m['inbody'] != null && m['inbody'] is Map) {
          _inbodyData = Map<String, dynamic>.from(m['inbody']);
        }
      });
    } else if (data['inbody'] != null && data['inbody'] is Map) {
      setState(() {
        _inbodyData = Map<String, dynamic>.from(data['inbody']);
      });
    }
  }

  Future<void> _fetchLiveProfile() async {
    try {
      final res = await http.get(
        Uri.parse('https://sas-dusky.vercel.app/api/member/profile?username=${widget.user.username}'),
        headers: await AuthService.authHeaders(),
      ).timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        if (data['success'] == true && data['member'] != null) {
          final prefs = await SharedPreferences.getInstance();
          await prefs.setString('cached_member_profile_${widget.user.username}', res.body);
          if (mounted) {
            _applyProfileData(data);
          }
        }
      }
    } catch (_) {}
  }

  @override
  void dispose() {
    super.dispose();
  }

  void _handleLogout() async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text('تأكيد تسجيل الخروج', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
        content: const Text('هل أنت متأكد من رغبتك في تسجيل الخروج من التطبيق؟', style: TextStyle(fontSize: 13)),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('إلغاء', style: TextStyle(color: Color(0xFF64748B), fontWeight: FontWeight.bold)),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFFFF3B30),
              elevation: 0,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
            child: const Text('تسجيل الخروج', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );

    if (confirm != true) return;

    await AuthService.logout();
    if (!mounted) return;
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
    );
  }

  void _showFreezeModal() {
    int selectedDays = 14;
    final reasonController = TextEditingController();

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setSheetState) => Container(
          padding: EdgeInsets.only(
            top: 24,
            left: 20,
            right: 20,
            bottom: MediaQuery.of(context).viewInsets.bottom + 20,
          ),
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.vertical(top: Radius.circular(30)),
          ),
          child: SingleChildScrollView(
            physics: const BouncingScrollPhysics(),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: Colors.indigo.shade50,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Icon(LucideIcons.snowflake, color: Colors.indigo.shade600, size: 20),
                      ),
                      const SizedBox(width: 10),
                      const Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'طلب تجميد الاشتراك (Freeze)',
                            style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900),
                          ),
                          Text(
                            'إيقاف مؤقت دون ضياع أيام عضويتك',
                            style: TextStyle(fontSize: 10, color: AppTheme.textMuted),
                          ),
                        ],
                      ),
                    ],
                  ),
                  IconButton(
                    icon: const Icon(LucideIcons.x, size: 20),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppTheme.border),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('رصيد التجميد المتاح لبطاقتك:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                    Text(
                      '$_freezeBalance يوم',
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.w900, color: Colors.indigo.shade700),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              const Text('عدد أيام التجميد المطلوبة:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),

              Row(
                children: [7, 14, 21, 30].map((days) {
                  final isSel = selectedDays == days;
                  return Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      child: InkWell(
                        onTap: () => setSheetState(() => selectedDays = days),
                        borderRadius: BorderRadius.circular(12),
                        child: Container(
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          decoration: BoxDecoration(
                            color: isSel ? AppTheme.primary : const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: isSel ? AppTheme.primary : AppTheme.border),
                          ),
                          child: Center(
                            child: Text(
                              '$days يوم',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                                color: isSel ? Colors.white : AppTheme.textPrimary,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),
              const SizedBox(height: 14),

              TextField(
                controller: reasonController,
                decoration: InputDecoration(
                  hintText: 'سبب التجميد (سفر، امتحانات، ظرف صحي...) - اختياري',
                  hintStyle: const TextStyle(fontSize: 11),
                  filled: true,
                  fillColor: const Color(0xFFF8FAFC),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AppTheme.border)),
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AppTheme.border)),
                ),
              ),
              const SizedBox(height: 18),

              ElevatedButton(
                onPressed: () {
                  Navigator.pop(ctx);
                  setState(() {
                    _freezeBalance = max(0, _freezeBalance - selectedDays);
                  });
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text('تم تجميد العضوية بنجاح لمدة $selectedDays يوم! الرصيد المتبقي: $_freezeBalance يوم'),
                      backgroundColor: AppTheme.success,
                    ),
                  );
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.primary,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                ),
                child: const Text('تأكيد تجميد الاشتراك', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
              ),
            ],
          ),
          ),
        ),
      ),
    );
  }

  // =========================================================================
  // DRAWER (القائمة والخدمات - نظام 3 شُرط بنمط iOS)
  // =========================================================================
  Widget _buildMemberDrawer(BuildContext context) {
    final displayName = _memberName.isNotEmpty ? _memberName : widget.user.name;
    final displayCode = _memberId.isNotEmpty ? _memberId : widget.user.username;
    final isActive = _memberStatus == 'active' || _memberStatus == 'نشط';

    return Drawer(
      backgroundColor: const Color(0xFFF2F2F7), // iOS System Grouped Background
      child: SafeArea(
        child: Column(
          children: [
            // 1. iOS Profile Header Card
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(bottom: BorderSide(color: Color(0xFFE5E5EA), width: 0.5)),
              ),
              child: Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [Color(0xFF0245EC), Color(0xFF0034B8)],
                        begin: Alignment.topRight,
                        end: Alignment.bottomLeft,
                      ),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Center(
                      child: Text(
                        displayName.isNotEmpty ? displayName[0] : 'M',
                        style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.bold),
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          displayName,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFF000000),
                            letterSpacing: -0.4,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        const SizedBox(height: 2),
                        Row(
                          children: [
                            Text(
                              'كود العضو: #$displayCode',
                              style: const TextStyle(fontSize: 11, color: Color(0xFF8E8E93), fontWeight: FontWeight.w600),
                            ),
                            const SizedBox(width: 6),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1.5),
                              decoration: BoxDecoration(
                                color: isActive ? const Color(0xFFE8F5E9) : const Color(0xFFFFF3E0),
                                borderRadius: BorderRadius.circular(6),
                              ),
                              child: Text(
                                isActive ? 'نشط' : 'مجمد',
                                style: TextStyle(
                                  fontSize: 9,
                                  fontWeight: FontWeight.bold,
                                  color: isActive ? const Color(0xFF2E7D32) : const Color(0xFFE65100),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: const Icon(LucideIcons.x, size: 20, color: Color(0xFF8E8E93)),
                    onPressed: () => Navigator.pop(context),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 12),

            // 2. iOS Grouped Services List
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  // Group 1: الخدمات والأنشطة الرياضية
                  _buildIosSectionHeader('الخدمات والأنشطة الرياضية'),
                  _buildIosGroupCard([
                    _buildIosListTile(
                      icon: LucideIcons.qrCode,
                      iconBg: const Color(0xFF0245EC),
                      title: 'كارت الدخول والباركود الذكي',
                      isSelected: _currentIndex == 0,
                      isFirst: true,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 0);
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.scanLine,
                      iconBg: const Color(0xFFE11D48),
                      title: 'فحص InBody وسحب القياسات',
                      badge: 'كاميرا الذكاء',
                      onTap: () async {
                        Navigator.pop(context);
                        final scanned = await InBodyScannerService.showScanModal(context);
                        if (scanned != null) {
                          _fetchLiveProfile();
                        }
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.mapPin,
                      customAsset: 'assets/images/globe_map_icon.png',
                      iconBg: const Color(0xFF10B981),
                      title: 'خريطة الجيمات والعروض (GPS)',
                      badge: 'مباشر',
                      isSelected: _currentIndex == 4,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 4);
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.dumbbell,
                      iconBg: const Color(0xFF8B5CF6),
                      title: 'جدول التمارين الرياضية المخصص',
                      isSelected: _currentIndex == 1,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 1);
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.userCheck,
                      iconBg: const Color(0xFFF59E0B),
                      title: 'كباتن التدريب الشخصي (PT)',
                      isSelected: _currentIndex == 2,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 2);
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.shoppingBag,
                      iconBg: const Color(0xFF0284C7),
                      title: 'متجر الصالة والمكملات الغذائية',
                      isSelected: _currentIndex == 3,
                      isLast: true,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _currentIndex = 3);
                      },
                    ),
                  ]),

                  const SizedBox(height: 16),

                  // Group 2: العضوية والمنظومة
                  _buildIosSectionHeader('العضوية والمنظومة'),
                  _buildIosGroupCard([
                    _buildIosListTile(
                      icon: LucideIcons.bot,
                      iconBg: const Color(0xFF2563EB),
                      title: 'الكوتش الصوتي الذكي (AI Coach)',
                      badge: 'مباشر',
                      isFirst: true,
                      onTap: () {
                        Navigator.pop(context);
                        _openVoiceCoach();
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.snowflake,
                      iconBg: const Color(0xFF6366F1),
                      title: 'تجميد الاشتراك مؤقتاً (Freeze)',
                      badge: '$_freezeBalance يوم',
                      onTap: () {
                        Navigator.pop(context);
                        _showFreezeModal();
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.bell,
                      iconBg: const Color(0xFFEC4899),
                      title: 'مركز الإشعارات والتنبيهات',
                      onTap: () {
                        Navigator.pop(context);
                        NotificationService.showNotificationCenter(context, target: widget.user.username);
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.sparkles,
                      iconBg: const Color(0xFF06B6D4),
                      title: 'فحص تحديثات المنظومة',
                      badge: 'v1.0.0',
                      isLast: true,
                      onTap: () {
                        Navigator.pop(context);
                        AppUpdateService.checkUpdate(context, silentIfUpToDate: false);
                      },
                    ),
                  ]),

                  const SizedBox(height: 20),
                ],
              ),
            ),

            // 3. iOS Logout Button
            Container(
              padding: const EdgeInsets.all(16),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: Color(0xFFE5E5EA), width: 0.5)),
              ),
              child: InkWell(
                onTap: _handleLogout,
                borderRadius: BorderRadius.circular(14),
                child: Container(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFF3B30).withValues(alpha: 0.08),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(LucideIcons.logOut, size: 16, color: Color(0xFFFF3B30)),
                      SizedBox(width: 8),
                      Text(
                        'تسجيل الخروج الآمن',
                        style: TextStyle(
                          color: Color(0xFFFF3B30),
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildIosSectionHeader(String title) {
    return Padding(
      padding: const EdgeInsets.only(right: 8, bottom: 6),
      child: Text(
        title,
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: Color(0xFF6C6C70),
        ),
      ),
    );
  }

  Widget _buildIosGroupCard(List<Widget> children) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFE5E5EA), width: 0.5),
      ),
      child: Column(children: children),
    );
  }

  Widget _buildIosListTile({
    required IconData icon,
    required Color iconBg,
    required String title,
    String? badge,
    String? customAsset,
    bool isSelected = false,
    bool isFirst = false,
    bool isLast = false,
    required VoidCallback onTap,
  }) {
    return Column(
      children: [
        if (!isFirst)
          const Divider(height: 0.5, thickness: 0.5, indent: 56, color: Color(0xFFE5E5EA)),
        InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.vertical(
            top: isFirst ? const Radius.circular(16) : Radius.zero,
            bottom: isLast ? const Radius.circular(16) : Radius.zero,
          ),
          child: Container(
            color: isSelected ? const Color(0xFF0245EC).withValues(alpha: 0.08) : Colors.transparent,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
            child: Row(
              children: [
                Container(
                  width: 30,
                  height: 30,
                  decoration: BoxDecoration(
                    color: iconBg,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Center(
                    child: customAsset != null
                        ? Image.asset(
                            customAsset,
                            width: 18,
                            height: 18,
                            color: Colors.white,
                          )
                        : Icon(icon, color: Colors.white, size: 16),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    title,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                      color: isSelected ? const Color(0xFF0245EC) : const Color(0xFF000000),
                    ),
                  ),
                ),
                if (badge != null && badge.isNotEmpty) ...[
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF2F2F7),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      badge,
                      style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: Color(0xFF8E8E93)),
                    ),
                  ),
                  const SizedBox(width: 6),
                ],
                const Icon(LucideIcons.chevronLeft, size: 14, color: Color(0xFFC7C7CC)),
              ],
            ),
          ),
        ),
      ],
    );
  }

  void _openVoiceCoach() {
    VoiceCoachSheet.show(
      context,
      contextBuilder: () => CoachContext(
        athleteName: widget.user.name.isNotEmpty ? widget.user.name : 'كابتن المنظومة',
        goal: 'تضخيم وبناء عضلي نقي (Hypertrophy & Lean Bulk)',
        level: 'متوسط إلى متقدم',
        currentScreen: _currentIndex == 0
            ? 'كارت العضوية والـ QR'
            : (_currentIndex == 1 ? 'التمارين والـ InBody' : (_currentIndex == 2 ? 'المدربين' : 'المتجر')),
        activeExerciseName: 'بنش بريس بار حر (Barbell Bench Press)',
        currentWeightKg: 80.0,
        currentSetNumber: 3,
        weightKg: widget.user.inbodyWeight ?? 74.5,
        bodyFatPercent: widget.user.inbodyFat ?? 14.8,
        skeletalMuscleMassKg: widget.user.inbodyMuscle ?? 38.2,
      ),
      onToolAction: (action) {
        if (action.tool == 'open_inbody') {
          setState(() => _currentIndex = 1);
        } else if (action.tool == 'log_set') {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(action.confirmationMessage ?? 'تم تسجيل المجموعة بنجاح!'),
              backgroundColor: const Color(0xFF10B981),
            ),
          );
        }
      },
    );
  }

  // =========================================================================
  // MAIN SCAFFOLD & APPBAR
  // =========================================================================
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        elevation: 0,
        scrolledUnderElevation: 0,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        centerTitle: true,
        leading: Builder(
          builder: (ctx) => IconButton(
            icon: const Icon(LucideIcons.menu, size: 22, color: Color(0xFF0F172A)),
            tooltip: 'القائمة والخدمات (3 شُرط)',
            onPressed: () => Scaffold.of(ctx).openDrawer(),
          ),
        ),
        title: Image.asset(
          'assets/images/logo_header.png',
          height: 28,
          fit: BoxFit.contain,
          errorBuilder: (_, __, ___) => const Text(
            'Tatweer SAS',
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w900,
              color: AppTheme.primary,
            ),
          ),
        ),
        actions: [
          // AI Voice Coach Button beside notifications icon
          Container(
            margin: const EdgeInsets.symmetric(vertical: 9),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [Color(0xFF2563EB), Color(0xFF4F46E5)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(14),
              boxShadow: [
                BoxShadow(
                  color: const Color(0xFF2563EB).withOpacity(0.35),
                  blurRadius: 8,
                  offset: const Offset(0, 2),
                ),
              ],
            ),
            child: Material(
              color: Colors.transparent,
              child: InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: _openVoiceCoach,
                child: const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(LucideIcons.bot, size: 16, color: Colors.white),
                      SizedBox(width: 5),
                      Text(
                        'الكوتش الذكي',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(width: 4),
          IconButton(
            icon: Stack(
              clipBehavior: Clip.none,
              children: [
                const Icon(LucideIcons.bell, size: 20, color: Color(0xFF0F172A)),
                Positioned(
                  top: -2,
                  right: -2,
                  child: Container(
                    width: 8,
                    height: 8,
                    decoration: const BoxDecoration(
                      color: Color(0xFFEF4444),
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
              ],
            ),
            tooltip: 'الإشعارات والتنبيهات',
            onPressed: () => NotificationService.showNotificationCenter(context, target: widget.user.username),
          ),
          const SizedBox(width: 4),
        ],
      ),
      drawer: _buildMemberDrawer(context),
      body: Stack(
        children: [
          Positioned.fill(
            child: IndexedStack(
              index: _currentIndex,
              children: [
                _buildPassTab(),
                const WorkoutsTab(),
                CoachesTab(facilityName: widget.user.facilityName),
                StoreTab(facilityName: widget.user.facilityName),
                const NearbyGymsSheet(isTab: true),
              ],
            ),
          ),
          Positioned(
            left: 0,
            right: 0,
            bottom: MediaQuery.of(context).padding.bottom > 0
                ? MediaQuery.of(context).padding.bottom + 8
                : 16,
            child: Center(
              child: _buildFloatingDock(),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFloatingDock() {
    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFFF1F2F6),
        borderRadius: BorderRadius.circular(40),
        border: Border.all(
          color: Colors.white.withValues(alpha: 0.9),
          width: 1.5,
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.10),
            blurRadius: 20,
            offset: const Offset(0, 8),
            spreadRadius: 1,
          ),
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.04),
            blurRadius: 6,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _buildDockItem(0, LucideIcons.qrCode, 'كارت الدخول'),
          const SizedBox(width: 6),
          _buildDockItem(1, LucideIcons.dumbbell, 'التمارين والفحص'),
          const SizedBox(width: 6),
          _buildDockItem(2, LucideIcons.userCheck, 'المدرب الخاص'),
          const SizedBox(width: 6),
          _buildDockItem(3, LucideIcons.shoppingBag, 'متجر الجيم'),
          const SizedBox(width: 6),
          _buildDockItem(
            4,
            LucideIcons.mapPin,
            'خريطة الجيمات',
            customAsset: 'assets/images/globe_map_icon.png',
          ),
        ],
      ),
    );
  }

  Widget _buildDockItem(
    int index,
    IconData icon,
    String tooltip, {
    String? customAsset,
  }) {
    final isSelected = _currentIndex == index;
    return Tooltip(
      message: tooltip,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: () => setState(() => _currentIndex = index),
          borderRadius: BorderRadius.circular(24),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 220),
            curve: Curves.easeOutCubic,
            width: 46,
            height: 46,
            decoration: BoxDecoration(
              color: isSelected ? const Color(0xFF1E2022) : Colors.transparent,
              shape: BoxShape.circle,
              boxShadow: isSelected
                  ? [
                      BoxShadow(
                        color: const Color(0xFF1E2022).withValues(alpha: 0.28),
                        blurRadius: 8,
                        offset: const Offset(0, 3),
                      ),
                    ]
                  : null,
            ),
            child: Center(
              child: customAsset != null
                  ? Image.asset(
                      customAsset,
                      width: 22,
                      height: 22,
                      color: isSelected ? Colors.white : const Color(0xFF71717A),
                    )
                  : Icon(
                      icon,
                      size: 20,
                      color: isSelected ? Colors.white : const Color(0xFF71717A),
                    ),
            ),
          ),
        ),
      ),
    );
  }

  // =========================================================================
  // PASS TAB (واجهة العضو والباركود والقياسات الحقيقية 100%)
  // =========================================================================
  Widget _buildPassTab() {
    final displayName = _memberName.isNotEmpty ? _memberName : widget.user.name;
    final displayCode = _memberId.isNotEmpty ? _memberId : widget.user.username;
    final isActive = _memberStatus == 'active' || _memberStatus == 'نشط';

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
          // 1. Member Profile & Membership Card
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(24),
              border: Border.all(color: AppTheme.border),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.02),
                  blurRadius: 10,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Row(
                        children: [
                          CircleAvatar(
                            radius: 24,
                            backgroundColor: AppTheme.primary.withValues(alpha: 0.1),
                            child: const Icon(LucideIcons.user, color: AppTheme.primary, size: 24),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  displayName,
                                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w900, color: AppTheme.textPrimary),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  'كود العضو: #$displayCode',
                                  style: const TextStyle(fontSize: 11, color: Color(0xFF94A3B8), fontWeight: FontWeight.bold),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: isActive ? const Color(0xFFECFDF5) : const Color(0xFFFFFBEB),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color: isActive ? const Color(0xFFA7F3D0) : const Color(0xFFFDE68A),
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            isActive ? LucideIcons.checkCircle2 : LucideIcons.alertCircle,
                            size: 12,
                            color: isActive ? AppTheme.success : Colors.amber.shade800,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            isActive ? 'اشتراك نشط' : 'اشتراك مجمد',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w900,
                              color: isActive ? AppTheme.success : Colors.amber.shade900,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: Colors.blue.shade50,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        _planName,
                        style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.blue.shade800),
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF1F5F9),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        'متبقي: $_daysLeft يوم',
                        style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF334155)),
                      ),
                    ),
                    InkWell(
                      onTap: _showFreezeModal,
                      borderRadius: BorderRadius.circular(10),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: Colors.indigo.shade50,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: Colors.indigo.shade200),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(LucideIcons.snowflake, size: 12, color: Colors.indigo.shade700),
                            const SizedBox(width: 4),
                            Text(
                              'تجميد العضوية ($_freezeBalance يوم)',
                              style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.indigo.shade700),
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

          // 2. Dynamic Turnstile QR Code Card
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [Color(0xFF0245EC), Color(0xFF0034B8)],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.circular(28),
              boxShadow: [
                BoxShadow(
                  color: const Color(0xFF0245EC).withValues(alpha: 0.3),
                  blurRadius: 20,
                  offset: const Offset(0, 8),
                ),
              ],
            ),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Row(
                        children: [
                          Icon(LucideIcons.shieldCheck, color: Colors.white, size: 18),
                          SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'بوابة الدخول الذكية للصالات',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.bold,
                                color: Colors.white,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: const Color(0xFF10B981).withValues(alpha: 0.25),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: const Color(0xFF10B981).withValues(alpha: 0.6)),
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(LucideIcons.checkCheck, size: 13, color: Color(0xFF34D399)),
                          SizedBox(width: 4),
                          Text(
                            'باركود دائم (أوفلاين)',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 18),

                // QR Code
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: QrImageView(
                    data: _currentQrData,
                    version: QrVersions.auto,
                    size: 190.0,
                    dataModuleStyle: const QrDataModuleStyle(
                      dataModuleShape: QrDataModuleShape.square,
                      color: Color(0xFF0B132B),
                    ),
                    eyeStyle: const QrEyeStyle(
                      eyeShape: QrEyeShape.square,
                      color: Color(0xFF0245EC),
                    ),
                  ),
                ),

                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 5),
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.2),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: Colors.white.withValues(alpha: 0.15)),
                  ),
                  child: Text(
                    'كود العضوية: ${widget.user.username}',
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: Colors.white,
                      letterSpacing: 1.0,
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                const Text(
                  'رمز مرور إلكتروني ثابت وصالح للدخول بدون الحاجة لإنترنت',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: Colors.white70,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
        ],
      ),
    );
  }

  Widget _buildMetricTile({
    required String label,
    required String value,
    required String unit,
    required Color color,
  }) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 6),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.06),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: color.withValues(alpha: 0.18)),
        ),
        child: Column(
          children: [
            Text(
              label,
              style: TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: color),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            const SizedBox(height: 4),
            Text(
              value,
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900, color: color),
            ),
            Text(
              unit,
              style: TextStyle(fontSize: 8, color: color.withValues(alpha: 0.8), fontWeight: FontWeight.w600),
            ),
          ],
        ),
      ),
    );
  }
}
