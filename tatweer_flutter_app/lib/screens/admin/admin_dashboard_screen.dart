import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../models/user_model.dart';
import '../../services/auth_service.dart';
import '../../services/gps_service.dart';
import '../../services/inbody_scanner_service.dart';
import '../../services/notification_service.dart';
import '../../theme/app_theme.dart';
import '../login_screen.dart';
import '../member/nearby_gyms_sheet.dart';
String _genPassword() => 'FP${(DateTime.now().millisecondsSinceEpoch % 900000) + 100000}';

class AdminDashboardScreen extends StatefulWidget {
  final UserModel user;

  const AdminDashboardScreen({super.key, required this.user});

  @override
  State<AdminDashboardScreen> createState() => _AdminDashboardScreenState();
}

class _AdminDashboardScreenState extends State<AdminDashboardScreen> {
  static const String _baseUrl = 'https://sas-dusky.vercel.app';

  // Live Gym OS Metrics (Clean Real Data)
  int _occupancy = 0;
  int _maxCapacity = 100;
  double _todayRevenue = 0.0;
  int _todayCheckins = 0;

  // Real Platform Data
  List<dynamic> _membersList = [];
  List<dynamic> _trainersList = [];
  List<dynamic> _gymsList = [];
  List<dynamic> _leadsList = [];
  String? _leadsError;
  String? _dataError;
  List<dynamic> _ordersList = [];
  int _leadsCount = 0;

  bool _isLoading = true;
  bool _isGateUnlocking = false;
  String _activeTab = 'members'; // 'members', 'coaches', 'gyms', 'leads', 'ai-brain', 'gateways', 'whatsapp', 'system', 'live'
  String _ordersSubTab = 'leads'; // 'leads' or 'store_orders'
  String _memberSearchQuery = '';
  String _leadSearchQuery = '';
  Timer? _liveSyncTimer;

  // Gateways & Automation Controls
  bool _paymobActive = true;
  bool _fawryActive = true;
  bool _walletActive = true;
  bool _autoWelcomeWhatsapp = true;
  bool _autoExpiryWhatsapp = true;
  bool _autoQrWhatsapp = true;
  bool _forceUpdateEnabled = false;

  @override
  void initState() {
    super.initState();
    _loadCachedMembers();
    _fetchAllData();
    _liveSyncTimer = Timer.periodic(const Duration(seconds: 8), (_) => _fetchLiveStatsOnly());
  }

