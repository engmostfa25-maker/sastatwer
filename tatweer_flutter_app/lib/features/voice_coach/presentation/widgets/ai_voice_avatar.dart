import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../domain/entities/voice_session_state.dart';

class AiVoiceAvatar extends StatefulWidget {
  final VoiceCoachStatus status;
  final double size;
  final VoidCallback? onTap;

  const AiVoiceAvatar({
    super.key,
    required this.status,
    this.size = 220,
    this.onTap,
  });

  @override
  State<AiVoiceAvatar> createState() => _AiVoiceAvatarState();
}

class _AiVoiceAvatarState extends State<AiVoiceAvatar>
    with TickerProviderStateMixin {
  // 1. General ambient breathing / pulse
  late AnimationController _ambientCtrl;

  // 2. Eye blinking controller
  late AnimationController _blinkCtrl;

  // 3. Eye movement / scanning (for thinking/listening)
  late AnimationController _eyeMoveCtrl;

  // 4. Mouth talking / speech wave controller
  late AnimationController _mouthTalkCtrl;

  // 5. Halo soundwave pulse controller
  late AnimationController _haloPulseCtrl;

  @override
  void initState() {
    super.initState();

    // Ambient floating / breathing
    _ambientCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2400),
    )..repeat(reverse: true);

    // Periodic organic blink (every 3.5 seconds)
    _blinkCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 180),
    );
    _startPeriodicBlink();

    // Eye scanning & micro-movement
    _eyeMoveCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2000),
    )..repeat(reverse: true);

    // Speaking mouth animation (active rhythm)
    _mouthTalkCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 400),
    );

    // Outer glow wave
    _haloPulseCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1400),
    )..repeat();

    _updateStateAnimations(widget.status);
  }

  void _startPeriodicBlink() async {
    while (mounted) {
      await Future.delayed(Duration(milliseconds: 2500 + math.Random().nextInt(2000)));
      if (!mounted) break;
      // Do a quick double-blink or single blink
      await _blinkCtrl.forward();
      if (mounted) await _blinkCtrl.reverse();
      if (math.Random().nextBool() && mounted) {
        await Future.delayed(const Duration(milliseconds: 100));
        if (mounted) {
          await _blinkCtrl.forward();
          if (mounted) await _blinkCtrl.reverse();
        }
      }
    }
  }

  @override
  void didUpdateWidget(covariant AiVoiceAvatar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.status != widget.status) {
      _updateStateAnimations(widget.status);
    }
  }

  void _updateStateAnimations(VoiceCoachStatus status) {
    if (status == VoiceCoachStatus.speaking) {
      if (!_mouthTalkCtrl.isAnimating) {
        _mouthTalkCtrl.repeat(reverse: true);
      }
    } else {
      if (_mouthTalkCtrl.isAnimating) {
        _mouthTalkCtrl.animateTo(0.0, duration: const Duration(milliseconds: 200));
      }
    }
  }

  @override
  void dispose() {
    _ambientCtrl.dispose();
    _blinkCtrl.dispose();
    _eyeMoveCtrl.dispose();
    _mouthTalkCtrl.dispose();
    _haloPulseCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: widget.onTap,
      child: AnimatedBuilder(
        animation: Listenable.merge([
          _ambientCtrl,
          _blinkCtrl,
          _eyeMoveCtrl,
          _mouthTalkCtrl,
          _haloPulseCtrl,
        ]),
        builder: (context, child) {
          return CustomPaint(
            size: Size(widget.size, widget.size),
            painter: _AvatarPainter(
              status: widget.status,
              ambientVal: _ambientCtrl.value,
              blinkVal: _blinkCtrl.value,
              eyeMoveVal: _eyeMoveCtrl.value,
              mouthTalkVal: _mouthTalkCtrl.value,
              haloVal: _haloPulseCtrl.value,
            ),
          );
        },
      ),
    );
  }
}

class _AvatarPainter extends CustomPainter {
  final VoiceCoachStatus status;
  final double ambientVal;
  final double blinkVal;
  final double eyeMoveVal;
  final double mouthTalkVal;
  final double haloVal;

