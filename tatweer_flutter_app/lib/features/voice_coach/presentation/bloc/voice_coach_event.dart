import '../../domain/entities/coach_context.dart';

sealed class VoiceCoachEvent {}

class MicButtonPressed extends VoiceCoachEvent {
  final CoachContext context;
  MicButtonPressed(this.context);
}

class MicButtonReleased extends VoiceCoachEvent {
  final CoachContext context;
  MicButtonReleased(this.context);
}

class TextMessageSent extends VoiceCoachEvent {
  final String text;
  final CoachContext context;
  TextMessageSent(this.text, this.context);
}

class BargeInRequested extends VoiceCoachEvent {}

class StartAutoListening extends VoiceCoachEvent {
  final CoachContext context;
  StartAutoListening(this.context);
}

class ResetVoiceCoachSession extends VoiceCoachEvent {}
