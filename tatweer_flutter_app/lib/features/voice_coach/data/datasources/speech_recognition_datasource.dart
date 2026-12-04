import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:speech_to_text/speech_to_text.dart' as stt;
import 'package:speech_to_text/speech_recognition_error.dart';
import 'web_voice_bridge.dart';

class SpeechRecognitionDatasource {
  final stt.SpeechToText _speech = stt.SpeechToText();
  bool _isInitialized = false;
  String _targetLocaleId = 'ar_EG';
  Timer? _silenceTimer;
  String _lastRecognizedWords = '';

  Future<bool> initialize() async {
    if (kIsWeb && WebVoiceBridge.isSupported) {
      return true;
    }

    try {
      if (_isInitialized) return true;
      _isInitialized = await _speech.initialize(
        onError: (SpeechRecognitionError val) {
          debugPrint('[SpeechRecognition] Error: ${val.errorMsg}');
        },
        onStatus: (String val) {
          debugPrint('[SpeechRecognition] Status: $val');
        },
      );

      if (_isInitialized) {
        final locales = await _speech.locales();
        final arLocale = locales.firstWhere(
          (l) => l.localeId.toLowerCase().startsWith('ar_eg'),
          orElse: () => locales.firstWhere(
            (l) => l.localeId.toLowerCase().startsWith('ar'),
            orElse: () => locales.isNotEmpty ? locales.first : stt.LocaleName('ar_EG', 'Arabic'),
          ),
        );
        _targetLocaleId = arLocale.localeId;
        debugPrint('[SpeechRecognition] Selected locale: $_targetLocaleId');
      }
      return _isInitialized;
    } catch (e) {
      debugPrint('[SpeechRecognition] Init exception: $e');
      return false;
    }
  }

  Future<void> startListening({
    required Function(String text) onRecognized,
    required Function(String interimText) onInterim,
    required Function(String error) onError,
  }) async {
    _silenceTimer?.cancel();
    _lastRecognizedWords = '';

    // Web platform
    if (kIsWeb && WebVoiceBridge.isSupported) {
      WebVoiceBridge.startListening(
        onResult: (text) {
          if (text.trim().isNotEmpty) {
            onRecognized(text);
          }
        },
        onEnd: () {},
        onError: (err) => onError(err),
      );
      return;
    }

    // Android / iOS platform
    final ready = await initialize();
    if (!ready) {
      onError('تعذر تشغيل محرك التعرف على الصوت');
      return;
    }

    try {
      await _speech.stop();
      final options = stt.SpeechListenOptions(
        listenMode: stt.ListenMode.dictation,
        cancelOnError: false,
        partialResults: true,
        localeId: _targetLocaleId,
      );

      await _speech.listen(
        onResult: (result) {
          final words = result.recognizedWords.trim();
          if (words.isNotEmpty) {
            _lastRecognizedWords = words;
            onInterim(words);

            _silenceTimer?.cancel();
            if (result.finalResult) {
              onRecognized(words);
            } else {
              // Auto-finalize speech after 1.5 seconds of silence
              _silenceTimer = Timer(const Duration(milliseconds: 1500), () {
                if (_lastRecognizedWords.isNotEmpty) {
                  stopListening();
                  onRecognized(_lastRecognizedWords);
                }
              });
            }
          }
        },
        listenOptions: options,
      );
    } catch (e) {
      onError(e.toString());
    }
  }

  Future<void> stopListening() async {
    _silenceTimer?.cancel();
    if (kIsWeb && WebVoiceBridge.isSupported) {
      WebVoiceBridge.stopListening();
      return;
    }
    try {
      if (_speech.isListening) {
        await _speech.stop();
      }
    } catch (_) {}
  }

  bool get isListening {
    if (kIsWeb) return false;
    return _speech.isListening;
  }

  Future<void> dispose() async {
    _silenceTimer?.cancel();
    if (!kIsWeb) {
      try {
        await _speech.stop();
      } catch (_) {}
    }
  }
}
