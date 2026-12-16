import 'dart:convert';

/// One exercise from the shared exercise library (`/media/exercises/library.json`).
///
/// The same JSON feeds the member web page, so the app and the site never drift:
/// names, cues, muscle, level, equipment and the video location all come from
/// that one file. Nothing here is invented locally.
class Exercise {
  final String slug;
  final String name;
  final String nameEn;
  final String muscle;
  final String muscleKey;
  final String level;
  final List<String> equipment;
  final List<String> cues;
  final String video;
  final bool bundled;
  final int bytes;
  final String sha256;
  final double durationSec;

  const Exercise({
    required this.slug,
    required this.name,
    required this.nameEn,
    required this.muscle,
    required this.muscleKey,
    required this.level,
    required this.equipment,
    required this.cues,
    required this.video,
    required this.bundled,
    required this.bytes,
    required this.sha256,
    required this.durationSec,
  });

  factory Exercise.fromJson(Map<String, dynamic> json) {
    final rawEquipment = json['equipment'];
    final rawCues = json['cues'];
    return Exercise(
      slug: (json['slug'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      nameEn: (json['nameEn'] ?? '').toString(),
      muscle: (json['muscle'] ?? '').toString(),
      muscleKey: (json['muscleKey'] ?? '').toString(),
      level: (json['level'] ?? '').toString(),
      equipment: rawEquipment is List
          ? rawEquipment.map((e) => e.toString()).toList(growable: false)
          : const <String>[],
      cues: rawCues is List
          ? rawCues.map((e) => e.toString()).toList(growable: false)
          : const <String>[],
      video: (json['video'] ?? '').toString(),
      bundled: json['bundled'] == true,
      bytes: (json['bytes'] is num) ? (json['bytes'] as num).toInt() : 0,
      sha256: (json['sha256'] ?? '').toString(),
      durationSec: (json['durationSec'] is num) ? (json['durationSec'] as num).toDouble() : 0,
    );
  }

  /// Videos shipped with the site are stored as `/media/...`; the rest are absolute CDN URLs.
  String videoUrl(String baseUrl) {
    if (video.startsWith('http://') || video.startsWith('https://')) return video;
    if (video.startsWith('/')) return '$baseUrl$video';
    return '$baseUrl/$video';
  }

  String get durationLabel {
    final seconds = durationSec.round();
    if (seconds <= 0) return '';
    return '$seconds ث';
  }

  String get sizeLabel {
    if (bytes <= 0) return '';
    final mb = bytes / (1024 * 1024);
    if (mb >= 1) return '${mb.toStringAsFixed(1)} م.ب';
    return '${(bytes / 1024).round()} ك.ب';
  }

  String get equipmentLabel => equipment.join(' · ');
}

/// The whole library file: the 30 exercises plus the licence note that must travel with them.
class ExerciseLibrary {
  final List<Exercise> items;
  final String source;
  final String tag;
  final String license;
  final String licenseNote;

  const ExerciseLibrary({
    required this.items,
    required this.source,
    required this.tag,
    required this.license,
    required this.licenseNote,
  });

  factory ExerciseLibrary.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    return ExerciseLibrary(
      items: rawItems is List
          ? rawItems
              .whereType<Map<String, dynamic>>()
              .map(Exercise.fromJson)
              .toList(growable: false)
          : const <Exercise>[],
      source: (json['source'] ?? '').toString(),
      tag: (json['tag'] ?? '').toString(),
      license: (json['license'] ?? '').toString(),
      licenseNote: (json['licenseNote'] ?? '').toString(),
    );
  }

  static ExerciseLibrary parse(String raw) {
    final decoded = jsonDecode(raw);
    if (decoded is! Map<String, dynamic>) {
      throw const FormatException('library.json is not an object');
    }
    return ExerciseLibrary.fromJson(decoded);
  }

  static const String allLabel = 'الكل';

  List<String> get muscles => _unique(items.map((e) => e.muscle));
  List<String> get levels => _unique(items.map((e) => e.level));
  List<String> get equipments => _unique(items.expand((e) => e.equipment));

  static List<String> _unique(Iterable<String> values) {
    final seen = <String>{};
    final out = <String>[];
    for (final value in values) {
      if (value.isEmpty) continue;
      if (seen.add(value)) out.add(value);
    }
    return out;
  }

  /// The one filter the screen uses; every parameter except the query is a chip value
  /// or [allLabel]. A query matches the Arabic name, the English name and the muscle.
  List<Exercise> filtered({
    String muscle = allLabel,
    String level = allLabel,
    String equipment = allLabel,
    String query = '',
  }) {
    final needle = query.trim().toLowerCase();
    return items.where((e) {
      if (muscle != allLabel && e.muscle != muscle) return false;
      if (level != allLabel && e.level != level) return false;
      if (equipment != allLabel && !e.equipment.contains(equipment)) return false;
      if (needle.isEmpty) return true;
      return e.name.toLowerCase().contains(needle) ||
          e.nameEn.toLowerCase().contains(needle) ||
          e.muscle.toLowerCase().contains(needle) ||
          e.equipmentLabel.toLowerCase().contains(needle);
    }).toList(growable: false);
  }
}
