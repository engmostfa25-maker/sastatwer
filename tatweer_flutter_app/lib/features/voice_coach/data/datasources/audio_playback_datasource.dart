import 'dart:async';
import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'web_voice_bridge.dart';

class AudioPlaybackDatasource {
  final AudioPlayer _player = AudioPlayer();
  StreamSubscription? _completeSubscription;

  AudioPlaybackDatasource() {
    _player.setReleaseMode(ReleaseMode.stop);
    _player.setVolume(1.0);
    if (!kIsWeb) {
      try {
        AudioPlayer.global.setAudioContext(
          AudioContext(
            android: const AudioContextAndroid(
              isSpeakerphoneOn: true,
              stayAwake: true,
              contentType: AndroidContentType.speech,
              usageType: AndroidUsageType.media,
              audioFocus: AndroidAudioFocus.gainTransientMayDuck,
            ),
            iOS: AudioContextIOS(
              category: AVAudioSessionCategory.playAndRecord,
              options: const {
                AVAudioSessionOptions.defaultToSpeaker,
                AVAudioSessionOptions.duckOthers,
              },
            ),
          ),
        );
      } catch (_) {}
    }
  }

  Future<void> playAudio({
    String? audioUrl,
    String? localFilePath,
    String? fallbackText,
  }) async {
    await stop();

    final completer = Completer<void>();

    // 1. PRIORITIZE REAL AI AUDIO STREAM (ElevenLabs) WITH CACHE-BUSTING
    if (audioUrl != null && audioUrl.isNotEmpty) {
      final cacheBuster = DateTime.now().millisecondsSinceEpoch;
      final playUrl = audioUrl.contains('?') ? '$audioUrl&_v=$cacheBuster' : '$audioUrl?_v=$cacheBuster';

      if (kIsWeb && WebVoiceBridge.isSupported) {
        WebVoiceBridge.playAudioUrl(playUrl, onComplete: () {
          if (!completer.isCompleted) completer.complete();
        });
        await completer.future.timeout(const Duration(seconds: 45), onTimeout: () {});
        return;
      }

      // Mobile / Desktop native playback
      _completeSubscription?.cancel();
      _completeSubscription = _player.onPlayerComplete.listen((_) {
        if (!completer.isCompleted) completer.complete();
      });

      try {
        await _player.setSourceUrl(playUrl);
        await _player.resume();
        await completer.future.timeout(const Duration(seconds: 45), onTimeout: () {});
        return;
      } catch (e) {
        debugPrint('[AudioPlayback] Failed to play stream: $e');
      }
    }

    // 2. Play local file if available
    if (localFilePath != null && localFilePath.isNotEmpty) {
      try {
        _completeSubscription?.cancel();
        _completeSubscription = _player.onPlayerComplete.listen((_) {
          if (!completer.isCompleted) completer.complete();
        });
        await _player.setSourceDeviceFile(localFilePath);
        await _player.resume();
        await completer.future.timeout(const Duration(seconds: 45), onTimeout: () {});
        return;
      } catch (_) {}
    }

    // 3. Fallback only if no audioUrl
    if (WebVoiceBridge.isSupported && fallbackText != null && fallbackText.isNotEmpty) {
      WebVoiceBridge.speakText(fallbackText, onComplete: () {
        if (!completer.isCompleted) completer.complete();
      });
      await completer.future.timeout(const Duration(seconds: 40), onTimeout: () {});
      return;
    }

    // 4. Default reading duration
    final wordsCount = (fallbackText ?? '').split(' ').length;
    final readingDuration = Duration(milliseconds: (wordsCount * 260).clamp(1800, 6000));
    await Future.delayed(readingDuration);
    if (!completer.isCompleted) completer.complete();
  }

  Future<void> stop() async {
    try {
      WebVoiceBridge.stopSpeaking();
      await _player.stop();
    } catch (_) {}
  }

  Future<void> dispose() async {
    _completeSubscription?.cancel();
    await _player.dispose();
  }
}
