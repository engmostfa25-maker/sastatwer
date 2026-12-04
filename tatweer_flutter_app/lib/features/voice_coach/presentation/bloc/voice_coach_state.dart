import '../../domain/entities/voice_session_state.dart';
import '../../domain/entities/coach_tool_action.dart';

class VoiceCoachState {
  final VoiceCoachStatus status;
  final String? userTranscript;
  final String? coachReplyText;
  final String? errorMessage;
  final CoachToolAction? lastAction;
  final List<Map<String, String>> conversationHistory;

  const VoiceCoachState({
    this.status = VoiceCoachStatus.idle,
    this.userTranscript,
    this.coachReplyText,
    this.errorMessage,
    this.lastAction,
    this.conversationHistory = const [],
  });

  VoiceCoachState copyWith({
    VoiceCoachStatus? status,
    String? userTranscript,
    String? coachReplyText,
    String? errorMessage,
    CoachToolAction? lastAction,
    List<Map<String, String>>? conversationHistory,
  }) {
    return VoiceCoachState(
      status: status ?? this.status,
      userTranscript: userTranscript ?? this.userTranscript,
      coachReplyText: coachReplyText ?? this.coachReplyText,
      errorMessage: errorMessage ?? this.errorMessage,
      lastAction: lastAction ?? this.lastAction,
      conversationHistory: conversationHistory ?? this.conversationHistory,
    );
  }
}
