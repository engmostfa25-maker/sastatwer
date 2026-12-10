import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../theme/app_theme.dart';
import 'auth_service.dart';

class InBodyData {
  double weight;
  int height;
  int age;
  double fat;
  double muscle;
  double water;
  int bmr;
  double bmi;
  int visceralFat;
  int score;
  String evaluation;
  String summaryReport;
  String nutritionPlan;
  String workoutTarget;
  String scanSource;
  String scannedAt;

  InBodyData({
    required this.weight,
    required this.height,
    required this.age,
    required this.fat,
    required this.muscle,
    required this.water,
    required this.bmr,
    required this.bmi,
    required this.visceralFat,
    this.score = 82,
    this.evaluation = 'لياقة جيدة (Fit)',
    this.summaryReport = 'توزيع الكتلة العضلية والدهون في المعدل المثالي مع مؤشر سوائل متزن.',
    this.nutritionPlan = 'احتياج يومي 2200 سعرة حرارية، 140 جم بروتين، شرب 3.5 لتر ماء.',
    this.workoutTarget = 'التركيز على تمارين القوة المركبة مع كارديو خفيف مرتين أسبوعياً.',
    this.scanSource = 'كاميرا الهاتف المباشرة (AI OCR)',
    this.scannedAt = '',
  });

  Map<String, dynamic> toJson() => {
    'weight': weight,
    'height': height,
    'age': age,
    'fat': fat,
    'muscle': muscle,
    'water': water,
    'bmr': bmr,
    'bmi': bmi,
    'visceralFat': visceralFat,
    'score': score,
    'evaluation': evaluation,
    'summaryReport': summaryReport,
    'nutritionPlan': nutritionPlan,
    'workoutTarget': workoutTarget,
    'scanSource': scanSource,
    'scannedAt': scannedAt,
  };

  factory InBodyData.fromJson(Map<String, dynamic> json) {
    return InBodyData(
      weight: (json['weight'] as num?)?.toDouble() ?? 75.0,
      height: (json['height'] as num?)?.toInt() ?? 175,
      age: (json['age'] as num?)?.toInt() ?? 25,
      fat: (json['fat'] as num?)?.toDouble() ?? 15.0,
      muscle: (json['muscle'] as num?)?.toDouble() ?? 38.0,
      water: (json['water'] as num?)?.toDouble() ?? 52.0,
      bmr: (json['bmr'] as num?)?.toInt() ?? 1750,
      bmi: (json['bmi'] as num?)?.toDouble() ?? 24.5,
      visceralFat: (json['visceralFat'] as num?)?.toInt() ?? 4,
      score: (json['score'] as num?)?.toInt() ?? 82,
      evaluation: json['evaluation'] ?? 'لياقة طبيعية (Fit)',
      summaryReport: json['summaryReport'] ?? 'توزيع الكتلة العضلية والدهون في المعدل المثالي.',
      nutritionPlan: json['nutritionPlan'] ?? 'احتياج يومي 2200 سعرة، 140 جم بروتين، 3 لتر ماء.',
      workoutTarget: json['workoutTarget'] ?? 'تمارين مقاومة منتظمة مع تمارين تنشيف.',
      scanSource: json['scanSource'] ?? 'كاميرا الهاتف (AI OCR)',
      scannedAt: json['scannedAt'] ?? DateTime.now().toIso8601String(),
    );
  }
}

class InBodyScanException implements Exception {
  final String message;
  InBodyScanException(this.message);

  @override
  String toString() => message;
}

class InBodyScannerService {
  static const String _baseUrl = 'https://sas-dusky.vercel.app';

