import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:record/record.dart';
import 'package:permission_handler/permission_handler.dart';

class AudioCaptureDatasource {
  final AudioRecorder _recorder = AudioRecorder();
  String? _lastRecordedPath;

  Future<bool> checkAndRequestPermissions() async {
    if (kIsWeb) {
      return await _recorder.hasPermission();
    }
    final status = await Permission.microphone.request();
    if (status.isGranted) return true;
    return await _recorder.hasPermission();
  }

  Future<void> startRecording() async {
    final hasPerm = await checkAndRequestPermissions();
    if (!hasPerm) {
      throw Exception('صلاحية الميكروفون غير ممنوحة');
    }

    String path = '';
    if (!kIsWeb) {
      final tempDir = Directory.systemTemp.path;
      path = '$tempDir/voice_turn_${DateTime.now().millisecondsSinceEpoch}.m4a';
      _lastRecordedPath = path;
    }

    const config = RecordConfig(
      encoder: AudioEncoder.aacLc,
      bitRate: 64000,
      sampleRate: 44100,
    );

    await _recorder.start(config, path: path);
  }

  Future<String?> stopRecording() async {
    final result = await _recorder.stop();
    return result ?? _lastRecordedPath;
  }

  Future<bool> isRecording() async {
    return await _recorder.isRecording();
  }

  Future<void> dispose() async {
    await _recorder.dispose();
  }
}
