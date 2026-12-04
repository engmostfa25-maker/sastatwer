import '../../domain/entities/coach_tool_action.dart';

class VoiceTurnResponseModel {
  final String userTranscript;
  final String replyText;
  final String? replyAudioUrl;
  final CoachToolAction? toolAction;

  const VoiceTurnResponseModel({
    required this.userTranscript,
    required this.replyText,
    this.replyAudioUrl,
    this.toolAction,
  });

  factory VoiceTurnResponseModel.fromJson(Map<String, dynamic> json) {
    CoachToolAction? tool;
    if (json['tool_action'] != null && json['tool_action'] is Map<String, dynamic>) {
      tool = CoachToolAction.fromJson(json['tool_action']);
    } else if (json['tool'] != null) {
      tool = CoachToolAction(
        tool: json['tool'].toString(),
        parameters: json['parameters'] is Map<String, dynamic> ? json['parameters'] : {},
        confirmationMessage: json['message'],
      );
    }

    return VoiceTurnResponseModel(
      userTranscript: json['user_transcript'] ?? json['transcript'] ?? 'تسجيل صوتي',
      replyText: json['reply_text'] ?? json['reply'] ?? json['message'] ?? 'جاهز يا بطل! كمل تمرينك.',
      replyAudioUrl: json['reply_audio_url'] ?? json['audio_url'],
      toolAction: tool,
    );
  }

  Map<String, dynamic> toJson() => {
        'user_transcript': userTranscript,
        'reply_text': replyText,
        'reply_audio_url': replyAudioUrl,
        'tool_action': toolAction?.toJson(),
      };
}