  _AvatarPainter({
    required this.status,
    required this.ambientVal,
    required this.blinkVal,
    required this.eyeMoveVal,
    required this.mouthTalkVal,
    required this.haloVal,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final baseRadius = (size.width / 2) * 0.78;

    // Theme colors based on status
    Color primaryGlow;
    Color secondaryGlow;
    Color eyeColor;

    switch (status) {
      case VoiceCoachStatus.listening:
        primaryGlow = const Color(0xFF10B981); // Emerald Green
        secondaryGlow = const Color(0xFF06B6D4); // Cyan
        eyeColor = const Color(0xFF34D399);
        break;
      case VoiceCoachStatus.processing:
        primaryGlow = const Color(0xFF8B5CF6); // Purple
        secondaryGlow = const Color(0xFF3B82F6); // Blue
        eyeColor = const Color(0xFFA78BFA);
        break;
      case VoiceCoachStatus.speaking:
        primaryGlow = const Color(0xFF2563EB); // Vivid Blue
        secondaryGlow = const Color(0xFF06B6D4); // Cyan
        eyeColor = const Color(0xFF60A5FA);
        break;
      case VoiceCoachStatus.error:
        primaryGlow = const Color(0xFFEF4444);
        secondaryGlow = const Color(0xFFF97316);
        eyeColor = const Color(0xFFF87171);
        break;
      case VoiceCoachStatus.interrupted:
      case VoiceCoachStatus.idle:
      default:
        primaryGlow = const Color(0xFF3B82F6);
        secondaryGlow = const Color(0xFF1D4ED8);
        eyeColor = const Color(0xFF93C5FD);
        break;
    }

    // 1. Concentric Expanding Aura Halo Rings
    final isDynamic = status == VoiceCoachStatus.listening ||
        status == VoiceCoachStatus.speaking ||
        status == VoiceCoachStatus.processing;

    for (int i = 0; i < (isDynamic ? 3 : 2); i++) {
      final ringProgress = (haloVal + (i * 0.33)) % 1.0;
      final ringRadius = baseRadius + (ringProgress * (size.width * 0.22));
      final ringOpacity = (1.0 - ringProgress) * (isDynamic ? 0.38 : 0.16);

      final haloPaint = Paint()
        ..color = primaryGlow.withValues(alpha: ringOpacity)
        ..style = PaintingStyle.stroke
        ..strokeWidth = isDynamic ? 2.5 : 1.5;
      canvas.drawCircle(center, ringRadius, haloPaint);
    }

    // 2. Outer Soft Neon Glow Blur
    final glowPaint = Paint()
      ..color = primaryGlow.withValues(alpha: isDynamic ? 0.28 : 0.14)
      ..maskFilter = MaskFilter.blur(BlurStyle.normal, isDynamic ? 28 : 16);
    canvas.drawCircle(center, baseRadius + 4, glowPaint);

    // 3. Head / Face Sphere (Glassmorphic Deep Space Gradient)
    final headRect = Rect.fromCircle(center: center, radius: baseRadius);
    final headPaint = Paint()
      ..shader = RadialGradient(
        center: const Alignment(-0.25, -0.35),
        radius: 0.95,
        colors: [
          const Color(0xFF1E293B), // Soft highlight slate
          const Color(0xFF0F172A), // Deep obsidian
          const Color(0xFF030712), // Pure deep dark rim
        ],
        stops: const [0.0, 0.65, 1.0],
      ).createShader(headRect);
    canvas.drawCircle(center, baseRadius, headPaint);

    // Head Border Ring
    final borderPaint = Paint()
      ..shader = SweepGradient(
        colors: [
          primaryGlow,
          secondaryGlow,
          primaryGlow.withValues(alpha: 0.4),
          primaryGlow,
        ],
      ).createShader(headRect)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5;
    canvas.drawCircle(center, baseRadius, borderPaint);

    // 4. Subtle Inner Face Visor Arc / Sports Helmet Accent
    final visorPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.05)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.0;
    canvas.drawArc(
      Rect.fromCircle(center: center, radius: baseRadius * 0.86),
      -math.pi * 0.75,
      math.pi * 1.5,
      false,
      visorPaint,
    );

    // 5. EYES (Dynamic, Expressive, Blinking)
    // Offset for thinking eye movements
    double eyeShiftX = 0;
    double eyeShiftY = 0;
    if (status == VoiceCoachStatus.processing) {
      eyeShiftX = (eyeMoveVal - 0.5) * 8.0;
      eyeShiftY = -4.0 + (eyeMoveVal * 2.0); // Looking slightly up
    } else if (status == VoiceCoachStatus.listening) {
      eyeShiftX = (eyeMoveVal - 0.5) * 3.0;
    }

    final eyeWidth = baseRadius * 0.28;
    final maxEyeHeight = baseRadius * 0.38;
    // Calculate blink squash height (normal height down to 2.5px when blinking)
    final currentEyeHeight = math.max(2.5, maxEyeHeight * (1.0 - blinkVal));

    final eyeSpacing = baseRadius * 0.36;
    final eyeCenterY = center.dy - (baseRadius * 0.16) + eyeShiftY;

    final leftEyeCenter = Offset(center.dx - eyeSpacing + eyeShiftX, eyeCenterY);
    final rightEyeCenter = Offset(center.dx + eyeSpacing + eyeShiftX, eyeCenterY);

    _drawExpressiveEye(
      canvas,
      leftEyeCenter,
      eyeWidth,
      currentEyeHeight,
      eyeColor,
      primaryGlow,
      isSpeaking: status == VoiceCoachStatus.speaking,
    );

    _drawExpressiveEye(
      canvas,
      rightEyeCenter,
      eyeWidth,
      currentEyeHeight,
      eyeColor,
      primaryGlow,
      isSpeaking: status == VoiceCoachStatus.speaking,
    );

    // 6. MOUTH (Speaking Lip-Sync / Listening Waves / Confident Smile)
    final mouthCenterY = center.dy + (baseRadius * 0.38);
    _drawExpressiveMouth(
      canvas,
      Offset(center.dx, mouthCenterY),
      baseRadius * 0.56,
      primaryGlow,
      secondaryGlow,
    );
  }

