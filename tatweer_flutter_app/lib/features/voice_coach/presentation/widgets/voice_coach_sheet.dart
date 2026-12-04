import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../domain/entities/coach_context.dart';
import '../../domain/entities/voice_session_state.dart';
import '../../domain/entities/coach_tool_action.dart';
import '../bloc/voice_coach_bloc.dart';
import '../bloc/voice_coach_event.dart';
import '../bloc/voice_coach_state.dart';
import 'ai_voice_avatar.dart';

class VoiceCoachSheet extends StatefulWidget {
  final CoachContext Function() contextBuilder;
  final Function(CoachToolAction)? onToolAction;

  const VoiceCoachSheet({
    super.key,
    required this.contextBuilder,
    this.onToolAction,
  });

  static Future<void> show(
    BuildContext context, {
    required CoachContext Function() contextBuilder,
    Function(CoachToolAction)? onToolAction,
  }) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      enableDrag: true,
      builder: (ctx) => VoiceCoachSheet(
        contextBuilder: contextBuilder,
        onToolAction: onToolAction,
      ),
    );
  }

  @override
  State<VoiceCoachSheet> createState() => _VoiceCoachSheetState();
}

class _VoiceCoachSheetState extends State<VoiceCoachSheet> {
  CoachToolAction? _activeConfirmationAction;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        final ctx = widget.contextBuilder();
        context.read<VoiceCoachBloc>().add(StartAutoListening(ctx));
      }
    });
  }

  @override
  void dispose() {
    try {
      context.read<VoiceCoachBloc>().add(BargeInRequested());
    } catch (_) {}
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final liveContext = widget.contextBuilder();

    return BlocConsumer<VoiceCoachBloc, VoiceCoachState>(
      listener: (context, state) {
        if (state.lastAction != null) {
          setState(() {
            _activeConfirmationAction = state.lastAction;
          });
          if (widget.onToolAction != null) {
            widget.onToolAction!(state.lastAction!);
          }
          // Hide confirmation pill after 4 seconds
          Future.delayed(const Duration(seconds: 4), () {
            if (mounted && _activeConfirmationAction == state.lastAction) {
              setState(() {
                _activeConfirmationAction = null;
              });
            }
          });
        }
      },
      builder: (context, state) {
        final isListening = state.status == VoiceCoachStatus.listening;
        final isSpeaking = state.status == VoiceCoachStatus.speaking;

        return Container(
          height: MediaQuery.of(context).size.height * 0.88,
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                Color(0xFF0F172A), // Deep obsidian
                Color(0xFF030712), // Pure dark space
              ],
            ),
            borderRadius: BorderRadius.vertical(top: Radius.circular(36)),
          ),
          child: SafeArea(
            top: false,
            child: Column(
              children: [
                // 1. Top Drag Handle
                const SizedBox(height: 12),
                Center(
                  child: Container(
                    width: 44,
                    height: 4.5,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.2),
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                ),
                const SizedBox(height: 14),

                // 2. Minimal Top Bar (Athlete Context Capsule + Close Button)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.06),
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: Colors.white.withValues(alpha: 0.1)),
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 8,
                              height: 8,
                              decoration: const BoxDecoration(
                                color: Color(0xFF10B981),
                                shape: BoxShape.circle,
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              liveContext.athleteName,
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 13,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            if (liveContext.weightKg != null) ...[
                              Text(
                                ' • ${liveContext.weightKg} كجم',
                                style: TextStyle(
                                  color: Colors.white.withValues(alpha: 0.6),
                                  fontSize: 12,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),

                      // Minimal Exit Button
                      IconButton(
                        icon: const Icon(LucideIcons.x, color: Colors.white70, size: 22),
                        tooltip: 'إنهاء الجلسة',
                        onPressed: () {
                          context.read<VoiceCoachBloc>().add(BargeInRequested());
                          Navigator.pop(context);
                        },
                      ),
                    ],
                  ),
                ),

                const Spacer(flex: 1),

                // 3. THE ANIMATED AI VOICE AVATAR (Prominent Centerpiece)
                Center(
                  child: AiVoiceAvatar(
                    status: state.status,
                    size: 240,
                    onTap: () {
                      if (isSpeaking) {
                        // Tap to interrupt
                        context.read<VoiceCoachBloc>().add(BargeInRequested());
                      } else if (!isListening) {
                        // Tap to resume listening
                        context.read<VoiceCoachBloc>().add(StartAutoListening(liveContext));
                      }
                    },
                  ),
                ),

                const SizedBox(height: 28),

                // 4. Live Dynamic Status Capsule (Hands-Free Indicator)
                _buildStatusPill(state.status),

                // 5. Live Speech Transcript Display
                if (state.userTranscript != null && state.userTranscript!.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 32),
                    child: Text(
                      '«${state.userTranscript}»',
                      textAlign: TextAlign.center,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.85),
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],

                // 6. Temporary Action Confirmation Banner (e.g. Set Logged)
                if (_activeConfirmationAction != null)
                  _buildToolActionBanner(_activeConfirmationAction!),

                const Spacer(flex: 2),
                const SizedBox(height: 24),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildStatusPill(VoiceCoachStatus status) {
    String text;
    Color color;
    IconData icon;

    switch (status) {
      case VoiceCoachStatus.listening:
        text = 'سامعك يا بطل... اتكلم براحتك';
        color = const Color(0xFF10B981);
        icon = LucideIcons.mic;
        break;
      case VoiceCoachStatus.processing:
        text = 'بيحلل كلامك وبيجهز الرد...';
        color = const Color(0xFF8B5CF6);
        icon = LucideIcons.loader;
        break;
      case VoiceCoachStatus.speaking:
        text = 'الكوتش بيتكلم الآن... استمع';
        color = const Color(0xFF3B82F6);
        icon = LucideIcons.volume2;
        break;
      case VoiceCoachStatus.error:
        text = 'تعذر الاتصال، اضغط للبدء مجدداً';
        color = const Color(0xFFEF4444);
        icon = LucideIcons.alertCircle;
        break;
      case VoiceCoachStatus.interrupted:
      case VoiceCoachStatus.idle:
      default:
        text = 'الكوتش جاهز... اتكلم في أي وقت';
        color = Colors.white70;
        icon = LucideIcons.bot;
        break;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 9),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: color.withValues(alpha: 0.3)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: color),
          const SizedBox(width: 8),
          Text(
            text,
            style: TextStyle(
              color: color,
              fontSize: 13,
              fontWeight: FontWeight.bold,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildToolActionBanner(CoachToolAction action) {
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 24),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: BoxDecoration(
        color: const Color(0xFF10B981).withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFF10B981).withValues(alpha: 0.4)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(LucideIcons.checkCheck, color: Color(0xFF10B981), size: 16),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              action.confirmationMessage ?? 'تم تنفيذ الأمر بنجاح في سجل تمارينك!',
              style: const TextStyle(
                color: Color(0xFF10B981),
                fontSize: 12,
                fontWeight: FontWeight.bold,
              ),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.center,
            ),
          ),
        ],
      ),
    );
  }
}
