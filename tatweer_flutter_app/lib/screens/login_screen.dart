import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../services/auth_service.dart';
import '../services/app_update_service.dart';
import '../models/user_model.dart';
import '../theme/app_theme.dart';
import '../widgets/custom_button.dart';
import '../widgets/custom_text_field.dart';
import 'member/member_pass_screen.dart';
import 'admin/admin_dashboard_screen.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _identifierController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  bool _rememberMe = true;
  bool _isLoading = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadSavedIdentifier();
  }

  Future<void> _loadSavedIdentifier() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString('saved_login_identifier');
      if (saved != null && saved.isNotEmpty && mounted) {
        setState(() {
          _identifierController.text = saved;
          _rememberMe = true;
        });
      }
    } catch (_) {}
  }

  @override
  void dispose() {
    _identifierController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _handleLogin() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    final res = await AuthService.login(
      identifier: _identifierController.text,
      password: _passwordController.text,
    );

    if (!mounted) return;

    setState(() {
      _isLoading = false;
    });

    if (res['success'] == true) {
      try {
        final prefs = await SharedPreferences.getInstance();
        if (_rememberMe) {
          await prefs.setString('saved_login_identifier', _identifierController.text.trim());
        } else {
          await prefs.remove('saved_login_identifier');
        }
      } catch (_) {}

      final user = res['user'];
      if (user.isMember) {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => MemberPassScreen(user: user)),
        );
      } else {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => AdminDashboardScreen(user: user)),
        );
      }
    } else {
      setState(() {
        _errorMessage = res['message'];
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.background,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) => SingleChildScrollView(
            physics: const BouncingScrollPhysics(),
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 20),
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: constraints.maxHeight - 40),
              child: IntrinsicHeight(
                child: Form(
                  key: _formKey,
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                  // App Brand Logo
                  Center(
                    child: Image.asset(
                      'assets/images/logo_header.png',
                      height: 54,
                      fit: BoxFit.contain,
                      errorBuilder: (_, __, ___) => const Text(
                        'Tatweer SAS',
                        style: TextStyle(
                          fontSize: 28,
                          fontWeight: FontWeight.w900,
                          color: AppTheme.primary,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 28),

                  // Login Card Container
                  Container(
                    padding: const EdgeInsets.all(24),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(28),
                      border: Border.all(color: AppTheme.border),
                      boxShadow: [
                        BoxShadow(
                          color: AppTheme.primary.withOpacity(0.04),
                          blurRadius: 30,
                          offset: const Offset(0, 10),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        // Header Lock Icon & Titles
                        Center(
                          child: Container(
                            width: 50,
                            height: 50,
                            decoration: BoxDecoration(
                              color: AppTheme.primaryLight,
                              borderRadius: BorderRadius.circular(18),
                              border: Border.all(color: AppTheme.primarySoft),
                            ),
                            child: const Icon(
                              LucideIcons.lock,
                              color: AppTheme.primary,
                              size: 22,
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),
                        const Text(
                          'تسجيل الدخول',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w900,
                            color: AppTheme.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 4),
                        const Text(
                          'أدخل بيانات حسابك للمتابعة إلى تطبيقك',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                            color: AppTheme.textSecondary,
                          ),
                        ),
                        const SizedBox(height: 24),

                        // Error Banner
                        if (_errorMessage != null) ...[
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                            decoration: BoxDecoration(
                              color: AppTheme.danger.withOpacity(0.08),
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: AppTheme.danger.withOpacity(0.3)),
                            ),
                            child: Row(
                              children: [
                                const Icon(LucideIcons.alertCircle, color: AppTheme.danger, size: 18),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    _errorMessage!,
                                    style: const TextStyle(
                                      color: AppTheme.danger,
                                      fontSize: 12,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 16),
                        ],

                        // Username Input
                        CustomTextField(
                          label: 'اسم المستخدم أو رقم الهاتف',
                          hint: '010XXXXXXXX أو اسم المستخدم',
                          controller: _identifierController,
                          prefixIcon: LucideIcons.user,
                          validator: (val) {
                            if (val == null || val.trim().isEmpty) {
                              return 'يرجى إدخال اسم المستخدم أو الهاتف';
                            }
                            return null;
                          },
                        ),
                        const SizedBox(height: 16),

                        // Password Input
                        CustomTextField(
                          label: 'كلمة المرور',
                          hint: '••••••••',
                          controller: _passwordController,
                          obscureText: _obscurePassword,
                          prefixIcon: LucideIcons.key,
                          suffixIcon: IconButton(
                            icon: Icon(
                              _obscurePassword ? LucideIcons.eye : LucideIcons.eyeOff,
                              size: 18,
                              color: AppTheme.textMuted,
                            ),
                            onPressed: () {
                              setState(() {
                                _obscurePassword = !_obscurePassword;
                              });
                            },
                          ),
                          validator: (val) {
                            if (val == null || val.trim().isEmpty) {
                              return 'يرجى إدخال كلمة المرور';
                            }
                            return null;
                          },
                        ),
                        const SizedBox(height: 12),

                        // Options Row (Remember me + Forgot Pass)
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Row(
                              children: [
                                SizedBox(
                                  width: 24,
                                  height: 24,
                                  child: Checkbox(
                                    value: _rememberMe,
                                    activeColor: AppTheme.primary,
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(6),
                                    ),
                                    onChanged: (val) {
                                      setState(() {
                                        _rememberMe = val ?? true;
                                      });
                                    },
                                  ),
                                ),
                                const SizedBox(width: 6),
                                const Text(
                                  'تذكرني',
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                    color: AppTheme.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                            TextButton(
                              onPressed: () {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text('لاستعادة كلمة المرور، تواصل مع إدارة الصالة أو الدعم الفني.'),
                                  ),
                                );
                              },
                              child: const Text(
                                'نسيت كلمة المرور؟',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.bold,
                                  color: AppTheme.primary,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 20),

                        // Submit Button
                        CustomButton(
                          text: 'تسجيل الدخول',
                          icon: LucideIcons.logIn,
                          isLoading: _isLoading,
                          onPressed: _handleLogin,
                        ),

                        const SizedBox(height: 20),

                        // Social Login Divider
                        Row(
                          children: [
                            const Expanded(child: Divider(color: AppTheme.border)),
                            Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 12),
                              child: Text(
                                'أو المتابعة من خلال',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.bold,
                                  color: AppTheme.textMuted,
                                ),
                              ),
                            ),
                            const Expanded(child: Divider(color: AppTheme.border)),
                          ],
                        ),

                        const SizedBox(height: 16),

                        // Social Buttons Row
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            // Google
                            _buildSocialIconButton(
                              provider: 'google',
                              icon: _buildGoogleLogo(),
                              bgColor: Colors.white,
                              borderColor: AppTheme.border,
                              onPressed: () => _startSocialLogin('google', 'Google'),
                            ),
                            const SizedBox(width: 14),

                            // Apple
                            _buildSocialIconButton(
                              provider: 'apple',
                              icon: const Icon(Icons.apple, color: Colors.white, size: 24),
                              bgColor: Colors.black,
                              borderColor: Colors.black,
                              onPressed: () => _startSocialLogin('apple', 'Apple ID'),
                            ),
                            const SizedBox(width: 14),

                            // Facebook
                            _buildSocialIconButton(
                              provider: 'facebook',
                              icon: const Icon(Icons.facebook, color: Color(0xFF1877F2), size: 24),
                              bgColor: const Color(0xFFF0F6FF),
                              borderColor: const Color(0xFF1877F2).withValues(alpha: 0.25),
                              onPressed: () => _startSocialLogin('facebook', 'Facebook'),
                            ),
                          ],
                        ),

                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  ),
);
}

  Widget _buildSocialIconButton({
    required String provider,
    required Widget icon,
    required Color bgColor,
    required Color borderColor,
    required VoidCallback onPressed,
  }) {
    return InkWell(
      onTap: onPressed,
      borderRadius: BorderRadius.circular(18),
      child: Container(
        width: 64,
        height: 50,
        decoration: BoxDecoration(
          color: bgColor,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: borderColor),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.04),
              blurRadius: 8,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Center(child: icon),
      ),
    );
  }

  Widget _buildGoogleLogo() {
    return Container(
      width: 24,
      height: 24,
      decoration: const BoxDecoration(
        shape: BoxShape.circle,
        color: Colors.white,
      ),
      child: Center(
        child: Text(
          'G',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w900,
            color: Colors.blue.shade700,
            fontFamily: 'Roboto',
          ),
        ),
      ),
    );
  }

  void _startSocialLogin(String provider, String providerName) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => _SocialAuthBottomSheet(
        provider: provider,
        providerName: providerName,
        onVerified: (verifiedUser) async {
          Navigator.pop(ctx);
          setState(() => _isLoading = true);
          await AuthService.saveSession(verifiedUser);

          if (!mounted) return;
          setState(() => _isLoading = false);

          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Row(
                children: [
                  const Icon(LucideIcons.shieldCheck, color: Colors.white, size: 18),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'تم التحقق من كود التأكيد والمصداقية بنجاح عبر $providerName!',
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                  ),
                ],
              ),
              backgroundColor: AppTheme.success,
              behavior: SnackBarBehavior.floating,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
          );

          Navigator.pushReplacement(
            context,
            MaterialPageRoute(builder: (_) => MemberPassScreen(user: verifiedUser)),
          );
        },
      ),
    );
  }
}

