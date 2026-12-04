import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../domain/entities/coach_context.dart';
import '../../domain/entities/voice_session_state.dart';
import '../bloc/voice_coach_bloc.dart';
import '../bloc/voice_coach_event.dart';
import '../bloc/voice_coach_state.dart';
import '../../../../theme/app_theme.dart';

class VoiceCoachMicButton extends StatelessWidget {
  final CoachContext Function() contextBuilder;

  const VoiceCoachMicButton({
    super.key,
    required this.contextBuilder,
  });

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<VoiceCoachBloc, VoiceCoachState>(
      builder: (context, state) {
        final isListening = state.status == VoiceCoachStatus.listening;
        final isSpeaking = state.status == VoiceCoachStatus.speaking;
        final isProcessing = state.status == VoiceCoachStatus.processing;

        return Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
              decoration: BoxDecoration(
                color: _badgeColor(state.status).withOpacity(0.12),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: _badgeColor(state.status).withOpacity(0.3)),
              ),
              child: Text(
                _labelForStatus(state.status),
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.bold,
                  color: _badgeColor(state.status),
                ),
              ),
            ),
            const SizedBox(height: 14),
            GestureDetector(
              onLongPressStart: (_) {
                context.read<VoiceCoachBloc>().add(
                      MicButtonPressed(contextBuilder()),
                    );
              },
              onLongPressEnd: (_) {
                context.read<VoiceCoachBloc>().add(
                      MicButtonReleased(contextBuilder()),
                    );
              },
              onTap: () {
                if (isSpeaking) {
                  context.read<VoiceCoachBloc>().add(BargeInRequested());
                } else if (!isListening && !isProcessing) {
                  // Quick tap: simulate trigger or brief listen
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('اضغط مطولاً أثناء التحدث، واترك الزر عند الانتهاء'),
                      duration: Duration(seconds: 2),
                    ),
                  );
                }
              },
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                width: isListening ? 86 : 74,
                height: isListening ? 86 : 74,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: LinearGradient(
                    colors: isListening
                        ? [const Color(0xFFEF4444), const Color(0xFFDC2626)]
                        : isSpeaking
                            ? [const Color(0xFF10B981), const Color(0xFF059669)]
                            : [AppTheme.primary, const Color(0xFF3B82F6)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: (isListening
                              ? const Color(0xFFEF4444)
                              : isSpeaking
                                  ? const Color(0xFF10B981)
                                  : AppTheme.primary)
                          .withOpacity(isListening ? 0.45 : 0.25),
                      blurRadius: isListening ? 24 : 14,
                      spreadRadius: isListening ? 4 : 1,
                    )
                  ],
                ),
                child: Center(
                  child: isProcessing
                      ? const SizedBox(
                          width: 28,
                          height: 28,
                          child: CircularProgressIndicator(
                            strokeWidth: 3.0,
                            color: Colors.white,
                          ),
                        )
                      : Icon(
                          isSpeaking
                              ? LucideIcons.square
                              : isListening
                                  ? LucideIcons.mic
                                  : LucideIcons.mic,
                          color: Colors.white,
                          size: 32,
                        ),
                ),
              ),
            ),
          ],
        );
      },
    );
  }

  Color _badgeColor(VoiceCoachStatus status) {
    switch (status) {
      case VoiceCoachStatus.listening:
        return const Color(0xFFEF4444);
      case VoiceCoachStatus.processing:
        return AppTheme.purple;
      case VoiceCoachStatus.speaking:
        return const Color(0xFF10B981);
      case VoiceCoachStatus.interrupted:
        return Colors.orange;
      case VoiceCoachStatus.error:
        return const Color(0xFFEF4444);
      case VoiceCoachStatus.idle:
        return AppTheme.primary;
    }
  }

  String _labelForStatus(VoiceCoachStatus status) {
    switch (status) {
      case VoiceCoachStatus.listening:
        return 'جاري الاستماع... اترك الزر للإرسال';
      case VoiceCoachStatus.processing:
        return 'الكوتش يراجع بياناتك وسياق التمرين...';
      case VoiceCoachStatus.speaking:
        return 'الكوتش يتحدث (اضغط لإيقافه فوراً)';
      case VoiceCoachStatus.interrupted:
        return 'تمت مقاطعة الكوتش';
      case VoiceCoachStatus.error:
        return 'حدث خطأ • اضغط مطولاً للمحاولة مجدداً';
      case VoiceCoachStatus.idle:
        return 'اضغط مطولاً للتحدث مع الكوتش الصوتي';
    }
  }
}