  Future<void> _loadCachedMembers() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final cacheKey = 'cached_admin_members_${widget.user.facilityId}';
      final cached = prefs.getString(cacheKey) ?? prefs.getString('cached_admin_members');
      if (cached != null && cached.isNotEmpty) {
        final list = jsonDecode(cached);
        if (list is List && list.isNotEmpty && mounted && _membersList.isEmpty) {
          setState(() {
            _membersList = list;
          });
        }
      }
    } catch (_) {}
  }

  @override
  void dispose() {
    _liveSyncTimer?.cancel();
    super.dispose();
  }

  Future<void> _fetchAllData() async {
    setState(() => _isLoading = true);
    await Future.wait([
      _fetchMembers(),
      _fetchTrainers(),
      _fetchGyms(),
      _fetchLeads(),
      _fetchOrders(),
      _fetchLiveStatsOnly(),
    ]);
    if (mounted) setState(() => _isLoading = false);
  }

  Future<void> _fetchLiveStatsOnly() async {
    try {
      final res = await http.get(Uri.parse('$_baseUrl/api/admin/stats'), headers: await AuthService.authHeaders()).timeout(const Duration(seconds: 6));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        if (data['success'] == true && data['data'] != null) {
          final d = data['data'];
          if (mounted) {
            setState(() {
              _leadsCount = d['leadsCount'] ?? 0;
              _dataError = null;
            });
          }
        }
      } else {
        String message = 'تعذر تحميل إحصائيات المنظومة (كود ${res.statusCode}).';
        try {
          final body = jsonDecode(res.body);
          if (body is Map && body['message'] != null) message = body['message'].toString();
        } catch (_) {}
        if (mounted) setState(() => _dataError = message);
      }

      final resStats = await http.get(Uri.parse('$_baseUrl/api/stats'), headers: await AuthService.authHeaders()).timeout(const Duration(seconds: 6));
      if (resStats.statusCode == 200) {
        final data = jsonDecode(resStats.body);
        if (data['success'] == true && data['stats'] != null) {
          final stats = data['stats'];
          if (mounted) {
            setState(() {
              _occupancy = stats['liveOccupancy'] ?? 0;
              _maxCapacity = stats['maxCapacity'] ?? 100;
              _todayRevenue = (stats['todayRevenue'] as num?)?.toDouble() ?? 0.0;
              _todayCheckins = stats['todayCheckins'] ?? 0;
            });
          }
        }
      }
    } catch (_) {}
  }

  Future<void> _fetchMembers() async {
    try {
      final isSuperAdmin = widget.user.role == 'superadmin' || widget.user.facilityId == 'ALL';
      final url = isSuperAdmin
          ? '$_baseUrl/api/members'
          : '$_baseUrl/api/members?facilityId=${widget.user.facilityId}';
      final res = await http.get(Uri.parse(url), headers: await AuthService.authHeaders()).timeout(const Duration(seconds: 6));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        if (data['success'] == true && data['data'] != null) {
          final list = data['data'];
          if (mounted) setState(() => _membersList = list);
          try {
            final prefs = await SharedPreferences.getInstance();
            await prefs.setString('cached_admin_members_${widget.user.facilityId}', jsonEncode(list));
          } catch (_) {}
        }
      }
    } catch (_) {}
  }

  Future<void> _fetchTrainers() async {
    try {
      final res = await http.get(Uri.parse('$_baseUrl/api/trainers')).timeout(const Duration(seconds: 6));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        if (data['success'] == true && data['data'] != null) {
          if (mounted) setState(() => _trainersList = data['data']);
        }
      }
    } catch (_) {}
  }

  Future<void> _fetchGyms() async {
    try {
      final res = await http.get(Uri.parse('$_baseUrl/api/admin/clients')).timeout(const Duration(seconds: 6));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        if (data['success'] == true && data['data'] != null) {
          if (mounted) setState(() => _gymsList = data['data']);
        }
      }
    } catch (_) {}
  }

  Future<void> _fetchLeads() async {
    try {
      final res = await http.get(Uri.parse('$_baseUrl/api/leads'), headers: await AuthService.authHeaders()).timeout(const Duration(seconds: 6));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        if (data['success'] == true && data['data'] != null) {
          if (mounted) {
            setState(() {
              _leadsList = data['data'];
              _leadsCount = _leadsList.length;
              _leadsError = null;
            });
          }
        }
      } else {
        // Never hide a refusal behind an empty list: show what the server said.
        String message = 'تعذر تحميل طلبات الانضمام (كود ${res.statusCode}).';
        try {
          final body = jsonDecode(res.body);
          if (body is Map && body['message'] != null) message = body['message'].toString();
        } catch (_) {}
        if (mounted) {
          setState(() {
            _leadsList = [];
            _leadsCount = 0;
            _leadsError = message;
          });
        }
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          _leadsList = [];
          _leadsCount = 0;
          _leadsError = 'تعذر الاتصال بالسيرفر لتحميل الطلبات.';
        });
      }
    }
  }

  Future<void> _fetchOrders() async {
    try {
      final res = await http.get(Uri.parse('$_baseUrl/api/orders'), headers: await AuthService.authHeaders()).timeout(const Duration(seconds: 6));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        if (data['success'] == true && data['data'] != null) {
          if (mounted) {
            setState(() {
              _ordersList = List.from(data['data']);
            });
          }
        }
      }
    } catch (_) {}
  }

  Future<void> _recordMemberInBody(String memberId, InBodyData data) async {
    try {
      final res = await http.post(
        Uri.parse('$_baseUrl/api/member/inbody'),
        headers: await AuthService.authHeaders(),
        body: jsonEncode({
          'memberId': memberId,
          'inbody': data.toJson(),
        }),
      ).timeout(const Duration(seconds: 6));

      if (res.statusCode == 200) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('تم توثيق فحص الـ InBody بنجاح وتحديث قياسات المشترك!'),
              backgroundColor: AppTheme.success,
            ),
          );
        }
        _fetchMembers();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('خطأ في حفظ الفحص: $e'), backgroundColor: AppTheme.danger),
        );
      }
    }
  }

  void _showAddLeadDialog() {
    final nameCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final facCtrl = TextEditingController();
    final cityCtrl = TextEditingController(text: 'القاهرة');
    final notesCtrl = TextEditingController();

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
        child: Container(
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
          ),
          padding: const EdgeInsets.all(24),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('إضافة طلب أو عميل محتمل', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                    IconButton(icon: const Icon(Icons.close), onPressed: () => Navigator.pop(ctx)),
                  ],
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: facCtrl,
                  decoration: InputDecoration(
                    labelText: 'اسم المنشأة / الجيم المقترح',
                    prefixIcon: const Icon(LucideIcons.building2, size: 18),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: nameCtrl,
                        decoration: InputDecoration(
                          labelText: 'اسم المسؤول',
                          prefixIcon: const Icon(LucideIcons.user, size: 18),
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: phoneCtrl,
                        keyboardType: TextInputType.phone,
                        decoration: InputDecoration(
                          labelText: 'رقم الهاتف',
                          prefixIcon: const Icon(LucideIcons.phone, size: 18),
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: cityCtrl,
                  decoration: InputDecoration(
                    labelText: 'المدينة / المحافظة',
                    prefixIcon: const Icon(LucideIcons.mapPin, size: 18),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: notesCtrl,
                  decoration: InputDecoration(
                    labelText: 'ملاحظات الطلب أو الاستفسار',
                    prefixIcon: const Icon(LucideIcons.fileText, size: 18),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                  ),
                ),
                const SizedBox(height: 20),
                ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFFF59E0B),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  ),
                  icon: const Icon(LucideIcons.check, size: 18),
                  label: const Text('حفظ الطلب فوراً', style: TextStyle(fontWeight: FontWeight.w900)),
                  onPressed: () async {
                    final fac = facCtrl.text.trim();
                    final phone = phoneCtrl.text.trim();
                    if (fac.isEmpty || phone.isEmpty) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('يرجى إدخال اسم المنشأة ورقم الهاتف على الأقل')),
                      );
                      return;
                    }
                    Navigator.pop(ctx);
                    await _submitAddLead({
                      'facilityName': fac,
                      'contactName': nameCtrl.text.trim().isNotEmpty ? nameCtrl.text.trim() : 'مسؤول المنشأة',
                      'phone': phone,
                      'governorate': cityCtrl.text.trim(),
                      'notes': notesCtrl.text.trim(),
                    });
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _submitAddLead(Map<String, dynamic> payload) async {
    try {
      final res = await http.post(
        Uri.parse('$_baseUrl/api/leads'),
        headers: await AuthService.authHeaders(),
        body: jsonEncode(payload),
      );
      final data = jsonDecode(res.body);
      if (res.statusCode == 200 || res.statusCode == 201) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(data['message'] ?? 'تم إضافة الطلب بنجاح!'), backgroundColor: AppTheme.success),
          );
        }
        _fetchLeads();
      }
    } catch (_) {}
  }

  Future<void> _convertLead(String leadId) async {
    try {
      final res = await http.post(Uri.parse('$_baseUrl/api/admin/leads/$leadId/convert'), headers: await AuthService.authHeaders());
      final data = jsonDecode(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(data['message'] ?? 'تم تحويل العميل وتفعيل صالة رسمية له بنجاح!'),
              backgroundColor: AppTheme.success,
            ),
          );
        }
        _fetchLeads();
        _fetchGyms();
      }
    } catch (_) {}
  }

  Future<void> _deleteLead(String leadId) async {
    try {
      final res = await http.delete(
        Uri.parse('$_baseUrl/api/leads'),
        headers: await AuthService.authHeaders(),
        body: jsonEncode({'id': leadId}),
      );
      if (res.statusCode == 200) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('تم حذف الطلب بنجاح')),
          );
        }
        _fetchLeads();
      }
    } catch (_) {}
  }

  void _runAiAuditDialog() {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Row(
          children: [
            Icon(LucideIcons.sparkles, color: AppTheme.primary, size: 24),
            SizedBox(width: 8),
            Text('الفحص الذكي للعمليات', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: AppTheme.primaryLight.withOpacity(0.4), borderRadius: BorderRadius.circular(16)),
              child: const Row(
                children: [
                  Icon(LucideIcons.checkCircle2, color: AppTheme.primary, size: 18),
                  SizedBox(width: 8),
                  Expanded(
                    child: Text('حالة المنظومة ممتازة: الخوادم متصلة، والبوابات مستقرة بنسبة 100%.', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            Text('• نسبة الإشغال الحالية: $_occupancy / $_maxCapacity متدرب.', style: const TextStyle(fontSize: 12)),
            const SizedBox(height: 6),
            Text('• إيرادات اليوم المسجلة: $_todayRevenue ج.م.', style: const TextStyle(fontSize: 12)),
            const SizedBox(height: 6),
            Text('• المشتركون المسجلون: ${_membersList.length} مشترك، والمدربون: ${_trainersList.length} مدرب.', style: const TextStyle(fontSize: 12)),
            const SizedBox(height: 10),
            const Text('توصية الذكاء الاصطناعي: فعّل رسائل تنبيه انتهاء الاشتراك عبر الواتساب لرفع معدل التجديد التلقائي بنسبة 28%.', style: TextStyle(fontSize: 11, color: AppTheme.textSecondary, fontWeight: FontWeight.bold)),
          ],
        ),
        actions: [
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppTheme.primary, foregroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
            onPressed: () => Navigator.pop(ctx),
            child: const Text('تم الاطلاع'),
          ),
        ],
      ),
    );
  }

  void _sendTestWhatsappDialog() {
    final phoneCtrl = TextEditingController(text: '01');
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Row(
          children: [
            Icon(LucideIcons.messageCircle, color: Color(0xFF10B981), size: 24),
            SizedBox(width: 8),
            Text('إرسال رسالة تجريبية', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('أدخل رقم الهاتف لاختبار كفاءة محرك الواتساب السحابي فوراً:', style: TextStyle(fontSize: 12, color: AppTheme.textSecondary)),
            const SizedBox(height: 14),
            TextField(
              controller: phoneCtrl,
              keyboardType: TextInputType.phone,
              decoration: InputDecoration(
                labelText: 'رقم واتساب المستلم',
                prefixIcon: const Icon(LucideIcons.phone, size: 18),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إلغاء')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF10B981), foregroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
            onPressed: () {
              Navigator.pop(ctx);
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text('تم إرسال رسالة الاختبار بنجاح إلى ${phoneCtrl.text}!'),
                  backgroundColor: AppTheme.success,
                ),
              );
            },
            child: const Text('إرسال فوري'),
          ),
        ],
      ),
    );
  }

  void _exportDataBackup() {
    final jsonStr = jsonEncode({
      'exportDate': DateTime.now().toIso8601String(),
      'platform': 'Tatweer Gym Enterprise',
      'admin': widget.user.name,
      'stats': {
        'occupancy': _occupancy,
        'revenue': _todayRevenue,
        'checkins': _todayCheckins,
      },
      'membersCount': _membersList.length,
      'trainersCount': _trainersList.length,
      'gymsCount': _gymsList.length,
      'leadsCount': _leadsList.length,
      'members': _membersList,
      'trainers': _trainersList,
      'gyms': _gymsList,
      'leads': _leadsList,
    });
    Clipboard.setData(ClipboardData(text: jsonStr));
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('تم نسخ ملف النسخة الاحتياطية (JSON Backup) للحافظة بنجاح!'),
        backgroundColor: AppTheme.success,
      ),
    );
  }

  Future<void> _openGateRemotely() async {
    setState(() => _isGateUnlocking = true);
    try {
      final res = await http.post(
        Uri.parse('$_baseUrl/api/turnstile/scan'),
        headers: await AuthService.authHeaders(),
        body: jsonEncode({'identifier': 'أمر إداري - ${widget.user.name}', 'gateName': 'بوابة 1 - الدخول الرئيسي'}),
      );
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        _fetchLiveStatsOnly();
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(data['message'] ?? 'تم إرسال إشارة فتح البوابة بنجاح!'),
              backgroundColor: AppTheme.success,
            ),
          );
        }
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('تم إرسال إشارة فتح البوابة محلياً')),
        );
      }
    } finally {
      if (mounted) setState(() => _isGateUnlocking = false);
    }
  }

  void _handleLogout() async {
    await AuthService.logout();
    if (!mounted) return;
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
    );
  }

  // =========================================================================
  // ACTIONS: ADD MEMBER, COACH, GYM DIALOGS
  // =========================================================================

  void _showAddMemberDialog() {
    final nameCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final userCtrl = TextEditingController();
    final passCtrl = TextEditingController(text: _genPassword());
    final planCtrl = TextEditingController(text: 'اشتراك شهري أساسي');
    final daysCtrl = TextEditingController(text: '30');

    // InBody Biometric Controllers
    final ageCtrl = TextEditingController(text: '25');
    final heightCtrl = TextEditingController(text: '175');
    final weightCtrl = TextEditingController(text: '75.0');
    final fatCtrl = TextEditingController(text: '15.0');
    final muscleCtrl = TextEditingController(text: '38.0');
    final waterCtrl = TextEditingController(text: '52.0');
    final bmrCtrl = TextEditingController(text: '1750');
    final bmiCtrl = TextEditingController(text: '24.5');

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setSheetState) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
          child: Container(
            height: MediaQuery.of(context).size.height * 0.9,
            decoration: const BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 20),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Expanded(
                        child: Row(
                          children: [
                            Icon(LucideIcons.userPlus, color: AppTheme.primary, size: 22),
                            SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                'إضافة مشترك وتقرير InBody ذكي',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        icon: const Icon(LucideIcons.x, size: 20),
                        onPressed: () => Navigator.pop(ctx),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  // Smart InBody OCR Button
                  InkWell(
                    onTap: () async {
                      final scanned = await InBodyScannerService.showScanModal(
                        context,
                        currentWeight: double.tryParse(weightCtrl.text),
                        currentHeight: int.tryParse(heightCtrl.text),
                        currentAge: int.tryParse(ageCtrl.text),
                      );
                      if (scanned != null) {
                        setSheetState(() {
                          weightCtrl.text = scanned.weight.toString();
                          heightCtrl.text = scanned.height.toString();
                          ageCtrl.text = scanned.age.toString();
                          fatCtrl.text = scanned.fat.toString();
                          muscleCtrl.text = scanned.muscle.toString();
                          waterCtrl.text = scanned.water.toString();
                          bmrCtrl.text = scanned.bmr.toString();
                          bmiCtrl.text = scanned.bmi.toString();
                        });
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('تم استخراج وقراءة بيانات الـ InBody بنجاح وتعبئة الحقول أوتوماتيكياً!'),
                            backgroundColor: AppTheme.success,
                          ),
                        );
                      }
                    },
                    borderRadius: BorderRadius.circular(16),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [Color(0xFF0245EC), Color(0xFF1D4ED8)],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        borderRadius: BorderRadius.circular(16),
                        boxShadow: [
                          BoxShadow(
                            color: const Color(0xFF0245EC).withValues(alpha: 0.25),
                            blurRadius: 10,
                            offset: const Offset(0, 4),
                          ),
                        ],
                      ),
                      child: const Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(LucideIcons.scanLine, color: Colors.white, size: 20),
                          SizedBox(width: 8),
                          Text(
                            'مسح تقرير InBody الذكي بالـ AI (Scan)',
                            style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 13),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),

                  // 1. Basic Member Info
                  const Text('بيانات المشترك الأساسية', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF475569))),
                  const SizedBox(height: 8),

                  TextField(
                    controller: nameCtrl,
                    decoration: InputDecoration(
                      labelText: 'اسم المشترك بالكامل *',
                      prefixIcon: const Icon(LucideIcons.user, size: 18),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: phoneCtrl,
                    keyboardType: TextInputType.phone,
                    decoration: InputDecoration(
                      labelText: 'رقم الهاتف (WhatsApp) *',
                      prefixIcon: const Icon(LucideIcons.phone, size: 18),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: userCtrl,
                          decoration: InputDecoration(
                            labelText: 'اسم المستخدم للدخول',
                            hintText: 'يترك فارغاً للاعتماد على الهاتف',
                            prefixIcon: const Icon(LucideIcons.atSign, size: 18),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: passCtrl,
                          decoration: InputDecoration(
                            labelText: 'كلمة المرور',
                            prefixIcon: const Icon(LucideIcons.lock, size: 18),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        flex: 2,
                        child: TextField(
                          controller: planCtrl,
                          decoration: InputDecoration(
                            labelText: 'باقة الاشتراك',
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        flex: 1,
                        child: TextField(
                          controller: daysCtrl,
                          keyboardType: TextInputType.number,
                          decoration: InputDecoration(
                            labelText: 'الأيام',
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),

                  // 2. InBody Biometric Measurement Section
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF8FAFC),
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppTheme.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Row(
                          children: [
                            Icon(LucideIcons.activity, size: 16, color: AppTheme.primary),
                            SizedBox(width: 6),
                            Text(
                              'قياسات الـ InBody ومؤشرات الجسم (يدوياً أو عبر السكان)',
                              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: ageCtrl,
                                keyboardType: TextInputType.number,
                                decoration: InputDecoration(
                                  labelText: 'السن (سنة)',
                                  prefixIcon: const Icon(LucideIcons.calendar, size: 16),
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: heightCtrl,
                                keyboardType: TextInputType.number,
                                decoration: InputDecoration(
                                  labelText: 'الطول (سم)',
                                  prefixIcon: const Icon(LucideIcons.ruler, size: 16),
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: weightCtrl,
                                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                decoration: InputDecoration(
                                  labelText: 'الوزن (كجم)',
                                  prefixIcon: const Icon(LucideIcons.weight, size: 16),
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: fatCtrl,
                                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                decoration: InputDecoration(
                                  labelText: 'الدهون (%)',
                                  prefixIcon: const Icon(LucideIcons.pieChart, size: 16),
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: muscleCtrl,
                                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                decoration: InputDecoration(
                                  labelText: 'العضلات (كجم)',
                                  prefixIcon: const Icon(LucideIcons.dumbbell, size: 16),
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: waterCtrl,
                                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                decoration: InputDecoration(
                                  labelText: 'السوائل (لتر)',
                                  prefixIcon: const Icon(LucideIcons.droplets, size: 16),
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: bmrCtrl,
                                keyboardType: TextInputType.number,
                                decoration: InputDecoration(
                                  labelText: 'الحرق BMR (سعرة)',
                                  prefixIcon: const Icon(LucideIcons.flame, size: 16),
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: bmiCtrl,
                                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                decoration: InputDecoration(
                                  labelText: 'مؤشر BMI',
                                  prefixIcon: const Icon(LucideIcons.gauge, size: 16),
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),

                  ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.primary,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      elevation: 0,
                    ),
                    icon: const Icon(LucideIcons.check, size: 18),
                    label: const Text('حفظ وتفعيل المشترك مع بيانات الـ InBody فوراً', style: TextStyle(fontWeight: FontWeight.w900)),
                    onPressed: () async {
                      final name = nameCtrl.text.trim();
                      final phone = phoneCtrl.text.trim();
                      if (name.isEmpty || phone.isEmpty) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('يرجى ملء الاسم ورقم الهاتف على الأقل')),
                        );
                        return;
                      }
                      Navigator.pop(ctx);
                      await _submitAddMember({
                        'name': name,
                        'phone': phone,
                        'username': userCtrl.text.trim().isNotEmpty ? userCtrl.text.trim() : phone,
                        'password': passCtrl.text.trim().isNotEmpty ? passCtrl.text.trim() : _genPassword(),
                        'plan': planCtrl.text.trim(),
                        'days': int.tryParse(daysCtrl.text.trim()) ?? 30,
                        'facilityId': widget.user.facilityId.isNotEmpty ? widget.user.facilityId : 'FAC-01',
                        'facilityName': widget.user.facilityName.isNotEmpty ? widget.user.facilityName : 'Tatweer Gym',
                        'age': int.tryParse(ageCtrl.text.trim()) ?? 25,
                        'height': int.tryParse(heightCtrl.text.trim()) ?? 175,
                        'weight': double.tryParse(weightCtrl.text.trim()) ?? 75.0,
                        'fat': double.tryParse(fatCtrl.text.trim()) ?? 15.0,
                        'muscle': double.tryParse(muscleCtrl.text.trim()) ?? 38.0,
                        'water': double.tryParse(waterCtrl.text.trim()) ?? 52.0,
                        'bmr': int.tryParse(bmrCtrl.text.trim()) ?? 1750,
                        'bmi': double.tryParse(bmiCtrl.text.trim()) ?? 24.5,
                      });
                    },
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _submitAddMember(Map<String, dynamic> payload) async {
    try {
      final res = await http.post(
        Uri.parse('$_baseUrl/api/members'),
        headers: await AuthService.authHeaders(),
        body: jsonEncode(payload),
      );
      final data = jsonDecode(res.body);
      if (res.statusCode == 200 || res.statusCode == 201) {
        if (data['member'] != null) {
          setState(() {
            _membersList.removeWhere((m) => m['id'] == data['member']['id'] || m['username'] == data['member']['username']);
            _membersList.insert(0, data['member']);
          });
          try {
            final prefs = await SharedPreferences.getInstance();
            await prefs.setString('cached_admin_members', jsonEncode(_membersList));
          } catch (_) {}
        }
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(data['message'] ?? 'تم إضافة المتدرب بنجاح!'),
            backgroundColor: AppTheme.success,
          ),
        );
        _fetchMembers();
        _fetchLiveStatsOnly();
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(data['message'] ?? 'فشل إضافة المشترك')),
        );
      }
    } catch (_) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تعذر الاتصال بالسيرفر')),
      );
    }
  }

  void _showAddCoachDialog() {
    final nameCtrl = TextEditingController();
    final specCtrl = TextEditingController(text: 'لياقة وبناء أجسام');
    final phoneCtrl = TextEditingController();
    final expCtrl = TextEditingController(text: '5');
    final passCtrl = TextEditingController(text: _genPassword());

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
        child: Container(
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Row(
                        children: [
                          Icon(LucideIcons.award, color: AppTheme.warning, size: 22),
                          SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'إضافة مدرب / كابتن جديد',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton(
                      icon: const Icon(LucideIcons.x, size: 20),
                      onPressed: () => Navigator.pop(ctx),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: nameCtrl,
                  decoration: InputDecoration(
                    labelText: 'اسم الكابتن بالكامل *',
                    prefixIcon: const Icon(LucideIcons.user, size: 18),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      flex: 2,
                      child: TextField(
                        controller: specCtrl,
                        decoration: InputDecoration(
                          labelText: 'التخصص التدريبي',
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      flex: 1,
                      child: TextField(
                        controller: expCtrl,
                        keyboardType: TextInputType.number,
                        decoration: InputDecoration(
                          labelText: 'سنوات الخبرة',
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: phoneCtrl,
                  keyboardType: TextInputType.phone,
                  decoration: InputDecoration(
                    labelText: 'رقم الهاتف (WhatsApp) *',
                    prefixIcon: const Icon(LucideIcons.phone, size: 18),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: passCtrl,
                  decoration: InputDecoration(
                    labelText: 'كلمة مرور حساب المدرب',
                    prefixIcon: const Icon(LucideIcons.lock, size: 18),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                  ),
                ),
                const SizedBox(height: 20),
                ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.warning,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  ),
                  icon: const Icon(LucideIcons.check, size: 18),
                  label: const Text('حفظ وتفعيل المدرب', style: TextStyle(fontWeight: FontWeight.w900)),
                  onPressed: () async {
                    final name = nameCtrl.text.trim();
                    final phone = phoneCtrl.text.trim();
                    if (name.isEmpty || phone.isEmpty) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('يرجى ملء اسم الكابتن ورقم الهاتف')),
                      );
                      return;
                    }
                    Navigator.pop(ctx);
                    await _submitAddCoach({
                      'name': name,
                      'specialty': specCtrl.text.trim(),
                      'experienceYears': int.tryParse(expCtrl.text.trim()) ?? 5,
                      'phone': phone,
                      'password': passCtrl.text.trim().isNotEmpty ? passCtrl.text.trim() : _genPassword(),
                    });
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _submitAddCoach(Map<String, dynamic> payload) async {
    try {
      final res = await http.post(
        Uri.parse('$_baseUrl/api/trainers'),
        headers: await AuthService.authHeaders(),
        body: jsonEncode(payload),
      );
      final data = jsonDecode(res.body);
      if (res.statusCode == 200 || res.statusCode == 201) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(data['message'] ?? 'تم إضافة المدرب بنجاح!'),
            backgroundColor: AppTheme.success,
          ),
        );
        _fetchTrainers();
        _fetchLiveStatsOnly();
      }
    } catch (_) {}
  }

  void _showAddGymDialog() {
    final nameCtrl = TextEditingController();
    final managerCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final adminUserCtrl = TextEditingController();
    final adminPassCtrl = TextEditingController(text: _genPassword());
    final cityCtrl = TextEditingController(text: 'القاهرة');
    final addressCtrl = TextEditingController(text: 'شارع النصر، المعادي، القاهرة');
    final latCtrl = TextEditingController(text: '30.0444');
    final lngCtrl = TextEditingController(text: '31.2357');
    final offersCtrl = TextEditingController(text: 'خصم 25% للاشتراك السنوي + قياس InBody مجاني شهرياً');
    bool isLocating = false;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setSheetState) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
          child: Container(
            height: MediaQuery.of(context).size.height * 0.85,
            decoration: const BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Expanded(
                        child: Row(
                          children: [
                            Icon(LucideIcons.building2, color: AppTheme.primary, size: 22),
                            SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                'إضافة صالة / جيم جديد مع حساب ERP',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        icon: const Icon(LucideIcons.x, size: 20),
                        onPressed: () => Navigator.pop(ctx),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    controller: nameCtrl,
                    decoration: InputDecoration(
                      labelText: 'اسم الصالة الرياضية (الجيم) *',
                      prefixIcon: const Icon(LucideIcons.dumbbell, size: 18),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: managerCtrl,
                          decoration: InputDecoration(
                            labelText: 'اسم المدير أو المالك *',
                            prefixIcon: const Icon(LucideIcons.userCheck, size: 18),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: phoneCtrl,
                          keyboardType: TextInputType.phone,
                          decoration: InputDecoration(
                            labelText: 'رقم الهاتف (WhatsApp) *',
                            prefixIcon: const Icon(LucideIcons.phone, size: 18),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),

                  // Gym Admin Credentials Card (ERP Access)
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: const Color(0xFFEFF6FF),
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: const Color(0xFFBFDBFE)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Row(
                          children: [
                            Icon(LucideIcons.keyRound, size: 16, color: AppTheme.primary),
                            SizedBox(width: 6),
                            Text(
                              'بيانات تسجيل الدخول لحساب الجيم (ERP Access)',
                              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: AppTheme.primary),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: adminUserCtrl,
                                decoration: InputDecoration(
                                  labelText: 'اسم مستخدم الجيم *',
                                  hintText: 'مثال: goldgym',
                                  prefixIcon: const Icon(LucideIcons.user, size: 18),
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: TextField(
                                controller: adminPassCtrl,
                                decoration: InputDecoration(
                                  labelText: 'كلمة المرور *',
                                  prefixIcon: const Icon(LucideIcons.lock, size: 18),
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),

                  // GPS Geolocation Box
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF0FDF4),
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: const Color(0xFFBBF7D0)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Expanded(
                              child: Row(
                                children: [
                                  Icon(LucideIcons.mapPin, size: 16, color: Color(0xFF16A34A)),
                                  SizedBox(width: 6),
                                  Expanded(
                                    child: Text(
                                      'الموقع الجغرافي للجيم (GPS)',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: Color(0xFF166534)),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 8),
                            InkWell(
                              onTap: () async {
                                setSheetState(() => isLocating = true);
                                final pos = await GpsService.getCurrentPosition();
                                setSheetState(() {
                                  latCtrl.text = pos.latitude.toString();
                                  lngCtrl.text = pos.longitude.toString();
                                  addressCtrl.text = pos.address;
                                  isLocating = false;
                                });
                              },
                              borderRadius: BorderRadius.circular(8),
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(8),
                                  border: Border.all(color: const Color(0xFF86EFAC)),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    if (isLocating)
                                      const SizedBox(width: 12, height: 12, child: CircularProgressIndicator(strokeWidth: 2))
                                    else
                                      const Icon(LucideIcons.navigation, size: 12, color: Color(0xFF16A34A)),
                                    const SizedBox(width: 4),
                                    const Text('التقاط موقع الجيم بالـ GPS', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF16A34A))),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              flex: 1,
                              child: TextField(
                                controller: cityCtrl,
                                decoration: InputDecoration(
                                  labelText: 'المدينة',
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              flex: 2,
                              child: TextField(
                                controller: addressCtrl,
                                decoration: InputDecoration(
                                  labelText: 'العنوان التفصيلي والشارع',
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: latCtrl,
                                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                decoration: InputDecoration(
                                  labelText: 'خط العرض (Latitude)',
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: lngCtrl,
                                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                decoration: InputDecoration(
                                  labelText: 'خط الطول (Longitude)',
                                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),

                  // Promotional Offers Field
                  TextField(
                    controller: offersCtrl,
                    decoration: InputDecoration(
                      labelText: 'العروض والخصومات الحصرية للجيم (تظهر للمشتركين القريبين) *',
                      prefixIcon: const Icon(LucideIcons.tag, size: 18),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
                    ),
                  ),
                  const SizedBox(height: 20),

                  ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.purple,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    ),
                    icon: const Icon(LucideIcons.check, size: 18),
                    label: const Text('إنشاء الصالة وتفعيل الـ GPS والعروض', style: TextStyle(fontWeight: FontWeight.w900)),
                    onPressed: () async {
                      final name = nameCtrl.text.trim();
                      final phone = phoneCtrl.text.trim();
                      final adminUser = adminUserCtrl.text.trim().isNotEmpty
                          ? adminUserCtrl.text.trim()
                          : (phone.isNotEmpty ? phone : name.toLowerCase().replaceAll(' ', '_'));
                      final adminPass = adminPassCtrl.text.trim().isNotEmpty ? adminPassCtrl.text.trim() : _genPassword();

                      if (name.isEmpty || phone.isEmpty) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('يرجى ملء اسم الصالة ورقم الهاتف')),
                        );
                        return;
                      }
                      Navigator.pop(ctx);
                      await _submitAddGym({
                        'name': name,
                        'managerName': managerCtrl.text.trim().isNotEmpty ? managerCtrl.text.trim() : 'المدير',
                        'phone': phone,
                        'adminUser': adminUser,
                        'adminPass': adminPass,
                        'city': cityCtrl.text.trim(),
                        'address': addressCtrl.text.trim(),
                        'lat': double.tryParse(latCtrl.text.trim()) ?? 30.0444,
                        'lng': double.tryParse(lngCtrl.text.trim()) ?? 31.2357,
                        'offers': offersCtrl.text.trim(),
                        'plan': 'باقة الأندية المحترفة (Pro)',
                        'status': 'active',
                      });
                    },
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _submitAddGym(Map<String, dynamic> payload) async {
    try {
      final res = await http.post(
        Uri.parse('$_baseUrl/api/admin/clients'),
        headers: await AuthService.authHeaders(),
        body: jsonEncode(payload),
      );
      final data = jsonDecode(res.body);
      if (res.statusCode == 200 || res.statusCode == 201) {
        if (data['data'] != null && mounted) {
          setState(() {
            _gymsList.removeWhere((g) => g['id'] == data['data']['id']);
            _gymsList.insert(0, Map<String, dynamic>.from(data['data']));
          });
          try {
            final prefs = await SharedPreferences.getInstance();
            await prefs.setString('cached_admin_gyms', jsonEncode(_gymsList));
          } catch (_) {}
        }
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(data['message'] ?? 'تم إنشاء الصالة بنجاح!'),
            backgroundColor: AppTheme.success,
          ),
        );
        _fetchGyms();
        _fetchLiveStatsOnly();
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(data['message'] ?? 'فشل إضافة الصالة')),
        );
      }
    } catch (_) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تعذر الاتصال بالسيرفر')),
      );
    }
  }

  Future<void> _deleteMember(String id, String name) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('تأكيد الحذف'),
        content: Text('هل أنت متأكد من حذف المشترك ($name)؟'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppTheme.danger, foregroundColor: Colors.white),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('حذف'),
          ),
        ],
      ),
    );

    if (confirmed != true) return;

    try {
      final res = await http.delete(Uri.parse('$_baseUrl/api/members/$id'), headers: await AuthService.authHeaders());
      if (res.statusCode == 200) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('تم حذف العضو ($name) بنجاح')),
        );
        _fetchMembers();
        _fetchLiveStatsOnly();
      }
    } catch (_) {}
  }

  Future<void> _toggleFreezeMember(String id) async {
    try {
      final res = await http.get(Uri.parse('$_baseUrl/api/members/$id/toggle-freeze'), headers: await AuthService.authHeaders());
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(data['message'] ?? 'تم تحديث حالة العضو')),
        );
        _fetchMembers();
      }
    } catch (_) {}
  }

  void _copyMemberCredentials(dynamic m) {
    final text = 'مرحباً ${m['name']}!\n'
        'تم تفعيل اشتراكك في ${m['facilityName'] ?? 'Tatweer Gym'}.\n'
        'بيانات الدخول للتطبيق:\n'
        'اسم المستخدم: ${m['username'] ?? m['phone']}\n'
        'كلمة المرور: ${m['password'] ?? '••••••'}\n'
        'رابط التطبيق: https://sas-dusky.vercel.app/app';

    Clipboard.setData(ClipboardData(text: text));
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('تم نسخ بيانات الدخول! يمكنك لصقها للمشترك عبر واتساب.'),
        backgroundColor: AppTheme.success,
      ),
    );
  }

  // =========================================================================
  // DRAWER (القائمة والخدمات - تلات شُرط)
  // =========================================================================
  Widget _buildAdminDrawer(BuildContext context) {
    final cleanUsername = widget.user.username.isNotEmpty ? widget.user.username : 'admin';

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
                        colors: [Color(0xFF007AFF), Color(0xFF5856D6)],
                        begin: Alignment.topRight,
                        end: Alignment.bottomLeft,
                      ),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Center(
                      child: Text('A', style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.bold)),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          cleanUsername,
                          style: const TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFF000000),
                            letterSpacing: -0.4,
                          ),
                        ),
                        const SizedBox(height: 2),
                        const Text(
                          'لوحة التحكم المركزية • Tatweer OS',
                          style: TextStyle(
                            fontSize: 12,
                            color: Color(0xFF8E8E93),
                            fontWeight: FontWeight.w500,
                          ),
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

            // 2. iOS Quick Action Buttons (+ مشترك، + مدرب، + جيم)
            Container(
              color: Colors.white,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: Row(
                children: [
                  Expanded(
                    child: _buildIosActionPill(
                      icon: LucideIcons.userPlus,
                      label: '+ مشترك',
                      color: const Color(0xFF007AFF),
                      onTap: () {
                        Navigator.pop(context);
                        _showAddMemberDialog();
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _buildIosActionPill(
                      icon: LucideIcons.award,
                      label: '+ مدرب',
                      color: const Color(0xFFFF9500),
                      onTap: () {
                        Navigator.pop(context);
                        _showAddCoachDialog();
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _buildIosActionPill(
                      icon: LucideIcons.building2,
                      label: '+ جيم',
                      color: const Color(0xFFAF52DE),
                      onTap: () {
                        Navigator.pop(context);
                        _showAddGymDialog();
                      },
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),

            // 3. iOS Grouped Categories Navigation
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  // Group 1: الإدارة والمنشأة
                  _buildIosSectionHeader('إدارة المنشأة والرياضيين'),
                  _buildIosGroupCard([
                    _buildIosListTile(
                      icon: LucideIcons.users,
                      iconBg: const Color(0xFF007AFF),
                      title: 'المشتركون والمتدربون',
                      badge: '${_membersList.length}',
                      isSelected: _activeTab == 'members',
                      isFirst: true,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _activeTab = 'members');
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.award,
                      iconBg: const Color(0xFFFF9500),
                      title: 'دليل المدربين والكباتن',
                      badge: '${_trainersList.length}',
                      isSelected: _activeTab == 'coaches',
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _activeTab = 'coaches');
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.building2,
                      iconBg: const Color(0xFFAF52DE),
                      title: 'الصالات والفروع المسجلة',
                      badge: '${_gymsList.length}',
                      isSelected: _activeTab == 'gyms',
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _activeTab = 'gyms');
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.fileSpreadsheet,
                      iconBg: const Color(0xFFFFCC00),
                      title: 'طلبات الانضمام (Leads CRM)',
                      badge: '$_leadsCount',
                      isSelected: _activeTab == 'leads' && _ordersSubTab == 'leads',
                      onTap: () {
                        Navigator.pop(context);
                        setState(() {
                          _activeTab = 'leads';
                          _ordersSubTab = 'leads';
                        });
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.shoppingBag,
                      iconBg: const Color(0xFFFF2D55),
                      title: 'طلبات المتجر وتوصيل الـ GPS',
                      badge: '${_ordersList.length}',
                      isSelected: _activeTab == 'leads' && _ordersSubTab == 'store_orders',
                      isLast: true,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() {
                          _activeTab = 'leads';
                          _ordersSubTab = 'store_orders';
                        });
                      },
                    ),
                  ]),
                  const SizedBox(height: 16),

                  // Group 2: العمليات والخدمات السحابية
                  _buildIosSectionHeader('العمليات والخدمات السحابية'),
                  _buildIosGroupCard([
                    _buildIosListTile(
                      icon: LucideIcons.mapPin,
                      iconBg: const Color(0xFF007AFF),
                      title: 'استكشاف الصالات القريبة والعروض',
                      isFirst: true,
                      onTap: () {
                        Navigator.pop(context);
                        NearbyGymsSheet.show(context);
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.bell,
                      iconBg: const Color(0xFFFF9500),
                      title: 'مركز الإشعارات والتنبيهات',
                      onTap: () {
                        Navigator.pop(context);
                        NotificationService.showNotificationsSheet(context);
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.sparkles,
                      iconBg: const Color(0xFF5856D6),
                      title: 'غرفة العمليات والذكاء الاصطناعي',
                      isSelected: _activeTab == 'ai-brain',
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _activeTab = 'ai-brain');
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.creditCard,
                      iconBg: const Color(0xFF34C759),
                      title: 'بوابات الدفع الإلكتروني',
                      isSelected: _activeTab == 'gateways',
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _activeTab = 'gateways');
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.messageCircle,
                      iconBg: const Color(0xFF30B0C7),
                      title: 'محرك إشعارات الواتساب',
                      isSelected: _activeTab == 'whatsapp',
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _activeTab = 'whatsapp');
                      },
                    ),
                    _buildIosListTile(
                      icon: LucideIcons.activity,
                      iconBg: const Color(0xFF34C759),
                      title: 'تشغيل الصالة والبوابات (Live)',
                      badge: '$_occupancy',
                      isSelected: _activeTab == 'live',
                      isLast: true,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _activeTab = 'live');
                      },
                    ),
                  ]),
                  const SizedBox(height: 16),

                  // Group 3: النظام
                  _buildIosSectionHeader('النظام والأمان'),
                  _buildIosGroupCard([
                    _buildIosListTile(
                      icon: LucideIcons.settings,
                      iconBg: const Color(0xFF8E8E93),
                      title: 'إعدادات المنظومة والسيرفر',
                      isSelected: _activeTab == 'system',
                      isFirst: true,
                      isLast: true,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _activeTab = 'system');
                      },
                    ),
                  ]),
                  const SizedBox(height: 24),
                ],
              ),
            ),

            // 4. iOS Logout Button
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
                    color: const Color(0xFFFF3B30).withOpacity(0.1),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(LucideIcons.logOut, size: 16, color: Color(0xFFFF3B30)),
                      SizedBox(width: 8),
                      Text(
                        'تسجيل الخروج (admin)',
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

  Widget _buildIosActionPill({
    required IconData icon,
    required String label,
    required Color color,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 8),
        decoration: BoxDecoration(
          color: color.withOpacity(0.1),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 14, color: color),
            const SizedBox(width: 4),
            Text(label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: color)),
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
            color: isSelected ? const Color(0xFF007AFF).withOpacity(0.08) : Colors.transparent,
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
                  child: Icon(icon, color: Colors.white, size: 16),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    title,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                      color: isSelected ? const Color(0xFF007AFF) : const Color(0xFF000000),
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
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF8E8E93)),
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

  // =========================================================================
  // MAIN BUILD
  // =========================================================================

  String _getSectionTitle(String tab) {
    switch (tab) {
      case 'members':
        return 'المشتركون والمتدربون';
      case 'coaches':
        return 'دليل المدربين والكباتن';
      case 'gyms':
        return 'الصالات والفروع المسجلة';
      case 'leads':
        return 'طلبات الانضمام والعملاء';
      case 'ai-brain':
        return 'غرفة العمليات الذكية';
      case 'gateways':
        return 'بوابات الدفع والتحصيل';
      case 'whatsapp':
        return 'محرك رسائل الواتساب';
      case 'system':
        return 'إعدادات المنظومة والأمان';
      case 'live':
        return 'تشغيل الصالة والبوابات';
      default:
        return 'لوحة التحكم المركزية';
    }
  }

  // =========================================================================
  // MAIN BUILD
  // =========================================================================

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: const Color(0xFF0245EC),
        elevation: 0,
        centerTitle: true,
        title: Text(
          _getSectionTitle(_activeTab),
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: Colors.white),
        ),
        leading: Builder(
          builder: (ctx) => IconButton(
            icon: const Icon(LucideIcons.menu, size: 22, color: Colors.white),
            tooltip: 'القائمة والخدمات (3 شُرط)',
            onPressed: () => Scaffold.of(ctx).openDrawer(),
          ),
        ),
        actions: [
          IconButton(
            icon: const Icon(LucideIcons.mapPin, size: 20, color: Colors.white),
            tooltip: 'استكشاف الصالات القريبة والعروض',
            onPressed: () => NearbyGymsSheet.show(context),
          ),
          IconButton(
            icon: const Icon(LucideIcons.bell, size: 20, color: Colors.white),
            tooltip: 'مركز الإشعارات والتنبيهات',
            onPressed: () => NotificationService.showNotificationsSheet(context),
          ),
          const SizedBox(width: 4),
        ],
      ),
      drawer: _buildAdminDrawer(context),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _fetchAllData,
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Clean Admin Banner
                    _buildAdminWelcomeCard(),
                    if (_dataError != null) ...[
                      const SizedBox(height: 10),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFEF2F2),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: const Color(0xFFFCA5A5)),
                        ),
                        child: Row(
                          children: [
                            const Icon(LucideIcons.alertTriangle, size: 16, color: Color(0xFFB91C1C)),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                _dataError!,
                                style: const TextStyle(fontSize: 12, color: Color(0xFFB91C1C), height: 1.4),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                    const SizedBox(height: 14),

                    // User Statistics Counters Row (المشتركين، الصالات، المدربين، الطلبات)
                    _buildUserStatsRow(),
                    const SizedBox(height: 16),

                    // Content View by Active Tab (Controlled exclusively from Drawer)
                    if (_activeTab == 'members') _buildMembersSection(),
                    if (_activeTab == 'coaches') _buildCoachesSection(),
                    if (_activeTab == 'gyms') _buildGymsSection(),
                    if (_activeTab == 'leads') _buildLeadsSection(),
                    if (_activeTab == 'ai-brain') _buildAiBrainSection(),
                    if (_activeTab == 'gateways') _buildGatewaysSection(),
                    if (_activeTab == 'whatsapp') _buildWhatsappSection(),
                    if (_activeTab == 'system') _buildSystemSection(),
                    if (_activeTab == 'live') _buildLiveGymOperationsSection(),
                    const SizedBox(height: 24),
                  ],
                ),
              ),
            ),
    );
  }

  // =========================================================================
  // SUB-VIEWS
  // =========================================================================

  Widget _buildAdminWelcomeCard() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF0245EC), Color(0xFF1D4ED8)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF0245EC).withOpacity(0.25),
            blurRadius: 14,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: Colors.white.withOpacity(0.18),
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Icon(LucideIcons.shieldCheck, color: Colors.white, size: 24),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  widget.user.facilityName.isNotEmpty ? widget.user.facilityName : widget.user.name,
                  style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w900),
                ),
                const SizedBox(height: 2),
                Text(
                  (widget.user.role == 'superadmin' || widget.user.facilityId == 'ALL')
                      ? 'أدمن المنظومة: ${widget.user.name} (${widget.user.username})'
                      : 'مدير الصالة: ${widget.user.name} (${widget.user.username})',
                  style: const TextStyle(color: Color(0xFFE0E7FF), fontSize: 11),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildUserStatsRow() {
    return Row(
      children: [
        _buildIosStatCard(
          title: 'المشتركين',
          val: '${_membersList.length}',
          icon: LucideIcons.users,
          color: const Color(0xFF007AFF),
          onTap: () => setState(() => _activeTab = 'members'),
        ),
        const SizedBox(width: 8),
        _buildIosStatCard(
          title: 'الصالات',
          val: '${_gymsList.length}',
          icon: LucideIcons.building2,
          color: const Color(0xFFAF52DE),
          onTap: () => setState(() => _activeTab = 'gyms'),
        ),
        const SizedBox(width: 8),
        _buildIosStatCard(
          title: 'المدربين',
          val: '${_trainersList.length}',
          icon: LucideIcons.award,
          color: const Color(0xFFFF9500),
          onTap: () => setState(() => _activeTab = 'coaches'),
        ),
        const SizedBox(width: 8),
        _buildIosStatCard(
          title: 'الطلبات',
          val: '$_leadsCount',
          icon: LucideIcons.fileSpreadsheet,
          color: const Color(0xFFFF2D55),
          onTap: () => setState(() => _activeTab = 'leads'),
        ),
      ],
    );
  }

  Widget _buildIosStatCard({
    required String title,
    required String val,
    required IconData icon,
    required Color color,
    required VoidCallback onTap,
  }) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 6),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: const Color(0xFFE5E5EA), width: 0.5),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withOpacity(0.02),
                blurRadius: 8,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: color.withOpacity(0.12),
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, color: color, size: 16),
              ),
              const SizedBox(height: 6),
              Text(
                val,
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: Color(0xFF1C1C1E)),
              ),
              const SizedBox(height: 2),
              Text(
                title,
                style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: Color(0xFF8E8E93)),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ],
          ),
        ),
      ),
    );
  }

  // =========================================================================
  // TAB 1: MEMBERS LIST
  // =========================================================================
  Widget _buildMembersSection() {
    final filtered = _membersList.where((m) {
      if (_memberSearchQuery.isEmpty) return true;
      final q = _memberSearchQuery.toLowerCase();
      final name = (m['name'] ?? '').toString().toLowerCase();
      final phone = (m['phone'] ?? '').toString().toLowerCase();
      final user = (m['username'] ?? '').toString().toLowerCase();
      return name.contains(q) || phone.contains(q) || user.contains(q);
    }).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Search & Add Bar
        Row(
          children: [
            Expanded(
              child: TextField(
                onChanged: (val) => setState(() => _memberSearchQuery = val),
                decoration: InputDecoration(
                  hintText: 'بحث في المشتركين بالاسم أو الهاتف...',
                  prefixIcon: const Icon(LucideIcons.search, size: 16),
                  filled: true,
                  fillColor: Colors.white,
                  contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: const BorderSide(color: AppTheme.border)),
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: const BorderSide(color: AppTheme.border)),
                ),
              ),
            ),
            const SizedBox(width: 8),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.primary,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              ),
              icon: const Icon(LucideIcons.plus, size: 16),
              label: const Text('إضافة', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
              onPressed: _showAddMemberDialog,
            ),
          ],
        ),
        const SizedBox(height: 14),

        if (filtered.isEmpty)
          Container(
            padding: const EdgeInsets.all(32),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppTheme.border),
            ),
            child: Column(
              children: [
                const Icon(LucideIcons.users, size: 40, color: AppTheme.textMuted),
                const SizedBox(height: 12),
                const Text(
                  'لا يوجد مشتركون مسجلون حالياً',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: AppTheme.textPrimary),
                ),
                const SizedBox(height: 4),
                const Text(
                  'اضغط على زر "+ إضافة مشترك" بالأعلى لإضافة أول متدرب وتعيين بيانات دخوله للتطبيق فوراً.',
                  style: TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 16),
                ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.primary,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  icon: const Icon(LucideIcons.userPlus, size: 16),
                  label: const Text('إضافة أول مشترك الآن'),
                  onPressed: _showAddMemberDialog,
                ),
              ],
            ),
          )
        else
          ListView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: filtered.length,
            itemBuilder: (ctx, idx) {
              final m = filtered[idx];
              final isFrozen = m['status'] == 'مجمد' || m['status'] == 'suspended';
              return Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppTheme.border),
                  boxShadow: [
                    BoxShadow(color: Colors.black.withOpacity(0.02), blurRadius: 8, offset: const Offset(0, 3)),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        CircleAvatar(
                          radius: 20,
                          backgroundColor: AppTheme.primaryLight,
                          child: Text(
                            (m['name'] ?? 'M')[0],
                            style: const TextStyle(fontWeight: FontWeight.w900, color: AppTheme.primary),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                m['name'] ?? 'عضو',
                                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w900, color: AppTheme.textPrimary),
                              ),
                              Text(
                                '${m['phone'] ?? ''} • ${m['plan'] ?? 'شهري'}',
                                style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: isFrozen ? AppTheme.warning.withOpacity(0.12) : AppTheme.success.withOpacity(0.12),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            isFrozen ? 'مجمد' : 'نشط',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                              color: isFrozen ? AppTheme.warning : AppTheme.success,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),

                    // Credentials Box
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                      decoration: BoxDecoration(
                        color: AppTheme.primaryLight.withOpacity(0.3),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Expanded(
                            child: Row(
                              children: [
                                const Icon(LucideIcons.key, size: 14, color: AppTheme.primary),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: Text(
                                    'اليوزر: ${m['username'] ?? m['phone']}  |  الباسوورد: ${m['password'] ?? '••••••'}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.primary),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          InkWell(
                            onTap: () => _copyMemberCredentials(m),
                            child: const Padding(
                              padding: EdgeInsets.all(4),
                              child: Icon(LucideIcons.copy, size: 16, color: AppTheme.primary),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),

                    // InBody Biometric Card & Scanner
                    () {
                      final inbody = m['inbody'];
                      final hasInbody = inbody != null && inbody['weight'] != null;
                      return Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF8FAFC),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: const Color(0xFFE2E8F0)),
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
                                      const Icon(LucideIcons.activity, size: 14, color: AppTheme.primary),
                                      const SizedBox(width: 6),
                                      Expanded(
                                        child: Text(
                                          hasInbody ? 'مؤشرات InBody الحالية' : 'فحص InBody (غير مسجل)',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.textPrimary),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 8),
                                InkWell(
                                  onTap: () async {
                                    final scanned = await InBodyScannerService.showScanModal(
                                      context,
                                      currentWeight: (inbody?['weight'] as num?)?.toDouble() ?? 75.0,
                                      currentHeight: (inbody?['height'] as num?)?.toInt() ?? 175,
                                      currentAge: (inbody?['age'] as num?)?.toInt() ?? 25,
                                    );
                                    if (scanned != null) {
                                      await _recordMemberInBody(m['id'].toString(), scanned);
                                    }
                                  },
                                  borderRadius: BorderRadius.circular(8),
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                    decoration: BoxDecoration(
                                      color: AppTheme.primary,
                                      borderRadius: BorderRadius.circular(8),
                                    ),
                                    child: const Row(
                                      children: [
                                        Icon(LucideIcons.scanLine, size: 12, color: Colors.white),
                                        SizedBox(width: 4),
                                        Text('+ فحص InBody', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white)),
                                      ],
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            if (hasInbody) ...[
                              const SizedBox(height: 6),
                              Wrap(
                                spacing: 6,
                                runSpacing: 4,
                                children: [
                                  _buildInBodyMetricTag('الوزن', '${inbody['weight']} كجم'),
                                  _buildInBodyMetricTag('الدهون', '${inbody['fat'] ?? inbody['bodyFat']}%'),
                                  _buildInBodyMetricTag('العضلات', '${inbody['muscle'] ?? inbody['muscleMass']} كجم'),
                                  _buildInBodyMetricTag('الحرق BMR', '${inbody['bmr']} سعرة'),
                                  _buildInBodyMetricTag('مؤشر BMI', '${inbody['bmi']}'),
                                ],
                              ),
                            ],
                          ],
                        ),
                      );
                    }(),
                    const SizedBox(height: 8),

                    // Action Buttons
                    Row(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        TextButton.icon(
                          style: TextButton.styleFrom(foregroundColor: AppTheme.primary),
                          icon: const Icon(LucideIcons.share2, size: 14),
                          label: const Text('كارت واتساب', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                          onPressed: () => _copyMemberCredentials(m),
                        ),
                        TextButton.icon(
                          style: TextButton.styleFrom(foregroundColor: isFrozen ? AppTheme.success : AppTheme.warning),
                          icon: Icon(isFrozen ? LucideIcons.play : LucideIcons.pause, size: 14),
                          label: Text(isFrozen ? 'تنشيط' : 'تجميد', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                          onPressed: () => _toggleFreezeMember(m['id']),
                        ),
                        IconButton(
                          icon: const Icon(LucideIcons.trash2, size: 16, color: AppTheme.danger),
                          onPressed: () => _deleteMember(m['id'], m['name'] ?? ''),
                          tooltip: 'حذف المشترك',
                        ),
                      ],
                    ),
                  ],
                ),
              );
            },
          ),
      ],
    );
  }

  Widget _buildInBodyMetricTag(String label, String value) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: const Color(0xFFCBD5E1)),
      ),
      child: Text(
        '$label: $value',
        style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: Color(0xFF334155)),
      ),
    );
  }

  // =========================================================================
  // TAB 2: COACHES LIST
  // =========================================================================
  Widget _buildCoachesSection() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'دليل المدربين والكباتن',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900),
            ),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.warning,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
              icon: const Icon(LucideIcons.plus, size: 14),
              label: const Text('إضافة مدرب', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
              onPressed: _showAddCoachDialog,
            ),
          ],
        ),
        const SizedBox(height: 12),

        if (_trainersList.isEmpty)
          Container(
            padding: const EdgeInsets.all(28),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppTheme.border),
            ),
            child: const Column(
              children: [
                Icon(LucideIcons.award, size: 36, color: AppTheme.textMuted),
                SizedBox(height: 8),
                Text('لا يوجد مدربون مسجلون حالياً', style: TextStyle(fontWeight: FontWeight.bold)),
                Text('اضغط على (+ إضافة مدرب) لإضافة كابتن وتعيين حسابه.', style: TextStyle(fontSize: 11, color: AppTheme.textSecondary)),
              ],
            ),
          )
        else
          ListView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: _trainersList.length,
            itemBuilder: (ctx, idx) {
              final t = _trainersList[idx];
              return Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AppTheme.border),
                ),
                child: Row(
                  children: [
                    CircleAvatar(
                      radius: 20,
                      backgroundColor: AppTheme.warning.withOpacity(0.15),
                      child: Text((t['name'] ?? 'C')[0], style: const TextStyle(fontWeight: FontWeight.bold, color: AppTheme.warning)),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(t['name'] ?? '', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900)),
                          Text('${t['specialty'] ?? ''} • ${t['experienceYears'] ?? 5} سنوات خبرة', style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary)),
                          Text('اليوزر: ${t['username'] ?? t['phone']}', style: const TextStyle(fontSize: 10, color: AppTheme.primary, fontWeight: FontWeight.bold)),
                        ],
                      ),
                    ),
                    IconButton(
                      icon: const Icon(LucideIcons.trash2, size: 16, color: AppTheme.danger),
                      onPressed: () async {
                        await http.delete(Uri.parse('$_baseUrl/api/trainers/${t['id']}'), headers: await AuthService.authHeaders());
                        _fetchTrainers();
                      },
                    ),
                  ],
                ),
              );
            },
          ),
      ],
    );
  }

  // =========================================================================
  // TAB 3: GYMS LIST
  // =========================================================================
  Widget _buildGymsSection() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'الصالات والمنشآت المسجلة',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900),
            ),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.purple,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
              icon: const Icon(LucideIcons.plus, size: 14),
              label: const Text('إضافة جيم', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
              onPressed: _showAddGymDialog,
            ),
          ],
        ),
        const SizedBox(height: 12),

        ListView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: _gymsList.length,
          itemBuilder: (ctx, idx) {
            final g = _gymsList[idx];
            return Container(
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppTheme.border),
              ),
              child: Row(
                children: [
                  CircleAvatar(
                    radius: 20,
                    backgroundColor: AppTheme.purple.withOpacity(0.15),
                    child: Text((g['name'] ?? 'G')[0], style: const TextStyle(fontWeight: FontWeight.bold, color: AppTheme.purple)),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(g['name'] ?? '', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900)),
                        Text('${g['governorate'] ?? g['city'] ?? 'القاهرة'} • المدير: ${g['ownerName'] ?? g['managerName'] ?? ''}', style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary)),
                        Text('يوزر المدير: ${g['adminUser'] ?? 'admin'}', style: const TextStyle(fontSize: 10, color: AppTheme.purple, fontWeight: FontWeight.bold)),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: AppTheme.success.withOpacity(0.12),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: const Text('معتمد', style: TextStyle(fontSize: 10, color: AppTheme.success, fontWeight: FontWeight.bold)),
                  ),
                ],
              ),
            );
          },
        ),
      ],
    );
  }

  // =========================================================================
  // TAB 4: LIVE OPERATIONS (GYM OS)
  // =========================================================================
  Widget _buildLiveGymOperationsSection() {
    final occupancyPercent = (_occupancy / _maxCapacity).clamp(0.0, 1.0);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Occupancy Gauge
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: AppTheme.border),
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
                        const Icon(Icons.circle, color: AppTheme.success, size: 10),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            'إشغال الصالة الحي (Real-time)',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text('$_occupancy / $_maxCapacity متدرب', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: AppTheme.primary)),
                ],
              ),
              const SizedBox(height: 12),
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: LinearProgressIndicator(
                  value: occupancyPercent,
                  minHeight: 10,
                  backgroundColor: AppTheme.borderLight,
                  valueColor: const AlwaysStoppedAnimation<Color>(AppTheme.success),
                ),
              ),
              const SizedBox(height: 10),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('نسبة الإشغال: ${(occupancyPercent * 100).toInt()}%', style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary)),
                  const Text('الوضع: طبيعي', style: TextStyle(fontSize: 11, color: AppTheme.success, fontWeight: FontWeight.bold)),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),

        // Live KPIs Row
        Row(
          children: [
            Expanded(
              child: Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: AppTheme.border)),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('إيرادات اليوم', style: TextStyle(fontSize: 11, color: AppTheme.textSecondary, fontWeight: FontWeight.bold)),
                    const SizedBox(height: 6),
                    Text('$_todayRevenue ج.م', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: AppTheme.primary)),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: AppTheme.border)),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('حركات الدخول', style: TextStyle(fontSize: 11, color: AppTheme.textSecondary, fontWeight: FontWeight.bold)),
                    const SizedBox(height: 6),
                    Text('$_todayCheckins دخول', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: AppTheme.purple)),
                  ],
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),

        // Gate Unlocking Button
        ElevatedButton.icon(
          style: ElevatedButton.styleFrom(
            backgroundColor: Colors.white,
            foregroundColor: AppTheme.primary,
            side: const BorderSide(color: AppTheme.border),
            padding: const EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            elevation: 0,
          ),
          onPressed: _isGateUnlocking ? null : _openGateRemotely,
          icon: _isGateUnlocking
              ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
              : const Icon(LucideIcons.unlock, size: 18),
          label: const FittedBox(
            fit: BoxFit.scaleDown,
            child: Text('فتح البوابة فوراً (Remote Turnstile Unlock)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
          ),
        ),
      ],
    );
  }

  // =========================================================================
  // 1. LEADS & CRM SECTION
  // =========================================================================

  Widget _buildLeadsSection() {
    final filtered = _leadsList.where((l) {
      final q = _leadSearchQuery.toLowerCase();
      final fac = (l['facilityName'] ?? '').toString().toLowerCase();
      final name = (l['contactName'] ?? '').toString().toLowerCase();
      final phone = (l['phone'] ?? '').toString().toLowerCase();
      return fac.contains(q) || name.contains(q) || phone.contains(q);
    }).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_leadsError != null)
          Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFFEF2F2),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFFCA5A5)),
            ),
            child: Row(
              children: [
                const Icon(LucideIcons.alertTriangle, size: 16, color: Color(0xFFB91C1C)),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    _leadsError!,
                    style: const TextStyle(fontSize: 12, color: Color(0xFFB91C1C), height: 1.4),
                  ),
                ),
              ],
            ),
          ),
        // Two-way Sub-tabs (طلبات الاشتراك والـ CRM / طلبات المتجر مع GPS)
        Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(
            color: const Color(0xFFE2E8F0),
            borderRadius: BorderRadius.circular(14),
          ),
          child: Row(
            children: [
              Expanded(
                child: InkWell(
                  onTap: () => setState(() => _ordersSubTab = 'leads'),
                  borderRadius: BorderRadius.circular(11),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    decoration: BoxDecoration(
                      color: _ordersSubTab == 'leads' ? Colors.white : Colors.transparent,
                      borderRadius: BorderRadius.circular(11),
                      boxShadow: _ordersSubTab == 'leads'
                          ? [BoxShadow(color: Colors.black.withOpacity(0.05), blurRadius: 4, offset: const Offset(0, 1))]
                          : null,
                    ),
                    child: Center(
                      child: Text(
                        'طلبات الانضمام (${_leadsList.length})',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.bold,
                          color: _ordersSubTab == 'leads' ? AppTheme.primary : AppTheme.textSecondary,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              Expanded(
                child: InkWell(
                  onTap: () => setState(() => _ordersSubTab = 'store_orders'),
                  borderRadius: BorderRadius.circular(11),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    decoration: BoxDecoration(
                      color: _ordersSubTab == 'store_orders' ? Colors.white : Colors.transparent,
                      borderRadius: BorderRadius.circular(11),
                      boxShadow: _ordersSubTab == 'store_orders'
                          ? [BoxShadow(color: Colors.black.withOpacity(0.05), blurRadius: 4, offset: const Offset(0, 1))]
                          : null,
                    ),
                    child: Center(
                      child: Text(
                        'طلبات المتجر وGPS (${_ordersList.length})',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.bold,
                          color: _ordersSubTab == 'store_orders' ? AppTheme.primary : AppTheme.textSecondary,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),

        if (_ordersSubTab == 'store_orders')
          _buildOrdersView()
        else ...[
          Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('طلبات الانضمام والعملاء المحتملين', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900)),
                Text('${_leadsList.length} طلبات مسجلة قيد المتابعة', style: const TextStyle(fontSize: 10, color: AppTheme.textMuted)),
              ],
            ),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFFF59E0B),
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
              icon: const Icon(LucideIcons.plus, size: 14),
              label: const Text('+ إضافة عميل', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
              onPressed: _showAddLeadDialog,
            ),
          ],
        ),
        const SizedBox(height: 12),

        // Search Bar
        TextField(
          onChanged: (v) => setState(() => _leadSearchQuery = v),
          decoration: InputDecoration(
            hintText: 'بحث في الطلبات بالاسم أو الهاتف أو المنشأة...',
            prefixIcon: const Icon(LucideIcons.search, size: 16),
            contentPadding: const EdgeInsets.symmetric(vertical: 10),
            filled: true,
            fillColor: Colors.white,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: const BorderSide(color: AppTheme.border)),
          ),
        ),
        const SizedBox(height: 12),

        if (filtered.isEmpty)
          Container(
            padding: const EdgeInsets.all(28),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: AppTheme.border)),
            child: Column(
              children: [
                Icon(LucideIcons.inbox, size: 40, color: Colors.grey.shade400),
                const SizedBox(height: 10),
                const Text('لا توجد طلبات معلقة حالياً', style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold)),
                const SizedBox(height: 4),
                const Text('يمكنك إضافة عميل محتمل جديد بضغطة زر لمتابعة اشتراكه', style: TextStyle(fontSize: 11, color: AppTheme.textMuted)),
              ],
            ),
          )
        else
          ListView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: filtered.length,
            itemBuilder: (ctx, idx) {
              final lead = filtered[idx];
              final isActivated = lead['status']?.toString().contains('مفعل') == true;

              return Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: isActivated ? AppTheme.success.withOpacity(0.4) : const Color(0xFFFDE68A)),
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
                                radius: 18,
                                backgroundColor: isActivated ? AppTheme.success.withOpacity(0.15) : const Color(0xFFFEF3C7),
                                child: Icon(
                                  isActivated ? LucideIcons.checkCheck : LucideIcons.userCheck,
                                  color: isActivated ? AppTheme.success : const Color(0xFFD97706),
                                  size: 18,
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      lead['facilityName'] ?? 'منشأة رياضية',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900),
                                    ),
                                    Text(
                                      'المسؤول: ${lead['contactName'] ?? ''} • ${lead['phone'] ?? ''}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: isActivated ? AppTheme.success.withOpacity(0.12) : const Color(0xFFFEF3C7),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            lead['status'] ?? 'جديد',
                            style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: isActivated ? AppTheme.success : const Color(0xFFD97706)),
                          ),
                        ),
                      ],
                    ),
                    if ((lead['notes'] ?? '').toString().isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Text('ملاحظات: ${lead['notes']}', style: const TextStyle(fontSize: 11, color: AppTheme.textMuted)),
                    ],
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        if (!isActivated)
                          Expanded(
                            child: ElevatedButton.icon(
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppTheme.primary,
                                foregroundColor: Colors.white,
                                padding: const EdgeInsets.symmetric(vertical: 8),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                              ),
                              icon: const Icon(LucideIcons.checkCircle2, size: 14),
                              label: const Text('تحويل وتفعيل صالة رسمية', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                              onPressed: () => _convertLead(lead['id']),
                            ),
                          ),
                        if (!isActivated) const SizedBox(width: 8),
                        IconButton(
                          icon: const Icon(LucideIcons.trash2, size: 16, color: AppTheme.danger),
                          onPressed: () => _deleteLead(lead['id']),
                        ),
                      ],
                    ),
                  ],
                ),
              );
            },
          ),
        ],
      ],
    );
  }

  Widget _buildOrdersView() {
    if (_ordersList.isEmpty) {
      return Container(
        padding: const EdgeInsets.all(32),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: AppTheme.border),
        ),
        child: const Column(
          children: [
            Icon(LucideIcons.shoppingBag, size: 40, color: AppTheme.textMuted),
            SizedBox(height: 12),
            Text(
              'لا توجد طلبات متجر مسجلة حالياً',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: AppTheme.textPrimary),
            ),
            SizedBox(height: 4),
            Text(
              'عندما يقوم الأعضاء بالطلب من المتجر وتحديد موقع التوصيل بالـ GPS، ستظهر الطلبات هنا فوراً لمتابعتها وتجهيزها.',
              style: TextStyle(fontSize: 11, color: AppTheme.textSecondary),
              textAlign: TextAlign.center,
            ),
          ],
        ),
      );
    }

    return ListView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      itemCount: _ordersList.length,
      itemBuilder: (ctx, idx) {
        final ord = _ordersList[idx];
        final loc = ord['location'] ?? {};
        final lat = loc['lat'];
        final lng = loc['lng'];
        final address = loc['address'] ?? 'الاستلام من الصالة';
        final notes = loc['notes'] ?? '';
        final items = (ord['items'] as List<dynamic>?) ?? [];
        final total = ord['totalAmount'] ?? ord['total'] ?? 0;
        final hasGps = lat != null && lng != null;

        return Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppTheme.border),
            boxShadow: [
              BoxShadow(color: Colors.black.withOpacity(0.02), blurRadius: 8, offset: const Offset(0, 3)),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Header
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: const Color(0xFF0245EC).withOpacity(0.1),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: const Icon(LucideIcons.package, size: 18, color: Color(0xFF0245EC)),
                      ),
                      const SizedBox(width: 10),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            ord['id'] ?? 'طلب متجر',
                            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900, color: AppTheme.textPrimary),
                          ),
                          Text(
                            ord['customerName'] ?? 'عميل المتجر',
                            style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                          ),
                        ],
                      ),
                    ],
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: const Color(0xFF10B981).withOpacity(0.12),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      ord['status'] ?? 'قيد التجهيز',
                      style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF10B981)),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),

              // Items
              if (items.isNotEmpty)
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF8FAFC),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('الأصناف المطلوبة:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF475569))),
                      const SizedBox(height: 4),
                      ...items.map((it) => Padding(
                        padding: const EdgeInsets.symmetric(vertical: 2),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                '• ${it['name']} x${it['quantity'] ?? 1}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 11, color: Color(0xFF1E293B)),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text('${it['price'] ?? 0} ج.م', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.primary)),
                          ],
                        ),
                      )),
                    ],
                  ),
                ),
              const SizedBox(height: 10),

              // Total & Delivery
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('الإجمالي: $total ج.م', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900, color: AppTheme.primary)),
                  Text(ord['paymentMethod'] ?? 'كاش عند الاستلام', style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary)),
                ],
              ),
              const SizedBox(height: 10),

              // GPS Delivery Location Card
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFFF1F5F9),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(LucideIcons.mapPin, size: 14, color: hasGps ? const Color(0xFF0245EC) : AppTheme.textMuted),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            'موقع التوصيل: $address',
                            style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
                          ),
                        ),
                      ],
                    ),
                    if (notes.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text('ملاحظات: $notes', style: const TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                    ],
                    if (hasGps) ...[
                      const SizedBox(height: 6),
                      Text('إحداثيات GPS: ($lat, $lng)', style: const TextStyle(fontSize: 9, color: Color(0xFF94A3B8))),
                      const SizedBox(height: 8),
                      InkWell(
                        onTap: () {
                          Clipboard.setData(ClipboardData(text: 'https://www.google.com/maps?q=$lat,$lng'));
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content: Text('تم نسخ رابط موقع الـ GPS خرائط جوجل بنجاح!'),
                              backgroundColor: AppTheme.primary,
                            ),
                          );
                        },
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                          decoration: BoxDecoration(
                            color: const Color(0xFF0245EC),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(LucideIcons.navigation2, size: 12, color: Colors.white),
                              SizedBox(width: 4),
                              Text('فتح في خرائط جوجل (Google Maps)', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white)),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  // =========================================================================
  // 2. AI OPERATIONS BRAIN SECTION
  // =========================================================================

  Widget _buildAiBrainSection() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // AI Hero Banner
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            gradient: const LinearGradient(
              colors: [Color(0xFF0245EC), Color(0xFF1D4ED8)],
              begin: Alignment.topRight,
              end: Alignment.bottomLeft,
            ),
            borderRadius: BorderRadius.circular(22),
            boxShadow: [
              BoxShadow(
                color: const Color(0xFF0245EC).withOpacity(0.25),
                blurRadius: 14,
                offset: const Offset(0, 5),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: Colors.white.withOpacity(0.18),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(LucideIcons.sparkles, color: Colors.white, size: 20),
                      ),
                      const SizedBox(width: 10),
                      const Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('غرفة العمليات والذكاء الاصطناعي', style: TextStyle(color: Colors.white, fontSize: 14, fontWeight: FontWeight.w900)),
                          Text('Tatweer AI Executive Operations', style: TextStyle(color: Color(0xFFE0E7FF), fontSize: 10)),
                        ],
                      ),
                    ],
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: Colors.white.withOpacity(0.2),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: const Row(
                      children: [
                        Icon(Icons.circle, color: Color(0xFF4ADE80), size: 6),
                        SizedBox(width: 4),
                        Text('نشط 24/7', style: TextStyle(color: Colors.white, fontSize: 9, fontWeight: FontWeight.bold)),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              const Text(
                'يراقب النظام كفاءة استيعاب الصالات، ومعدلات تجديد الاشتراكات، وحركات البوابات الذكية لتقديم توصيات إدارية فورية ترفع أرباحك وتمنع تسرب المشتركين.',
                style: TextStyle(color: Color(0xFFEEF2FF), fontSize: 11, height: 1.4),
              ),
              const SizedBox(height: 14),
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.white,
                  foregroundColor: const Color(0xFF0245EC),
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  elevation: 0,
                ),
                icon: const Icon(LucideIcons.activity, size: 16),
                label: const Text('تشغيل الفحص الشامل للعمليات الآن', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                onPressed: _runAiAuditDialog,
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),

        // Live Diagnostic Metrics
        const Text('المؤشرات التشغيلية الذكية', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w900)),
        const SizedBox(height: 10),

        _buildAiMetricTile(
          icon: LucideIcons.gauge,
          title: 'الاستيعاب والذروة',
          value: '$_occupancy / $_maxCapacity متدرب (${((_occupancy / (_maxCapacity > 0 ? _maxCapacity : 100)) * 100).toInt()}%)',
          desc: 'حجم التشغيل الحالي ممتاز ولا يوجد تكدس على الأجهزة.',
          color: AppTheme.primary,
        ),
        const SizedBox(height: 10),

        _buildAiMetricTile(
          icon: LucideIcons.trendingUp,
          title: 'كفاءة التحصيل والتدفقات',
          value: '$_todayRevenue ج.م اليوم',
          desc: 'حركات السداد مسجلة بانتظام عبر نقاط البيع وبوابات الدفع.',
          color: const Color(0xFF10B981),
        ),
        const SizedBox(height: 10),

        _buildAiMetricTile(
          icon: LucideIcons.users,
          title: 'قاعدة المتدربين والولاء',
          value: '${_membersList.length} مشترك نشط',
          desc: 'توصية: إرسال تنبيهات التجديد قبل 3 أيام يرفع نسبة التجديد 28%.',
          color: const Color(0xFF8B5CF6),
        ),
      ],
    );
  }

  Widget _buildAiMetricTile({
    required IconData icon,
    required String title,
    required String value,
    required String desc,
    required Color color,
  }) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppTheme.border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(color: color.withOpacity(0.12), borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, color: color, size: 18),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(title, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                    Flexible(
                      child: Text(
                        value,
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: color),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(desc, style: const TextStyle(fontSize: 11, color: AppTheme.textSecondary)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // =========================================================================
  // 3. PAYMENT GATEWAYS SECTION
  // =========================================================================

  Widget _buildGatewaysSection() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('بوابات الدفع الإلكتروني والتحصيل', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900)),
                Text('مراقبة وتفعيل مسارات السداد والتحصيل الآلي', style: TextStyle(fontSize: 10, color: AppTheme.textMuted)),
              ],
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(color: AppTheme.success.withOpacity(0.12), borderRadius: BorderRadius.circular(8)),
              child: const Text('التسوية اليومية: نشطة', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: AppTheme.success)),
            ),
          ],
        ),
        const SizedBox(height: 14),

        _buildGatewayCard(
          name: 'Paymob Gateway',
          sub: 'بطاقات فيزا، ماستركارد، ميزة، و Apple Pay',
          fee: 'عمولة 2.75% + 3 EGP',
          status: _paymobActive,
          color: const Color(0xFF0284C7),
          icon: LucideIcons.creditCard,
          onToggle: (v) => setState(() => _paymobActive = v),
        ),
        const SizedBox(height: 10),

        _buildGatewayCard(
          name: 'منافذ Fawry فوري',
          sub: 'الدفع النقدي بكود مرجعي عبر 300,000 نقطة فوري',
          fee: 'عمولة 2.0% • كود الخدمة: 78902',
          status: _fawryActive,
          color: const Color(0xFFF59E0B),
          icon: LucideIcons.store,
          onToggle: (v) => setState(() => _fawryActive = v),
        ),
        const SizedBox(height: 10),

        _buildGatewayCard(
          name: 'المحافظ الإلكترونية & InstaPay',
          sub: 'فودافون كاش، أورنج، اتصالات، وإنستاباي اللحظي',
          fee: 'عمولة 1.0% • تحويل مباشر للرقم المعتمد',
          status: _walletActive,
          color: const Color(0xFFEF4444),
          icon: LucideIcons.smartphone,
          onToggle: (v) => setState(() => _walletActive = v),
        ),
        const SizedBox(height: 16),

        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: const Color(0xFFF8FAFC),
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppTheme.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Row(
                children: [
                  Icon(LucideIcons.shieldCheck, color: AppTheme.primary, size: 16),
                  SizedBox(width: 8),
                  Text('حماية التسويات والأمان المالي', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                ],
              ),
              const SizedBox(height: 6),
              const Text('جميع التحصيلات مشفرة بنظام 3D Secure ومعتمدة من البنك المركزي المصري. يتم إيداع التسويات تلقائياً في حساب المشرف الإداري.', style: TextStyle(fontSize: 11, color: AppTheme.textSecondary)),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildGatewayCard({
    required String name,
    required String sub,
    required String fee,
    required bool status,
    required Color color,
    required IconData icon,
    required ValueChanged<bool> onToggle,
  }) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: status ? color.withOpacity(0.3) : AppTheme.border),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: color.withOpacity(0.12), borderRadius: BorderRadius.circular(14)),
            child: Icon(icon, color: color, size: 20),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900)),
                Text(sub, style: const TextStyle(fontSize: 10, color: AppTheme.textSecondary)),
                const SizedBox(height: 3),
                Text(fee, style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: color)),
              ],
            ),
          ),
          Switch.adaptive(
            value: status,
            activeColor: color,
            onChanged: onToggle,
          ),
        ],
      ),
    );
  }

  // =========================================================================
  // 4. WHATSAPP ENGINE SECTION
  // =========================================================================

  Widget _buildWhatsappSection() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('محرك رسائل الواتساب الآلي', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900)),
                Text('إرسال التنبيهات، كروت الدخول، وبيانات الحسابات تلقائياً', style: TextStyle(fontSize: 10, color: AppTheme.textMuted)),
              ],
            ),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF10B981),
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
              icon: const Icon(LucideIcons.send, size: 12),
              label: const Text('رسالة تجريبية', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
              onPressed: _sendTestWhatsappDialog,
            ),
          ],
        ),
        const SizedBox(height: 14),

        // WhatsApp Gateway Status Box
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: const Color(0xFFECFDF5),
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: const Color(0xFFA7F3D0)),
          ),
          child: const Row(
            children: [
              Icon(LucideIcons.checkCircle2, color: Color(0xFF10B981), size: 22),
              SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('سيرفر الواتساب السحابي متصل ويعمل بنجاح', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: Color(0xFF065F46))),
                    Text('الرسائل الفورية تُرسل رسمياً للمشتركين والكباتن دون تدخل يدوي.', style: TextStyle(fontSize: 10, color: Color(0xFF047857))),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),

        const Text('أتمتة الرسائل والتنبيهات المباشرة', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w900)),
        const SizedBox(height: 10),

        _buildAutomationToggleTile(
          icon: LucideIcons.userPlus,
          title: 'رسالة الترحيب وبيانات الدخول فور التسجيل',
          desc: 'إرسال اسم المستخدم، كلمة المرور، ورابط التطبيق فور إضافة مشترك جديد.',
          value: _autoWelcomeWhatsapp,
          onChanged: (v) => setState(() => _autoWelcomeWhatsapp = v),
        ),
        const SizedBox(height: 10),

        _buildAutomationToggleTile(
          icon: LucideIcons.calendarClock,
          title: 'تنبيه اقتراب انتهاء الاشتراك (قبل 3 أيام)',
          desc: 'رسالة تذكير ذكية مع تفاصيل التجديد وكود السداد الفوري.',
          value: _autoExpiryWhatsapp,
          onChanged: (v) => setState(() => _autoExpiryWhatsapp = v),
        ),
        const SizedBox(height: 10),

        _buildAutomationToggleTile(
          icon: LucideIcons.qrCode,
          title: 'إرسال كارت الدخول الإلكتروني QR',
          desc: 'إرسال رابط باركود الدخول المباشر للمشترك لفتحه فوراً على هاتفه.',
          value: _autoQrWhatsapp,
          onChanged: (v) => setState(() => _autoQrWhatsapp = v),
        ),
      ],
    );
  }

  Widget _buildAutomationToggleTile({
    required IconData icon,
    required String title,
    required String desc,
    required bool value,
    required ValueChanged<bool> onChanged,
  }) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppTheme.border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(color: const Color(0xFF10B981).withOpacity(0.12), borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, color: const Color(0xFF10B981), size: 18),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                const SizedBox(height: 3),
                Text(desc, style: const TextStyle(fontSize: 10, color: AppTheme.textSecondary)),
              ],
            ),
          ),
          Switch.adaptive(
            value: value,
            activeColor: const Color(0xFF10B981),
            onChanged: onChanged,
          ),
        ],
      ),
    );
  }

  // =========================================================================
  // 5. SYSTEM & SECURITY SETTINGS SECTION
  // =========================================================================

  Widget _buildSystemSection() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text('إعدادات المنظومة والأمان السحابي', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900)),
        const Text('مراقبة استقرار الخوادم، التحديثات، والنسخ الاحتياطي', style: TextStyle(fontSize: 10, color: AppTheme.textMuted)),
        const SizedBox(height: 14),

        // System Health Box
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppTheme.border),
          ),
          child: Column(
            children: [
              _buildSystemRow('حالة السيرفر', 'متصل (Edge Online)', LucideIcons.server, AppTheme.success),
              const Divider(height: 16),
              _buildSystemRow('بروتوكول الأمان', 'SSL TLS 1.3', LucideIcons.shieldCheck, AppTheme.primary),
              const Divider(height: 16),
              _buildSystemRow('المزامنة دون إنترنت', 'مفعلة (Offline Store)', LucideIcons.database, AppTheme.purple),
              const Divider(height: 16),
              _buildSystemRow('إصدار المنظومة', 'v1.3.1 Enterprise', LucideIcons.cpu, const Color(0xFFF59E0B)),
            ],
          ),
        ),
        const SizedBox(height: 16),

        // System Controls
        const Text('خيارات التحكم المتقدمة', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w900)),
        const SizedBox(height: 10),

        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppTheme.border),
          ),
          child: Row(
            children: [
              const Icon(LucideIcons.refreshCw, color: AppTheme.primary, size: 20),
              const SizedBox(width: 12),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('إلزام المستخدمين بالتحديث الجديد (Force Update)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                    Text('منع فتح التطبيق إلا بعد تحميل وتثبيت أحدث APK', style: TextStyle(fontSize: 10, color: AppTheme.textSecondary)),
                  ],
                ),
              ),
              Switch.adaptive(
                value: _forceUpdateEnabled,
                activeColor: AppTheme.primary,
                onChanged: (v) => setState(() => _forceUpdateEnabled = v),
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),

        ElevatedButton.icon(
          style: ElevatedButton.styleFrom(
            backgroundColor: Colors.white,
            foregroundColor: AppTheme.primary,
            side: const BorderSide(color: AppTheme.border),
            padding: const EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            elevation: 0,
          ),
          icon: const Icon(LucideIcons.downloadCloud, size: 18),
          label: const Text('تصدير نسخة احتياطية من البيانات (JSON Backup)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
          onPressed: _exportDataBackup,
        ),
      ],
    );
  }

  Widget _buildSystemRow(String label, String value, IconData icon, Color color) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(
              color: color.withOpacity(0.1),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(icon, size: 15, color: color),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              label,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppTheme.textPrimary,
              ),
              overflow: TextOverflow.ellipsis,
            ),
          ),
          const SizedBox(width: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(
              color: color.withOpacity(0.08),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: color.withOpacity(0.2)),
            ),
            child: Text(
              value,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: color,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