  /// Sends a scan request to the AI InBody OCR parser
  static Future<InBodyData> scanInBodyReport({
    String? imageBase64,
    String? ocrText,
    String? memberId,
    double? parsedWeight,
    double? parsedMuscle,
    double? parsedFat,
    double? parsedWater,
    double? parsedBmi,
    int? parsedBmr,
    int? parsedVisceral,
    int? parsedScore,
    int? initialHeight,
    int? initialAge,
  }) async {
    try {
      final res = await http.post(
        Uri.parse('$_baseUrl/api/inbody/scan'),
        headers: await AuthService.authHeaders(),
        body: jsonEncode({
          'imageBase64': imageBase64,
          'ocrText': ocrText,
          'memberId': memberId,
          'weight': parsedWeight,
          'muscle': parsedMuscle,
          'fat': parsedFat,
          'water': parsedWater,
          'bmi': parsedBmi,
          'bmr': parsedBmr,
          'visceralFat': parsedVisceral,
          'score': parsedScore,
          'height': initialHeight,
          'age': initialAge,
        }),
      ).timeout(const Duration(seconds: 15));

      final data = jsonDecode(utf8.decode(res.bodyBytes));
      if (res.statusCode == 200 && data['success'] == true && data['inbody'] != null) {
        return InBodyData.fromJson(data['inbody']);
      } else {
        final errorMsg = data['message'] ?? 'فشل التعرف على ورقة InBody: لم يتم اكتشاف جدول قياسات صالح في الصورة.';
        throw InBodyScanException(errorMsg);
      }
    } on InBodyScanException {
      rethrow;
    } catch (e) {
      throw InBodyScanException('تعذر استخراج بيانات ورقة الـ InBody: $e');
    }
  }

  /// Opens the interactive AI InBody Camera Scanner modal
  static Future<InBodyData?> showScanModal(BuildContext context, {
    String? memberId,
    double? currentWeight,
    int? currentHeight,
    int? currentAge,
  }) async {
    return showModalBottomSheet<InBodyData>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => _InBodyScannerModal(
        memberId: memberId,
        initialWeight: currentWeight,
        initialHeight: currentHeight,
        initialAge: currentAge,
      ),
    );
  }
}

class _InBodyScannerModal extends StatefulWidget {
  final String? memberId;
  final double? initialWeight;
  final int? initialHeight;
  final int? initialAge;

  const _InBodyScannerModal({
    this.memberId,
    this.initialWeight,
    this.initialHeight,
    this.initialAge,
  });

  @override
  State<_InBodyScannerModal> createState() => _InBodyScannerModalState();
}

class _InBodyScannerModalState extends State<_InBodyScannerModal> with SingleTickerProviderStateMixin {
  final ImagePicker _picker = ImagePicker();
  XFile? _capturedImage;
  bool _isScanning = false;
  InBodyData? _scannedData;
  String? _errorMessage;

  late AnimationController _animController;
  late Animation<double> _laserAnimation;

