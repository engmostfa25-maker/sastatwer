// Proves the exercise library really plays: fetches every video the library
// points at and checks it against the size and sha256 the library declares.
//
//   dart run tool/verify_exercise_videos.dart
//
// Run in CI, where the network is real. It fails loudly on the first mismatch,
// so a dead CDN link or a truncated file cannot ship.
import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:http/http.dart' as http;

const String baseUrl = 'https://sas-dusky.vercel.app';
const String libraryPath = '/media/exercises/library.json';

Future<void> main() async {
  final client = http.Client();
  final failures = <String>[];
  var ok = 0;
  var siteHosted = 0;
  var cdnHosted = 0;
  var totalBytes = 0;

  try {
    final libraryResponse = await client.get(Uri.parse('$baseUrl$libraryPath'));
    if (libraryResponse.statusCode != 200) {
      stderr.writeln('FAIL library.json returned ${libraryResponse.statusCode}');
      exit(1);
    }
    final decoded = jsonDecode(utf8.decode(libraryResponse.bodyBytes));
    final items = (decoded['items'] as List).cast<Map<String, dynamic>>();
    stdout.writeln('library: ${items.length} exercises');

    for (final item in items) {
      final slug = item['slug'] as String;
      final video = item['video'] as String;
      final expectedBytes = (item['bytes'] as num).toInt();
      final expectedSha = item['sha256'] as String;
      final url = video.startsWith('http') ? video : '$baseUrl$video';
      final isCdn = video.startsWith('http');

      try {
        final response = await client.get(Uri.parse(url));
        if (response.statusCode != 200) {
          failures.add('$slug: HTTP ${response.statusCode} ($url)');
          continue;
        }
        final contentType = response.headers['content-type'] ?? '';
        if (!contentType.startsWith('video/')) {
          failures.add('$slug: content-type "$contentType", expected video/*');
          continue;
        }
        final actualBytes = response.bodyBytes.length;
        if (actualBytes != expectedBytes) {
          failures.add('$slug: $actualBytes bytes, library declares $expectedBytes');
          continue;
        }
        final digest = sha256.convert(response.bodyBytes).toString();
        if (digest != expectedSha) {
          failures.add('$slug: sha256 $digest, library declares $expectedSha');
          continue;
        }
        ok++;
        totalBytes += actualBytes;
        if (isCdn) {
          cdnHosted++;
        } else {
          siteHosted++;
        }
        stdout.writeln('ok  $slug  $actualBytes bytes  $contentType  ${isCdn ? 'cdn' : 'site'}');
      } catch (error) {
        failures.add('$slug: $error');
      }
    }
  } finally {
    client.close();
  }

  stdout.writeln('');
  stdout.writeln('$ok videos fetched and verified '
      '($siteHosted from the site, $cdnHosted from the CDN, $totalBytes bytes total)');
  if (failures.isNotEmpty) {
    for (final failure in failures) {
      stderr.writeln('FAIL $failure');
    }
    exit(1);
  }
  if (ok == 0) {
    stderr.writeln('FAIL no videos were checked');
    exit(1);
  }
}
