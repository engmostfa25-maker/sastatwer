import '../../domain/entities/coach_context.dart';
import '../../domain/entities/coach_tool_action.dart';
import '../../domain/repositories/voice_coach_repository.dart';
import '../datasources/voice_coach_remote_datasource.dart';
import '../models/voice_turn_response_model.dart';

class VoiceCoachRepositoryImpl implements VoiceCoachRepository {
  final VoiceCoachRemoteDatasource _remoteDatasource;
  final Function(CoachToolAction action)? onToolActionReceived;

  VoiceCoachRepositoryImpl({
    VoiceCoachRemoteDatasource? remoteDatasource,
    this.onToolActionReceived,
  }) : _remoteDatasource = remoteDatasource ?? VoiceCoachRemoteDatasource();

  @override
  Future<VoiceTurnResponseModel> sendVoiceTurn({
    String? audioFilePath,
    String? rawText,
    required CoachContext context,
    List<Map<String, String>>? history,
  }) async {
    return await _remoteDatasource.sendTurn(
      audioFilePath: audioFilePath,
      rawText: rawText,
      context: context,
      history: history,
    );
  }

  @override
  Future<void> executeToolAction(CoachToolAction toolAction) async {
    if (onToolActionReceived != null) {
      onToolActionReceived!(toolAction);
    }
  }
}