  @override
  void initState() {
    super.initState();
    _animController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1500),
    );
    _laserAnimation = Tween<double>(begin: 0.0, end: 1.0).animate(
      CurvedAnimation(parent: _animController, curve: Curves.easeInOut),
    );
  }

  @override
  void dispose() {
    _animController.dispose();
    super.dispose();
  }

  static final List<RegExp> _weightPatterns = [
    RegExp(r'(?:weight|body weight|wt|الوزن)[\s:=]*([0-9]{2,3}(?:\.[0-9]+)?)', caseSensitive: false),
    RegExp(r'([0-9]{2,3}(?:\.[0-9]+)?)\s*(?:kg|كجم|كيلو)\b', caseSensitive: false),
  ];

  static final List<RegExp> _musclePatterns = [
    RegExp(r'(?:skeletal muscle mass|skeletal muscle|s\.?m\.?m|الكتلة العضلية|العضلات)[\s:=]*([0-9]{2,3}(?:\.[0-9]+)?)', caseSensitive: false),
    RegExp(r'(?:muscle mass|muscle)[\s:=]*([0-9]{2,3}(?:\.[0-9]+)?)', caseSensitive: false),
  ];

  static final List<RegExp> _fatPatterns = [
    RegExp(r'(?:percent body fat|p\.?b\.?f|body fat mass|b\.?f\.?m|body fat|fat percentage|نسبة الدهون|دهون الجسم)[\s:=]*([0-9]{1,2}(?:\.[0-9]+)?)', caseSensitive: false),
    RegExp(r'([0-9]{1,2}(?:\.[0-9]+)?)\s*%\s*(?:fat|دهون)', caseSensitive: false),
    RegExp(r'fat[\s:=]*([0-9]{1,2}(?:\.[0-9]+)?)', caseSensitive: false),
  ];

  static final List<RegExp> _waterPatterns = [
    RegExp(r'(?:total body water|t\.?b\.?w|water|السوائل|ماء الجسم)[\s:=]*([0-9]{2,3}(?:\.[0-9]+)?)', caseSensitive: false),
  ];

  static final List<RegExp> _bmiPatterns = [
    RegExp(r'(?:b\.?m\.?i|body mass index|مؤشر كتلة الجسم)[\s:=]*([0-9]{1,2}(?:\.[0-9]+)?)', caseSensitive: false),
  ];

  static final List<RegExp> _bmrPatterns = [
    RegExp(r'(?:b\.?m\.?r|basal metabolic rate|معدل الحرق|الأيض الأساسي)[\s:=]*([0-9]{3,4})', caseSensitive: false),
    RegExp(r'([0-9]{3,4})\s*(?:kcal|سعرة)', caseSensitive: false),
  ];

  static final List<RegExp> _visceralPatterns = [
    RegExp(r'(?:visceral fat level|visceral fat|v\.?f\.?l|الدهون الحشوية)[\s:=]*([0-9]{1,2})', caseSensitive: false),
  ];

  static final List<RegExp> _scorePatterns = [
    RegExp(r'(?:inbody score|fitness score|score|نقاط الجسم|تقييم inbody)[\s:=]*([0-9]{2,3})', caseSensitive: false),
  ];

  double? _extractMetric(String text, List<RegExp> patterns) {
    for (final pattern in patterns) {
      final match = pattern.firstMatch(text);
      if (match != null && match.groupCount >= 1) {
        final val = double.tryParse(match.group(1)!);
        if (val != null) return val;
      }
    }
    return null;
  }

  int? _extractIntMetric(String text, List<RegExp> patterns) {
    for (final pattern in patterns) {
      final match = pattern.firstMatch(text);
      if (match != null && match.groupCount >= 1) {
        final val = int.tryParse(match.group(1)!);
        if (val != null) return val;
      }
    }
    return null;
  }

  Future<void> _captureWithCamera() async {
    try {
      setState(() {
        _errorMessage = null;
      });
      final photo = await _picker.pickImage(
        source: ImageSource.camera,
        maxWidth: 1920,
        maxHeight: 1920,
        imageQuality: 88,
      );
      if (photo != null) {
        _processImage(photo);
      }
    } catch (e) {
      setState(() {
        _errorMessage = 'تعذر الوصول إلى الكاميرا. يرجى التأكد من منح صلاحية الكاميرا للتطبيق.';
      });
    }
  }

  Future<void> _pickFromGallery() async {
    try {
      setState(() {
        _errorMessage = null;
      });
      final photo = await _picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 1920,
        maxHeight: 1920,
        imageQuality: 88,
      );
      if (photo != null) {
        _processImage(photo);
      }
    } catch (e) {
      setState(() {
        _errorMessage = 'تعذر فتح المعرض: $e';
      });
    }
  }

  Future<void> _processImage(XFile imageFile) async {
    setState(() {
      _capturedImage = imageFile;
      _isScanning = true;
      _scannedData = null;
      _errorMessage = null;
    });

    _animController.repeat(reverse: true);

    TextRecognizer? textRecognizer;
    try {
      // 1. Google ML Kit On-Device Text Recognition
      textRecognizer = TextRecognizer(script: TextRecognitionScript.latin);
      final inputImage = InputImage.fromFilePath(imageFile.path);
      final RecognizedText recognizedText = await textRecognizer.processImage(inputImage);
      final rawText = recognizedText.text;

      // 2. Strict Real InBody Sheet Verification
      final lower = rawText.toLowerCase();
      final inbodyMarkers = [
        'inbody',
        'composition',
        'skeletal',
        'muscle',
        'smm',
        'body fat',
        'pbf',
        'bfm',
        'tbw',
        'total body water',
        'bmi',
        'bmr',
        'visceral',
        'impedance',
        'ffm',
        'lean body mass',
        'fitness score',
        'الوزن',
        'عضل',
        'دهون',
        'سوائل',
      ];

      int markerCount = 0;
      for (final marker in inbodyMarkers) {
        if (lower.contains(marker)) {
          markerCount++;
        }
      }

      double? weight = _extractMetric(rawText, _weightPatterns);
      double? muscle = _extractMetric(rawText, _musclePatterns);
      double? fat = _extractMetric(rawText, _fatPatterns);
      double? water = _extractMetric(rawText, _waterPatterns);
      double? bmi = _extractMetric(rawText, _bmiPatterns);
      int? bmr = _extractIntMetric(rawText, _bmrPatterns);
      int? visceral = _extractIntMetric(rawText, _visceralPatterns);
      int? score = _extractIntMetric(rawText, _scorePatterns);

      // Biological sanity checks
      if (weight != null && (weight < 30 || weight > 260)) weight = null;
      if (muscle != null && (muscle < 10 || muscle > 120)) muscle = null;
      if (fat != null && (fat < 3 || fat > 65)) fat = null;

      final bool hasAnyMetric = weight != null || muscle != null || fat != null;
      final bool isValidInBody = (markerCount >= 2) || (markerCount >= 1 && hasAnyMetric) || (weight != null && muscle != null);

      // Rejection: if user photographed the floor, wall, desk, chair, person, or non-InBody document
      if (rawText.trim().length < 15 || !isValidInBody) {
        if (mounted) {
          setState(() {
            _isScanning = false;
            _scannedData = null;
            _errorMessage = 'فشل التعرف على ورقة InBody:\nلم يتم اكتشاف أي جدول قياسات أو ورقة فحص InBody في الصورة الملتقطة. يرجى توجيه الكاميرا لورقة فحص مطبوعة بوضوح وإعادة المحاولة.';
          });
          _animController.stop();
        }
        return;
      }

      // 3. Real InBody Confirmed -> Send to Backend AI Engine
      final bytes = await imageFile.readAsBytes();
      final base64Str = base64Encode(bytes);

      final result = await InBodyScannerService.scanInBodyReport(
        imageBase64: base64Str,
        ocrText: rawText,
        memberId: widget.memberId,
        parsedWeight: weight,
        parsedMuscle: muscle,
        parsedFat: fat,
        parsedWater: water,
        parsedBmi: bmi,
        parsedBmr: bmr,
        parsedVisceral: visceral,
        parsedScore: score,
        initialHeight: widget.initialHeight,
        initialAge: widget.initialAge,
      );

      if (mounted) {
        setState(() {
          _isScanning = false;
          _scannedData = result;
        });
        _animController.stop();
      }
    } on InBodyScanException catch (e) {
      if (mounted) {
        setState(() {
          _isScanning = false;
          _scannedData = null;
          _errorMessage = e.message;
        });
        _animController.stop();
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isScanning = false;
          _scannedData = null;
          _errorMessage = 'فشل التعرف على ورقة InBody: لم نتمكن من قراءة البيانات ضوئياً. تأكد من وضوح الإضاءة والتصوير المباشر للورقة.';
        });
        _animController.stop();
      }
    } finally {
      textRecognizer?.close();
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(32)),
      ),
      padding: EdgeInsets.only(
        top: 20,
        left: 20,
        right: 20,
        bottom: bottomInset > 0 ? bottomInset + 16 : 24,
      ),
      child: SingleChildScrollView(
        physics: const BouncingScrollPhysics(),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Modal Handle Bar
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: const Color(0xFFE2E8F0),
                  borderRadius: BorderRadius.circular(10),
                ),
              ),
            ),
            const SizedBox(height: 16),

            // Header Title
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppTheme.primary.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: const Icon(LucideIcons.camera, color: AppTheme.primary, size: 22),
                    ),
                    const SizedBox(width: 12),
                    const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'مسح ورقة InBody بالكاميرا (AI)',
                          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
                        ),
                        Text(
                          'تصوير التقرير الورقي وسحب القياسات بالذكاء الاصطناعي',
                          style: TextStyle(fontSize: 10, color: Color(0xFF64748B)),
                        ),
                      ],
                    ),
                  ],
                ),
                IconButton(
                  icon: const Icon(LucideIcons.x, size: 20),
                  onPressed: () => Navigator.pop(context),
                ),
              ],
            ),
            const SizedBox(height: 18),

            // Error Message if any
            if (_errorMessage != null) ...[
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xFFFECACA)),
                ),
                child: Row(
                  children: [
                    const Icon(LucideIcons.alertCircle, color: Color(0xFFDC2626), size: 18),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _errorMessage!,
                        style: const TextStyle(fontSize: 11, color: Color(0xFF991B1B), fontWeight: FontWeight.bold),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
            ],

            // 1. Captured Photo or Camera Action Viewfinder
            if (_capturedImage != null) ...[
              // Photo Viewfinder with AI Laser Scanner
              ClipRRect(
                borderRadius: BorderRadius.circular(20),
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    Container(
                      height: 220,
                      width: double.infinity,
                      decoration: BoxDecoration(
                        color: Colors.black,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Image.file(
                        File(_capturedImage!.path),
                        fit: BoxFit.cover,
                      ),
                    ),
                    // Dark semi-transparent overlay when scanning
                    if (_isScanning)
                      Container(
                        height: 220,
                        width: double.infinity,
                        color: Colors.black.withValues(alpha: 0.4),
                      ),
                    // Animated Laser Scanner Line
                    if (_isScanning)
                      AnimatedBuilder(
                        animation: _laserAnimation,
                        builder: (context, child) {
                          return Positioned(
                            top: _laserAnimation.value * 210,
                            left: 0,
                            right: 0,
                            child: Container(
                              height: 3,
                              decoration: BoxDecoration(
                                gradient: const LinearGradient(
                                  colors: [Colors.transparent, Color(0xFF10B981), Color(0xFF0245EC), Colors.transparent],
                                ),
                                boxShadow: [
                                  BoxShadow(
                                    color: const Color(0xFF0245EC).withValues(alpha: 0.8),
                                    blurRadius: 10,
                                    spreadRadius: 2,
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    // Scanning Status Badge
                    if (_isScanning)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.75),
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: Colors.white24),
                        ),
                        child: const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            SizedBox(
                              width: 14,
                              height: 14,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                            ),
                            SizedBox(width: 8),
                            Text(
                              'جاري قراءة الورقة واستخراج الأرقام بالذكاء الاصطناعي...',
                              style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // Action buttons to retry if scanning failed or no data extracted
              if (_scannedData == null && !_isScanning) ...[
                Row(
                  children: [
                    Expanded(
                      child: ElevatedButton.icon(
                        onPressed: _captureWithCamera,
                        icon: const Icon(LucideIcons.camera, size: 18),
                        label: const Text('إعادة التصوير بالكاميرا', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.primary,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(vertical: 14),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                          elevation: 0,
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _pickFromGallery,
                        icon: const Icon(LucideIcons.image, size: 18, color: Color(0xFF334155)),
                        label: const Text('اختيار من المعرض', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Color(0xFF334155))),
                        style: OutlinedButton.styleFrom(
                          side: const BorderSide(color: Color(0xFFCBD5E1)),
                          padding: const EdgeInsets.symmetric(vertical: 14),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
              ],
            ] else ...[
              // Camera Call-To-Action Box
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [Color(0xFF0F172A), Color(0xFF1E293B)],
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  ),
                  borderRadius: BorderRadius.circular(24),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.15),
                      blurRadius: 16,
                      offset: const Offset(0, 6),
                    ),
                  ],
                ),
                child: Column(
                  children: [
                    Container(
                      width: 56,
                      height: 56,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.12),
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white30, width: 2),
                      ),
                      child: const Center(
                        child: Icon(LucideIcons.scanLine, color: Colors.white, size: 28),
                      ),
                    ),
                    const SizedBox(height: 14),
                    const Text(
                      'التقط صورة لورقة فحص الـ InBody',
                      style: TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w900),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'سيتعرف الذكاء الاصطناعي تلقائياً على جداول الوزن ونسبة الدهون والكتلة العضلية والسوائل ومعدل الحرق',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Color(0xFF94A3B8), fontSize: 11),
                    ),
                    const SizedBox(height: 18),

                    Row(
                      children: [
                        Expanded(
                          child: ElevatedButton.icon(
                            onPressed: _captureWithCamera,
                            icon: const Icon(LucideIcons.camera, size: 18),
                            label: const Text('فتح الكاميرا الآن', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppTheme.primary,
                              foregroundColor: Colors.white,
                              padding: const EdgeInsets.symmetric(vertical: 14),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                              elevation: 0,
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: _pickFromGallery,
                            icon: const Icon(LucideIcons.image, size: 18, color: Colors.white),
                            label: const Text('من المعرض', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Colors.white)),
                            style: OutlinedButton.styleFrom(
                              side: const BorderSide(color: Colors.white30),
                              padding: const EdgeInsets.symmetric(vertical: 14),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
            ],

            // 2. Extracted Data & Written AI Reports
            if (_scannedData != null) ...[
              // Success Extracted Banner
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  color: const Color(0xFFECFDF5),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: const Color(0xFFA7F3D0)),
                ),
                child: Row(
                  children: [
                    const Icon(LucideIcons.checkCircle2, color: Color(0xFF059669), size: 18),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'تم استخراج كافة البيانات والتقارير بنجاح!',
                            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: Color(0xFF065F46)),
                          ),
                          Text(
                            'تقييم الحالة: ${_scannedData!.evaluation} (نقاط الجسم: ${_scannedData!.score}/100)',
                            style: const TextStyle(fontSize: 10, color: Color(0xFF047857), fontWeight: FontWeight.w600),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // Metrics Tiles
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppTheme.border),
                ),
                child: Column(
                  children: [
                    Row(
                      children: [
                        _buildMetricBox('الوزن الكلي', '${_scannedData!.weight} كجم', LucideIcons.weight, AppTheme.primary),
                        const SizedBox(width: 8),
                        _buildMetricBox('نسبة الدهون', '${_scannedData!.fat}%', LucideIcons.pieChart, const Color(0xFFF59E0B)),
                        const SizedBox(width: 8),
                        _buildMetricBox('الكتلة العضلية', '${_scannedData!.muscle} كجم', LucideIcons.dumbbell, AppTheme.success),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        _buildMetricBox('السوائل TBW', '${_scannedData!.water} لتر', LucideIcons.droplets, const Color(0xFF0284C7)),
                        const SizedBox(width: 8),
                        _buildMetricBox('معدل الحرق BMR', '${_scannedData!.bmr} سعرة', LucideIcons.flame, const Color(0xFFEA580C)),
                        const SizedBox(width: 8),
                        _buildMetricBox('مؤشر BMI', '${_scannedData!.bmi}', LucideIcons.activity, const Color(0xFF7C3AED)),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // 3. Written AI Report Section
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.02),
                      blurRadius: 8,
                      offset: const Offset(0, 3),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Row(
                      children: [
                        Icon(LucideIcons.fileText, color: AppTheme.primary, size: 16),
                        SizedBox(width: 8),
                        Text(
                          'التقرير الطبي المكتوب وتوجيهات الذكاء الاصطناعي:',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),

                    // Analysis summary
                    Text(
                      _scannedData!.summaryReport,
                      style: const TextStyle(fontSize: 11, color: Color(0xFF334155), height: 1.5, fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 10),

                    // Nutrition plan
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFFBEB),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFFDE68A)),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(LucideIcons.apple, color: Color(0xFFD97706), size: 16),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'الخطة الغذائية: ${_scannedData!.nutritionPlan}',
                              style: const TextStyle(fontSize: 10, color: Color(0xFF92400E), fontWeight: FontWeight.w600),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),

                    // Workout target
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEFF6FF),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFBFDBFE)),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(LucideIcons.target, color: Color(0xFF2563EB), size: 16),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'هدف التمرين: ${_scannedData!.workoutTarget}',
                              style: const TextStyle(fontSize: 10, color: Color(0xFF1E40AF), fontWeight: FontWeight.w600),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Confirm and merge into profile button
              ElevatedButton.icon(
                onPressed: () {
                  Navigator.pop(context, _scannedData);
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.primary,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  elevation: 0,
                ),
                icon: const Icon(LucideIcons.checkCheck, size: 18),
                label: const Text(
                  'اعتماد ودمج البيانات في ملف الـ InBody',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w900),
                ),
              ),
              const SizedBox(height: 8),

              // Retake photo button
              TextButton.icon(
                onPressed: _captureWithCamera,
                icon: const Icon(LucideIcons.camera, size: 15),
                label: const Text('إعادة التقاط صورة أخرى للتقرير', style: TextStyle(fontSize: 11)),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildMetricBox(String title, String val, IconData icon, Color color) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppTheme.border),
        ),
        child: Column(
          children: [
            Icon(icon, size: 16, color: color),
            const SizedBox(height: 4),
            Text(
              val,
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: color),
            ),
            const SizedBox(height: 2),
            Text(
              title,
              style: const TextStyle(fontSize: 9, color: Color(0xFF64748B)),
              textAlign: TextAlign.center,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
      ),
    );
  }
}
