import '../entities/coach_context.dart';
import '../repositories/voice_coach_repository.dart';
import '../../data/models/voice_turn_response_model.dart';

class SendVoiceTurnUsecase {
  final VoiceCoachRepository repository;
  SendVoiceTurnUsecase(this.repository);

  Future<VoiceTurnResponseModel> call({
    String? audioFilePath,
    String? rawText,
    required CoachContext context,
  }) async {
    return await repository.sendVoiceTurn(
      audioFilePath: audioFilePath,
      rawText: rawText,
      context: context,
    );
  }
}
