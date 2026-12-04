import '../entities/coach_tool_action.dart';
import '../repositories/voice_coach_repository.dart';

class ExecuteCoachToolUsecase {
  final VoiceCoachRepository repository;
  ExecuteCoachToolUsecase(this.repository);

  Future<void> call(CoachToolAction toolAction) async {
    await repository.executeToolAction(toolAction);
  }
}