  void _drawExpressiveEye(
    Canvas canvas,
    Offset eyeCenter,
    double width,
    double height,
    Color eyeColor,
    Color glowColor, {
    required bool isSpeaking,
  }) {
    if (height <= 4.0) {
      // Closed blinking slit
      final slitPaint = Paint()
        ..color = eyeColor
        ..strokeWidth = 3.0
        ..strokeCap = StrokeCap.round;
      canvas.drawLine(
        Offset(eyeCenter.dx - width / 2, eyeCenter.dy),
        Offset(eyeCenter.dx + width / 2, eyeCenter.dy),
        slitPaint,
      );
      return;
    }

    // Outer Eye Glow
    final eyeGlow = Paint()
      ..color = glowColor.withValues(alpha: 0.45)
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 8);
    final eyeRect = Rect.fromCenter(center: eyeCenter, width: width, height: height);
    final eyeRRect = RRect.fromRectAndRadius(eyeRect, Radius.circular(width / 2));
    canvas.drawRRect(eyeRRect, eyeGlow);

    // Eye Body Gradient
    final eyeBodyPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          Colors.white,
          eyeColor,
          glowColor,
        ],
        stops: const [0.0, 0.45, 1.0],
      ).createShader(eyeRect);
    canvas.drawRRect(eyeRRect, eyeBodyPaint);

    // Internal High-Tech Pupil / Core Iris
    final pupilRadius = width * 0.22;
    final pupilPaint = Paint()..color = const Color(0xFF0F172A);
    canvas.drawCircle(eyeCenter, pupilRadius, pupilPaint);

    // Specular Reflection Dot (Makes eye look real & conscious)
    final glintPaint = Paint()..color = Colors.white;
    canvas.drawCircle(
      Offset(eyeCenter.dx - (width * 0.14), eyeCenter.dy - (height * 0.16)),
      width * 0.08,
      glintPaint,
    );
  }

  void _drawExpressiveMouth(
    Canvas canvas,
    Offset mouthCenter,
    double maxWidth,
    Color primaryColor,
    Color secondaryColor,
  ) {
    switch (status) {
      case VoiceCoachStatus.speaking:
        // TALKING LIP-SYNC ANIMATION:
        // Mouth opens, closes, and flexes in harmonic cadence
        final talkOpenFactor = math.sin(mouthTalkVal * math.pi);
        final openHeight = 12.0 + (talkOpenFactor * 22.0);
        final dynamicWidth = maxWidth * (0.82 + (talkOpenFactor * 0.22));

        final mouthRect = Rect.fromCenter(
          center: mouthCenter,
          width: dynamicWidth,
          height: openHeight,
        );

        // Glow blur behind mouth
        final mouthGlow = Paint()
          ..color = primaryColor.withValues(alpha: 0.5)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 10);
        final mouthRRect = RRect.fromRectAndRadius(mouthRect, const Radius.circular(20));
        canvas.drawRRect(mouthRRect, mouthGlow);

        // Inner Mouth Cavity
        final mouthPaint = Paint()
          ..shader = LinearGradient(
            colors: [
              const Color(0xFF1E293B),
              primaryColor,
              secondaryColor,
            ],
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
          ).createShader(mouthRect);
        canvas.drawRRect(mouthRRect, mouthPaint);

        // Neon Mouth Border
        final lipBorder = Paint()
          ..color = Colors.white
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.0;
        canvas.drawRRect(mouthRRect, lipBorder);

        // Soundwave tooth / audio line inside mouth
        final innerWave = Paint()
          ..color = Colors.white.withValues(alpha: 0.75)
          ..strokeWidth = 2.0
          ..strokeCap = StrokeCap.round;
        final waveY = mouthCenter.dy;
        canvas.drawLine(
          Offset(mouthCenter.dx - (dynamicWidth * 0.25), waveY),
          Offset(mouthCenter.dx + (dynamicWidth * 0.25), waveY),
          innerWave,
        );
        break;

      case VoiceCoachStatus.listening:
        // ACTIVE AUDIO EQUALIZER BARS (Visualizing user sound input)
        final barCount = 5;
        final barWidth = 4.5;
        final barSpacing = 7.0;
        final totalWaveWidth = (barCount * barWidth) + ((barCount - 1) * barSpacing);
        double startX = mouthCenter.dx - (totalWaveWidth / 2);

        for (int i = 0; i < barCount; i++) {
          final phase = (ambientVal * 2 * math.pi) + (i * 0.85);
          final barHeight = 8.0 + (math.sin(phase).abs() * 20.0);

          final barRect = Rect.fromCenter(
            center: Offset(startX + (i * (barWidth + barSpacing)), mouthCenter.dy),
            width: barWidth,
            height: barHeight,
          );

          final barPaint = Paint()
            ..color = primaryColor
            ..maskFilter = const MaskFilter.blur(BlurStyle.solid, 3);
          canvas.drawRRect(
            RRect.fromRectAndRadius(barRect, const Radius.circular(3)),
            barPaint,
          );
        }
        break;

      case VoiceCoachStatus.processing:
        // THINKING SCANNING MORPHING WAVE
        final wavePath = Path();
        final waveWidth = maxWidth * 0.75;
        final halfW = waveWidth / 2;
        wavePath.moveTo(mouthCenter.dx - halfW, mouthCenter.dy);

        for (double x = -halfW; x <= halfW; x += 3) {
          final normalizedX = x / halfW;
          final y = math.sin((normalizedX * 3.5) + (haloVal * math.pi * 2)) * 5.0;
          wavePath.lineTo(mouthCenter.dx + x, mouthCenter.dy + y);
        }

        final thinkPaint = Paint()
          ..color = primaryColor
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3.0
          ..strokeCap = StrokeCap.round
          ..maskFilter = const MaskFilter.blur(BlurStyle.solid, 4);
        canvas.drawPath(wavePath, thinkPaint);
        break;

      case VoiceCoachStatus.idle:
      default:
        // CONFIDENT CALM DIGITAL SMILE
        final smilePath = Path();
        final smileWidth = maxWidth * 0.55;
        final halfW = smileWidth / 2;
        final smileDrop = 7.0 + (ambientVal * 2.0);

        smilePath.moveTo(mouthCenter.dx - halfW, mouthCenter.dy);
        smilePath.quadraticBezierTo(
          mouthCenter.dx,
          mouthCenter.dy + smileDrop,
          mouthCenter.dx + halfW,
          mouthCenter.dy,
        );

        final smilePaint = Paint()
          ..color = primaryColor
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.8
          ..strokeCap = StrokeCap.round
          ..maskFilter = const MaskFilter.blur(BlurStyle.solid, 2);
        canvas.drawPath(smilePath, smilePaint);
        break;
    }
  }

  @override
  bool shouldRepaint(covariant _AvatarPainter oldDelegate) {
    return oldDelegate.status != status ||
        oldDelegate.ambientVal != ambientVal ||
        oldDelegate.blinkVal != blinkVal ||
        oldDelegate.eyeMoveVal != eyeMoveVal ||
        oldDelegate.mouthTalkVal != mouthTalkVal ||
        oldDelegate.haloVal != haloVal;
  }
}
