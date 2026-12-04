import 'package:flutter_bloc/flutter_bloc.dart';
import '../../data/datasources/audio_capture_datasource.dart';
import '../../data/datasources/speech_recognition_datasource.dart';
import '../../data/datasources/audio_playback_datasource.dart';
import '../../domain/entities/voice_session_state.dart';
import '../../domain/repositories/voice_coach_repository.dart';
import 'voice_coach_event.dart';
import 'voice_coach_state.dart';

class VoiceCoachBloc extends Bloc<VoiceCoachEvent, VoiceCoachState> {
  final SpeechRecognitionDatasource _speech;
  final AudioCaptureDatasource _capture;
  final AudioPlaybackDatasource _playback;
  final VoiceCoachRepository _repository;

  VoiceCoachBloc({
    required SpeechRecognitionDatasource speech,
    required AudioCaptureDatasource capture,
    required AudioPlaybackDatasource playback,
    required VoiceCoachRepository repository,
  })  : _speech = speech,
        _capture = capture,
        _playback = playback,
        _repository = repository,
        super(const VoiceCoachState()) {
    on<StartAutoListening>(_onStartAutoListening);
    on<MicButtonPressed>(_onMicPressed);
    on<MicButtonReleased>(_onMicReleased);
    on<TextMessageSent>(_onTextSent);
    on<BargeInRequested>(_onBargeIn);
    on<ResetVoiceCoachSession>(_onReset);
  }

  Future<void> _onStartAutoListening(
    StartAutoListening event,
    Emitter<VoiceCoachState> emit,
  ) async {
    // If speaking, stop immediately
    if (state.status == VoiceCoachStatus.speaking) {
      await _playback.stop();
    }

    emit(state.copyWith(
      status: VoiceCoachStatus.listening,
      errorMessage: null,
    ));

    await _speech.startListening(
      onRecognized: (recognizedText) {
        if (recognizedText.trim().isNotEmpty) {
          add(TextMessageSent(recognizedText, event.context));
        }
      },
      onInterim: (interimText) {
        emit(state.copyWith(userTranscript: interimText));
      },
      onError: (err) {
        emit(state.copyWith(
          errorMessage: 'جاري الاستماع... اتكلم براحتك',
        ));
      },
    );
  }

  Future<void> _onMicPressed(
    MicButtonPressed event,
    Emitter<VoiceCoachState> emit,
  ) async {
    add(StartAutoListening(event.context));
  }

  Future<void> _onMicReleased(
    MicButtonReleased event,
    Emitter<VoiceCoachState> emit,
  ) async {
    await _speech.stopListening();
  }

  Future<void> _onTextSent(
    TextMessageSent event,
    Emitter<VoiceCoachState> emit,
  ) async {
    if (event.text.trim().isEmpty) return;

    await _speech.stopListening();
    if (state.status == VoiceCoachStatus.speaking) {
      await _playback.stop();
    }

    emit(state.copyWith(
      status: VoiceCoachStatus.processing,
      userTranscript: event.text,
      errorMessage: null,
    ));

    try {
      final turn = await _repository.sendVoiceTurn(
        rawText: event.text,
        context: event.context,
        history: state.conversationHistory,
      );

      if (turn.toolAction != null) {
        await _repository.executeToolAction(turn.toolAction!);
      }

      final updatedHistory = List<Map<String, String>>.from(state.conversationHistory);
      updatedHistory.add({'sender': 'user', 'text': event.text});
      updatedHistory.add({'sender': 'coach', 'text': turn.replyText});

      emit(state.copyWith(
        status: VoiceCoachStatus.speaking,
        userTranscript: turn.userTranscript,
        coachReplyText: turn.replyText,
        lastAction: turn.toolAction,
        conversationHistory: updatedHistory,
      ));

      // Play real speech aloud (Loudspeaker on Mobile / Native SpeechSynthesis on Web)
      await _playback.playAudio(
        audioUrl: turn.replyAudioUrl,
        fallbackText: turn.replyText,
      );

      // Conversational Hands-free Loop: Return to listening automatically!
      if (!emit.isDone && state.status == VoiceCoachStatus.speaking) {
        emit(state.copyWith(status: VoiceCoachStatus.listening));
        add(StartAutoListening(event.context));
      }
    } catch (e) {
      emit(state.copyWith(
        status: VoiceCoachStatus.error,
        errorMessage: 'حدث خطأ أثناء الاتصال بالكوتش.',
      ));
    }
  }

  Future<void> _onBargeIn(
    BargeInRequested event,
    Emitter<VoiceCoachState> emit,
  ) async {
    await _speech.stopListening();
    await _playback.stop();
    emit(state.copyWith(status: VoiceCoachStatus.interrupted));
  }

  void _onReset(
    ResetVoiceCoachSession event,
    Emitter<VoiceCoachState> emit,
  ) {
    _speech.stopListening();
    _playback.stop();
    emit(const VoiceCoachState());
  }

  @override
  Future<void> close() async {
    await _speech.dispose();
    await _capture.dispose();
    await _playback.dispose();
    return super.close();
  }
}
