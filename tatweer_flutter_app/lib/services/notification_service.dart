import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../theme/app_theme.dart';
import 'auth_service.dart';

class AppNotification {
  final String id;
  final String title;
  final String message;
  final String type;
  final bool read;
  final String createdAt;

  AppNotification({
    required this.id,
    required this.title,
    required this.message,
    required this.type,
    required this.read,
    required this.createdAt,
  });

  factory AppNotification.fromJson(Map<String, dynamic> json) {
    return AppNotification(
      id: json['id'] ?? 'NOTIF-${DateTime.now().millisecondsSinceEpoch}',
      title: json['title'] ?? 'إشعار من المنظومة',
      message: json['message'] ?? '',
      type: json['type'] ?? 'info',
      read: json['read'] ?? false,
      createdAt: json['createdAt'] ?? DateTime.now().toIso8601String(),
    );
  }
}

class NotificationService {
  static const String _baseUrl = 'https://sas-dusky.vercel.app';

  /// Fetches notifications from backend
  static Future<List<AppNotification>> fetchNotifications({String target = 'ALL'}) async {
    try {
      final res = await http.get(
        Uri.parse('$_baseUrl/api/notifications?target=$target'),
        headers: await AuthService.authHeaders(),
      ).timeout(const Duration(seconds: 5));

      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        if (data['success'] == true && data['data'] != null) {
          final list = (data['data'] as List)
              .map((item) => AppNotification.fromJson(item))
              .toList();
          return list;
        }
      }
    } catch (_) {}

    // Fallback default notifications if offline
    return [
      AppNotification(
        id: 'NOTIF-01',
        title: 'مرحباً بك في منظومة التطوير الذكية',
        message: 'تم تفعيل التحديث الجديد: فحص InBody الذكي، وتحديد مواقع الـ GPS لطلبات المتجر، واستعراض عروض الصالات القريبة!',
        type: 'system',
        read: false,
        createdAt: DateTime.now().toIso8601String(),
      ),
      AppNotification(
        id: 'NOTIF-02',
        title: 'تنبيه الاشتراك والتدريب',
        message: 'اشتراكك نشط ومصرح لك بالدخول عبر البوابات الذكية واستخدام جميع أجهزة الصالة.',
        type: 'member',
        read: true,
        createdAt: DateTime.now().subtract(const Duration(hours: 3)).toIso8601String(),
      ),
    ];
  }

  /// Sends a notification to all users or specific member
  static Future<bool> sendNotification({
    required String title,
    required String message,
    String target = 'ALL',
    String type = 'admin',
  }) async {
    try {
      final res = await http.post(
        Uri.parse('$_baseUrl/api/notifications/send'),
        headers: await AuthService.authHeaders(),
        body: jsonEncode({
          'title': title,
          'message': message,
          'target': target,
          'type': type,
        }),
      ).timeout(const Duration(seconds: 5));

      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  /// Displays the interactive iOS Notification Center Modal
  static void showNotificationCenter(BuildContext context, {String target = 'ALL'}) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => _NotificationCenterSheet(target: target),
    );
  }

  /// Alias for showing notifications sheet
  static void showNotificationsSheet(BuildContext context, {String target = 'ALL'}) {
    showNotificationCenter(context, target: target);
  }
}

class _NotificationCenterSheet extends StatefulWidget {
  final String target;
  const _NotificationCenterSheet({required this.target});

  @override
  State<_NotificationCenterSheet> createState() => _NotificationCenterSheetState();
}

class _NotificationCenterSheetState extends State<_NotificationCenterSheet> {
  bool _isLoading = true;
  List<AppNotification> _notifications = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() async {
    final list = await NotificationService.fetchNotifications(target: widget.target);
    if (mounted) {
      setState(() {
        _notifications = list;
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      height: MediaQuery.of(context).size.height * 0.75,
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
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
                      color: AppTheme.primary.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(LucideIcons.bell, color: AppTheme.primary, size: 20),
                  ),
                  const SizedBox(width: 10),
                  Text(
                    'مركز الإشعارات والتنبيهات (${_notifications.length})',
                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w900),
                  ),
                ],
              ),
              IconButton(
                icon: const Icon(LucideIcons.x, size: 20),
                onPressed: () => Navigator.pop(context),
              ),
            ],
          ),
          const Divider(height: 20),

          // Content
          if (_isLoading)
            const Expanded(child: Center(child: CircularProgressIndicator()))
          else if (_notifications.isEmpty)
            const Expanded(
              child: Center(
                child: Text('لا توجد إشعارات جديدة حالياً', style: TextStyle(color: Color(0xFF94A3B8))),
              ),
            )
          else
            Expanded(
              child: ListView.separated(
                itemCount: _notifications.length,
                separatorBuilder: (_, __) => const SizedBox(height: 10),
                itemBuilder: (ctx, index) {
                  final notif = _notifications[index];
                  IconData icon = LucideIcons.bell;
                  Color color = AppTheme.primary;

                  if (notif.type == 'order') {
                    icon = LucideIcons.shoppingBag;
                    color = const Color(0xFF10B981);
                  } else if (notif.type == 'inbody') {
                    icon = LucideIcons.activity;
                    color = const Color(0xFF8B5CF6);
                  } else if (notif.type == 'member') {
                    icon = LucideIcons.userPlus;
                    color = const Color(0xFF0284C7);
                  }

                  return Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: notif.read ? const Color(0xFFF8FAFC) : const Color(0xFFEFF6FF),
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: notif.read ? AppTheme.border : const Color(0xFFBFDBFE)),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: color.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Icon(icon, color: color, size: 18),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                notif.title,
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                notif.message,
                                style: const TextStyle(fontSize: 11, color: Color(0xFF475569), height: 1.3),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}
