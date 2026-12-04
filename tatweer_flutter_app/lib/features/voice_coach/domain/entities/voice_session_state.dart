enum VoiceCoachStatus {
  idle,
  listening,
  processing,
  speaking,
  interrupted,
  error,
}

class VoiceTurn {
  final String userTranscript;
  final String replyText;
  final String? replyAudioUrl;
  final dynamic toolAction;

  const VoiceTurn({
    required this.userTranscript,
    required this.replyText,
    this.replyAudioUrl,
    this.toolAction,
  });
}
