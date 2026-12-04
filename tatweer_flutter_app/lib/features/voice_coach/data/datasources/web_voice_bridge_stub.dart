class WebVoiceBridge {
  static bool get isSupported => false;

  static void startListening({
    required Function(String text) onResult,
    required Function() onEnd,
    required Function(String error) onError,
  }) {}

  static void stopListening() {}

  static void speakText(String text, {required Function() onComplete}) {
    onComplete();
  }

  static void playAudioUrl(String url, {required Function() onComplete}) {
    onComplete();
  }

  static void stopSpeaking() {}
}