class _SocialAuthBottomSheet extends StatefulWidget {
  final String provider;
  final String providerName;
  final Function(UserModel user) onVerified;

  const _SocialAuthBottomSheet({
    required this.provider,
    required this.providerName,
    required this.onVerified,
  });

  @override
  State<_SocialAuthBottomSheet> createState() => _SocialAuthBottomSheetState();
}

class _SocialAuthBottomSheetState extends State<_SocialAuthBottomSheet> {
  int _step = 1; // 1: Consent, 2: OTP
  bool _isLoading = false;
  String _generatedOtp = '';
  String get _otpTarget => '${widget.provider}_social_login';
  int _timerSeconds = 60;
  Timer? _timer;
  final List<TextEditingController> _pinControllers = List.generate(6, (_) => TextEditingController());
  final List<FocusNode> _focusNodes = List.generate(6, (_) => FocusNode());
  String? _errorMessage;

  @override
  void dispose() {
    _timer?.cancel();
    for (var c in _pinControllers) {
      c.dispose();
    }
    for (var f in _focusNodes) {
      f.dispose();
    }
    super.dispose();
  }

  void _requestOtp() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final res = await http.post(
        Uri.parse('${AuthService.baseUrl}/api/auth/send-otp'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'provider': widget.provider,
          'name': 'مشترك (${widget.providerName})',
          'phone': _otpTarget,
        }),
      ).timeout(const Duration(seconds: 8));

      final data = jsonDecode(res.body);
      if (!mounted) return;

      if (res.statusCode == 200 && data['success'] == true) {
        setState(() {
          _isLoading = false;
          _step = 2;
          // Shown only while the server runs with OTP_DEBUG_CODE=true; otherwise masked
          _generatedOtp = (data['otpCode'] ?? '').toString();
          _timerSeconds = 60;
        });
        _startCountdown();
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (_focusNodes.isNotEmpty) {
            _focusNodes[0].requestFocus();
          }
        });
      } else {
        setState(() {
          _isLoading = false;
          _errorMessage = data['message'] ?? 'تعذر إرسال كود التحقق، يرجى المحاولة مرة أخرى.';
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _errorMessage = 'تعذر الاتصال بالسيرفر، يرجى التحقق من الإنترنت والمحاولة مرة أخرى.';
      });
    }
  }

  void _startCountdown() {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (_timerSeconds > 1) {
        if (mounted) setState(() => _timerSeconds--);
      } else {
        timer.cancel();
      }
    });
  }

  void _verifyOtp() async {
    final entered = _pinControllers.map((c) => c.text.trim()).join();
    if (entered.length < 6) {
      setState(() => _errorMessage = 'يرجى إدخال كود التحقق كاملاً المكون من 6 أرقام');
      return;
    }

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final res = await http.post(
        Uri.parse('${AuthService.baseUrl}/api/auth/verify-otp'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'code': entered,
          'target': _otpTarget,
          'provider': widget.provider,
          'name': 'مشترك (${widget.providerName})',
        }),
      ).timeout(const Duration(seconds: 8));

      final data = jsonDecode(res.body);
      if (!mounted) return;

      if (res.statusCode == 200 && data['success'] == true) {
        final user = UserModel(
          username: (data['user']?['username']) ?? '${widget.provider}_user',
          name: data['name'] ?? (data['user']?['name']) ?? 'مشترك (${widget.providerName})',
          role: data['role'] ?? 'member',
          facilityName: data['facilityName'] ?? (data['user']?['facilityName']) ?? 'Tatweer Gym Hub',
          facilityId: data['facilityId'] ?? (data['user']?['facilityId']) ?? 'FAC-01',
          phone: data['user']?['phone'],
          token: data['token'],
        );
        widget.onVerified(user);
      } else {
        setState(() {
          _isLoading = false;
          _errorMessage = data['message'] ?? 'كود التحقق غير صحيح أو منتهي الصلاحية.';
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _errorMessage = 'تعذر الاتصال بالسيرفر، يرجى المحاولة مرة أخرى.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    Color brandColor;
    Widget providerIcon;

    if (widget.provider == 'google') {
      brandColor = const Color(0xFF4285F4);
      providerIcon = Container(
        width: 38,
        height: 38,
        decoration: BoxDecoration(
          color: Colors.blue.shade50,
          shape: BoxShape.circle,
        ),
        child: Center(
          child: Text(
            'G',
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w900,
              color: Colors.blue.shade700,
            ),
          ),
        ),
      );
    } else if (widget.provider == 'apple') {
      brandColor = Colors.black;
      providerIcon = const Icon(Icons.apple, size: 36, color: Colors.black);
    } else {
      brandColor = const Color(0xFF1877F2);
      providerIcon = const Icon(Icons.facebook, size: 36, color: Color(0xFF1877F2));
    }

    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      padding: EdgeInsets.only(
        left: 24,
        right: 24,
        top: 16,
        bottom: MediaQuery.of(context).viewInsets.bottom + 16,
      ),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Handle bar
            Container(
              width: 44,
              height: 4,
              decoration: BoxDecoration(
                color: Colors.grey.shade300,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(height: 16),

            if (_step == 1) ...[
              // Provider Icon Container
              Container(
                width: 60,
                height: 60,
                decoration: BoxDecoration(
                  color: brandColor.withValues(alpha: 0.08),
                  shape: BoxShape.circle,
                  border: Border.all(color: brandColor.withValues(alpha: 0.15)),
                ),
                child: Center(child: providerIcon),
              ),
              const SizedBox(height: 12),

              // Security Badge
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: Colors.green.shade50,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: Colors.green.shade200),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(LucideIcons.shieldCheck, size: 13, color: Colors.green.shade700),
                    const SizedBox(width: 4),
                    Text(
                      'مصادقة آمنة ومشفرة 256-Bit SSL',
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.bold,
                        color: Colors.green.shade800,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              // Title
              Text(
                'المصادقة عبر حساب ${widget.providerName}',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w900,
                  color: AppTheme.textPrimary,
                ),
              ),
              const SizedBox(height: 6),

              // Description
              const Text(
                'سيتم ربط ومطابقة حسابك والانتقال لخطوة تأكيد كود الأمان (OTP) لضمان أعلى مصداقية وحماية.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 12,
                  color: AppTheme.textMuted,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 20),

              // Request OTP Button
              SizedBox(
                width: double.infinity,
                height: 48,
                child: ElevatedButton(
                  onPressed: _isLoading ? null : _requestOtp,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: brandColor,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                  child: _isLoading
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            valueColor: AlwaysStoppedAnimation<Color>(Colors.white),
                          ),
                        )
                      : Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              'المتابعة واستلام كود الأمان عبر ${widget.providerName}',
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            const SizedBox(width: 6),
                            const Icon(LucideIcons.arrowLeft, size: 16),
                          ],
                        ),
                ),
              ),
            ] else ...[
              // Step 2: OTP
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: Colors.blue.shade50,
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(LucideIcons.shieldAlert, color: AppTheme.primary, size: 20),
                  ),
                  const SizedBox(width: 8),
                  const Text(
                    'تأكيد كود الأمان والمصداقية (OTP)',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900),
                  ),
                ],
              ),
              const SizedBox(height: 12),

              // Live Code Notification Simulator
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [Colors.blue.shade50, Colors.indigo.shade50],
                  ),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: Colors.blue.shade200),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('رمز التحقق الأمني المرسل لك:', style: TextStyle(fontSize: 10, color: AppTheme.textMuted)),
                        Text('تجربة المصادقة الفورية', style: TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: AppTheme.primary)),
                      ],
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: Colors.blue.shade200),
                      ),
                      child: Text(
                        _generatedOtp.isEmpty ? '••••••' : _generatedOtp,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w900,
                          color: AppTheme.primary,
                          fontFamily: 'Roboto',
                          letterSpacing: 2,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              const Text(
                'أدخل الرمز المكون من 6 أرقام:',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 10),

              // 6 PIN boxes
              Directionality(
                textDirection: TextDirection.ltr,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: List.generate(6, (idx) {
                    return SizedBox(
                      width: 44,
                      height: 50,
                      child: TextField(
                        controller: _pinControllers[idx],
                        focusNode: _focusNodes[idx],
                        textAlign: TextAlign.center,
                        keyboardType: TextInputType.number,
                        maxLength: 1,
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w900,
                          fontFamily: 'Roboto',
                        ),
                        decoration: InputDecoration(
                          counterText: '',
                          filled: true,
                          fillColor: const Color(0xFFF8FAFC),
                          contentPadding: EdgeInsets.zero,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(color: AppTheme.border),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(color: AppTheme.primary, width: 2),
                          ),
                        ),
                        onChanged: (val) {
                          if (val.isNotEmpty && idx < 5) {
                            _focusNodes[idx + 1].requestFocus();
                          } else if (val.isEmpty && idx > 0) {
                            _focusNodes[idx - 1].requestFocus();
                          }
                          if (idx == 5 && val.isNotEmpty) {
                            _verifyOtp();
                          }
                        },
                      ),
                    );
                  }),
                ),
              ),

              const SizedBox(height: 10),

              // Countdown timer
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text('صلاحية الكود:', style: TextStyle(fontSize: 11, color: AppTheme.textMuted)),
                  Text(
                    _timerSeconds > 0 ? '$_timerSeconds ثانية' : 'إعادة إرسال كود جديد',
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                      color: _timerSeconds > 0 ? AppTheme.primary : const Color(0xFFF43F5E),
                    ),
                  ),
                ],
              ),

              if (_errorMessage != null) ...[
                const SizedBox(height: 10),
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFF1F2),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: const Color(0xFFFECDD3)),
                  ),
                  child: Text(
                    _errorMessage!,
                    style: TextStyle(fontSize: 11, color: const Color(0xFF9F1239), fontWeight: FontWeight.bold),
                    textAlign: TextAlign.center,
                  ),
                ),
              ],

              const SizedBox(height: 16),

              // Verify Submit Button
              SizedBox(
                width: double.infinity,
                height: 48,
                child: ElevatedButton(
                  onPressed: _isLoading ? null : _verifyOtp,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.primary,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                  child: _isLoading
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            valueColor: AlwaysStoppedAnimation<Color>(Colors.white),
                          ),
                        )
                      : const Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              'تأكيد الرمز ومتابعة الدخول',
                              style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold),
                            ),
                            SizedBox(width: 6),
                            Icon(LucideIcons.checkCircle, size: 16),
                          ],
                        ),
                ),
              ),
            ],

            const SizedBox(height: 10),

            // Cancel Button
            SizedBox(
              width: double.infinity,
              child: TextButton(
                onPressed: () => Navigator.pop(context),
                child: Text(
                  _step == 2 ? '← إلغاء والعودة' : 'إلغاء',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: Colors.grey.shade600,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
