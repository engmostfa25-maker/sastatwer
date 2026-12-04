import '../entities/coach_context.dart';
import '../entities/coach_tool_action.dart';
import '../../data/models/voice_turn_response_model.dart';

abstract class VoiceCoachRepository {
  Future<VoiceTurnResponseModel> sendVoiceTurn({
    String? audioFilePath,
    String? rawText,
    required CoachContext context,
    List<Map<String, String>>? history,
  });

  Future<void> executeToolAction(CoachToolAction toolAction);
}
