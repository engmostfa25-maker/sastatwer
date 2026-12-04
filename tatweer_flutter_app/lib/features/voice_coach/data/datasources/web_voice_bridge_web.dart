import 'dart:js' as js;

class WebVoiceBridge {
  static bool get isSupported {
    try {
      return js.context.hasProperty('window') &&
          (js.context['window'].hasProperty('webkitSpeechRecognition') ||
              js.context['window'].hasProperty('SpeechRecognition') ||
              js.context['window'].hasProperty('speechSynthesis'));
    } catch (_) {
      return false;
    }
  }

  static void startListening({
    required Function(String text) onResult,
    required Function() onEnd,
    required Function(String error) onError,
  }) {
    try {
      if (js.context.hasProperty('startWebSpeechRecognition')) {
        js.context.callMethod('startWebSpeechRecognition', [
          js.allowInterop((resultText) => onResult(resultText.toString())),
          js.allowInterop(() => onEnd()),
          js.allowInterop((err) => onError(err.toString())),
        ]);
      }
    } catch (e) {
      onError(e.toString());
    }
  }

  static void stopListening() {
    try {
      if (js.context.hasProperty('stopWebSpeechRecognition')) {
        js.context.callMethod('stopWebSpeechRecognition');
      }
    } catch (_) {}
  }

  static void speakText(String text, {required Function() onComplete}) {
    try {
      if (js.context.hasProperty('speakArabicTTS')) {
        js.context.callMethod('speakArabicTTS', [
          text,
          js.allowInterop(() => onComplete()),
        ]);
      } else {
        onComplete();
      }
    } catch (_) {
      onComplete();
    }
  }

  static void playAudioUrl(String url, {required Function() onComplete}) {
    try {
      if (js.context.hasProperty('playAudioUrl')) {
        js.context.callMethod('playAudioUrl', [
          url,
          js.allowInterop(() => onComplete()),
        ]);
      } else {
        onComplete();
      }
    } catch (_) {
      onComplete();
    }
  }

  static void stopSpeaking() {
    try {
      if (js.context.hasProperty('stopArabicTTS')) {
        js.context.callMethod('stopArabicTTS');
      }
    } catch (_) {}
  }
}
