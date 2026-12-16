import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/exercise.dart';

/// Loads the shared exercise library and keeps watched videos on the device.
///
/// The JSON and the videos live on the site (`/media/exercises/...`) and on a
/// public CDN; nothing is bundled into the APK. The JSON is cached so the list
/// opens offline, and a video is kept on disk the first time it is played so it
/// plays offline afterwards.
class ExerciseLibraryService {
  static const String baseUrl = 'https://sas-dusky.vercel.app';
  static const String libraryPath = '/media/exercises/library.json';

  static const String _jsonKey = 'exercise_library_json_v1';
  static const String _fetchedAtKey = 'exercise_library_fetched_at_v1';
  static const String _videoFolder = 'exercise_videos';

  static Future<ExerciseLibrary?> cachedLibrary() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_jsonKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      return ExerciseLibrary.parse(raw);
    } catch (_) {
      return null;
    }
  }

  static Future<DateTime?> cachedAt() async {
    final prefs = await SharedPreferences.getInstance();
    final value = prefs.getInt(_fetchedAtKey);
    if (value == null) return null;
    return DateTime.fromMillisecondsSinceEpoch(value);
  }

  /// Network first, cache as the fallback: a gym member opening the library with
  /// no signal still gets the list they had.
  static Future<ExerciseLibrary> load({bool forceRefresh = false}) async {
    if (!forceRefresh) {
      final cached = await cachedLibrary();
      if (cached != null && cached.items.isNotEmpty) {
        // Refresh in the background; a failure leaves the cached copy in place.
        unawaited(_refreshInBackground());
        return cached;
      }
    }
    final raw = await _fetchRaw();
    await _store(raw);
    return ExerciseLibrary.parse(raw);
  }

  static Future<void> _refreshInBackground() async {
    try {
      await _store(await _fetchRaw());
    } catch (_) {
      // Offline: the cached library stays.
    }
  }

  static Future<String> _fetchRaw() async {
    final response = await http
        .get(Uri.parse('$baseUrl$libraryPath'))
        .timeout(const Duration(seconds: 8));
    if (response.statusCode != 200) {
      throw HttpException('library.json returned ${response.statusCode}');
    }
    // bodyBytes + utf8: the http package falls back to latin1 when the server
    // sends no charset, which would mangle every Arabic name.
    return utf8.decode(response.bodyBytes);
  }

  /// Keeps the exact text the server sent, so the offline copy parses identically.
  static Future<void> _store(String raw) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_jsonKey, raw);
    await prefs.setInt(_fetchedAtKey, DateTime.now().millisecondsSinceEpoch);
  }

  static Future<Directory> _videoDir() async {
    final base = await getApplicationSupportDirectory();
    final dir = Directory('${base.path}/$_videoFolder');
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    return dir;
  }

  static Future<File> _videoFile(Exercise exercise) async {
    final dir = await _videoDir();
    return File('${dir.path}/${exercise.slug}.mp4');
  }

  /// The file to play, if this video was already kept on the device.
  static Future<File?> cachedVideo(Exercise exercise) async {
    try {
      final file = await _videoFile(exercise);
      if (!await file.exists()) return null;
      final length = await file.length();
      if (length <= 0) return null;
      if (exercise.bytes > 0 && length != exercise.bytes) return null;
      return file;
    } catch (_) {
      return null;
    }
  }

  static Future<int> cacheSizeBytes() async {
    try {
      final dir = await _videoDir();
      var total = 0;
      await for (final entity in dir.list()) {
        if (entity is File) total += await entity.length();
      }
      return total;
    } catch (_) {
      return 0;
    }
  }

  static Future<void> clearCache() async {
    try {
      final dir = await _videoDir();
      if (await dir.exists()) {
        await for (final entity in dir.list()) {
          if (entity is File) await entity.delete();
        }
      }
    } catch (_) {
      // Nothing to clear.
    }
  }

  /// Downloads the video once and returns the local file. The bytes are checked
  /// against the size and sha256 the library declares, so a half download never
  /// becomes the offline copy.
  static Future<File> downloadVideo(
    Exercise exercise, {
    void Function(double progress)? onProgress,
  }) async {
    final target = await _videoFile(exercise);
    final partial = File('${target.path}.part');
    final client = http.Client();
    try {
      final request = http.Request('GET', Uri.parse(exercise.videoUrl(baseUrl)));
      final response = await client.send(request);
      if (response.statusCode != 200) {
        throw HttpException('video returned ${response.statusCode}');
      }
      final total = response.contentLength ?? exercise.bytes;
      var received = 0;
      final sink = partial.openWrite();
      await for (final chunk in response.stream) {
        sink.add(chunk);
        received += chunk.length;
        if (total > 0) onProgress?.call((received / total).clamp(0.0, 1.0));
      }
      await sink.flush();
      await sink.close();

      if (exercise.bytes > 0 && received != exercise.bytes) {
        await partial.delete();
        throw HttpException('video is $received bytes, expected ${exercise.bytes}');
      }
      if (exercise.sha256.isNotEmpty) {
        final digest = sha256.convert(await partial.readAsBytes()).toString();
        if (digest != exercise.sha256) {
          await partial.delete();
          throw HttpException('video sha256 does not match the library');
        }
      }
      if (await target.exists()) await target.delete();
      return partial.rename(target.path);
    } finally {
      client.close();
    }
  }
}
