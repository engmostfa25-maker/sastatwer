import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../../domain/entities/coach_context.dart';
import '../models/voice_turn_response_model.dart';

class VoiceCoachRemoteDatasource {
  static String get _baseUrl {
    if (kIsWeb) return '';
    return 'https://sas-dusky.vercel.app';
  }

  Future<VoiceTurnResponseModel> sendTurn({
    String? audioFilePath,
    String? rawText,
    required CoachContext context,
    List<Map<String, String>>? history,
  }) async {
    String? audioBase64;
    if (audioFilePath != null && audioFilePath.isNotEmpty && !kIsWeb) {
      try {
        final file = File(audioFilePath);
        if (await file.exists()) {
          final bytes = await file.readAsBytes();
          audioBase64 = base64Encode(bytes);
        }
      } catch (_) {}
    }

    final payload = {
      'audio_base64': audioBase64,
      'raw_text': rawText,
      'context': context.toJson(),
      'history': history ?? [],
    };

    final res = await http.post(
      Uri.parse('$_baseUrl/api/ai/voice-coach'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode(payload),
    ).timeout(const Duration(seconds: 20));

    if (res.statusCode == 200 || res.statusCode == 201) {
      final json = jsonDecode(utf8.decode(res.bodyBytes));
      return VoiceTurnResponseModel.fromJson(json);
    } else {
      throw Exception('Server error: ${res.statusCode}');
    }
  }
}
