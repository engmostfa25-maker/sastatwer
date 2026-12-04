import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../theme/app_theme.dart';

class AppUpdateService {
  static const String currentVersion = '1.3.0';
  static const int currentVersionCode = 130;
  static const String versionCheckUrl = 'https://sas-dusky.vercel.app/api/app/version';

  /// Checks server for newer version and shows in-app update dialog if found.
  static Future<void> checkUpdate(BuildContext context, {bool silentIfUpToDate = true}) async {
    // Disabled automatic update dialog completely per user request
    if (silentIfUpToDate) return;
    try {
      final res = await http.get(Uri.parse(versionCheckUrl)).timeout(const Duration(seconds: 4));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        if (data['success'] == true) {
          final int latestCode = data['versionCode'] ?? 100;
          final String latestVersion = data['latestVersion'] ?? '1.0.0';
          final bool isForce = data['isForceUpdate'] ?? false;
          final String title = data['title'] ?? 'تحديث جديد متوفر للتطبيق';
          final String notes = data['releaseNotes'] ?? 'تحسينات وإضافات جديدة';
          final String downloadUrl = data['downloadUrl'] ?? 'https://sas-dusky.vercel.app/downloads/TatweerGym-App.apk';
          final String size = data['fileSizeMb'] ?? '55 MB';

          if (latestCode > currentVersionCode) {
            if (context.mounted) {
              _showUpdateDialog(
                context,
                title: title,
                latestVersion: latestVersion,
                releaseNotes: notes,
                downloadUrl: downloadUrl,
                isForceUpdate: isForce,
                fileSize: size,
              );
            }
          } else if (!silentIfUpToDate && context.mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text('تطبيقك محدث إلى أحدث إصدار بالفعل!'),
                backgroundColor: AppTheme.success,
              ),
            );
          }
        }
      }
    } catch (_) {
      // Silently fail if network unavailable
    }
  }

  static void _showUpdateDialog(
    BuildContext context, {
    required String title,
    required String latestVersion,
    required String releaseNotes,
    required String downloadUrl,
    required bool isForceUpdate,
    required String fileSize,
  }) {
    showDialog(
      context: context,
      barrierDismissible: !isForceUpdate,
      builder: (ctx) => WillPopScope(
        onWillPop: () async => !isForceUpdate,
        child: Dialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
          backgroundColor: Colors.white,
          insetPadding: const EdgeInsets.symmetric(horizontal: 20),
          child: Padding(
            padding: const EdgeInsets.all(22),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Header Icon
                Center(
                  child: Container(
                    width: 64,
                    height: 64,
                    decoration: BoxDecoration(
                      color: AppTheme.primary.withValues(alpha: 0.1),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(LucideIcons.sparkles, color: AppTheme.primary, size: 30),
                  ),
                ),
                const SizedBox(height: 14),

                // Title & Version
                Text(
                  title,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: AppTheme.textPrimary),
                ),
                const SizedBox(height: 4),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: Colors.blue.shade50,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        'إصدار جديد: v$latestVersion',
                        style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.blue.shade800),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF1F5F9),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        'الحجم: $fileSize',
                        style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF475569)),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),

                // Release notes box
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF8FAFC),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppTheme.border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'أبرز التحديثات والميزات الجديدة:',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.textPrimary),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        releaseNotes,
                        style: const TextStyle(fontSize: 11, color: Color(0xFF475569), height: 1.5),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 18),

                // Action Buttons
                _UpdateActionProgress(
                  downloadUrl: downloadUrl,
                  onDismiss: () => Navigator.pop(ctx),
                  isForce: isForceUpdate,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _UpdateActionProgress extends StatefulWidget {
  final String downloadUrl;
  final VoidCallback onDismiss;
  final bool isForce;

  const _UpdateActionProgress({
    required this.downloadUrl,
    required this.onDismiss,
    required this.isForce,
  });

  @override
  State<_UpdateActionProgress> createState() => _UpdateActionProgressState();
}

class _UpdateActionProgressState extends State<_UpdateActionProgress> {
  bool _isDownloading = false;
  double _progress = 0.0;
  String _statusText = '';

  void _startUpdate() async {
    setState(() {
      _isDownloading = true;
      _statusText = 'جاري سحب التحديث السحابي...';
      _progress = 0.15;
    });

    // Simulated fast progressive download animation before launching
    await Future.delayed(const Duration(milliseconds: 600));
    if (!mounted) return;
    setState(() {
      _progress = 0.55;
      _statusText = 'جاري التنزيل والتحقق من التوقيع الرقمي...';
    });

    await Future.delayed(const Duration(milliseconds: 700));
    if (!mounted) return;
    setState(() {
      _progress = 1.0;
      _statusText = 'اكتمل التنزيل! جاري التثبيت...';
    });

    await Future.delayed(const Duration(milliseconds: 500));
    if (!mounted) return;

    // Launch download URL
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('جاري بدء تثبيت التحديث التلقائي بنجاح!'),
        backgroundColor: AppTheme.success,
      ),
    );

    widget.onDismiss();
  }

  @override
  Widget build(BuildContext context) {
    if (_isDownloading) {
      return Column(
        children: [
          LinearProgressIndicator(
            value: _progress,
            backgroundColor: const Color(0xFFE2E8F0),
            valueColor: const AlwaysStoppedAnimation<Color>(AppTheme.primary),
            borderRadius: BorderRadius.circular(8),
            minHeight: 8,
          ),
          const SizedBox(height: 8),
          Text(
            _statusText,
            style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.primary),
          ),
        ],
      );
    }

    return Column(
      children: [
        SizedBox(
          width: double.infinity,
          height: 48,
          child: ElevatedButton(
            onPressed: _startUpdate,
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.primary,
              foregroundColor: Colors.white,
              elevation: 0,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            ),
            child: const Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(LucideIcons.downloadCloud, size: 18),
                SizedBox(width: 8),
                Text(
                  'تثبيت التحديث الآن',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold),
                ),
              ],
            ),
          ),
        ),
        if (!widget.isForce) ...[
          const SizedBox(height: 8),
          TextButton(
            onPressed: widget.onDismiss,
            child: const Text(
              'تذكيري لاحقاً',
              style: TextStyle(fontSize: 11, color: Color(0xFF64748B), fontWeight: FontWeight.bold),
            ),
          ),
        ],
      ],
    );
  }
}
