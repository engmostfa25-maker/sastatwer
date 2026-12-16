import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:tatweer_flutter_app/models/exercise.dart';

/// The library file the app ships against is the same one the member page reads.
/// These tests pin the contract: 30 exercises, every one with a video and cues,
/// and the filters the screen offers.
void main() {
  late ExerciseLibrary library;

  setUpAll(() {
    final raw = File('test/fixtures/library.json').readAsStringSync();
    library = ExerciseLibrary.parse(raw);
  });

  test('parses the full library', () {
    expect(library.items.length, 30);
    expect(library.license, contains('CC0'));
    expect(library.source, contains('workout-free-videos'));
  });

  test('every exercise has what the screen needs to render it', () {
    for (final exercise in library.items) {
      expect(exercise.slug, isNotEmpty);
      expect(exercise.name, isNotEmpty);
      expect(exercise.muscle, isNotEmpty);
      expect(exercise.level, isNotEmpty);
      expect(exercise.equipment, isNotEmpty, reason: '${exercise.slug} has no equipment');
      expect(exercise.cues.length, greaterThanOrEqualTo(2), reason: '${exercise.slug} has too few cues');
      expect(exercise.video, isNotEmpty, reason: '${exercise.slug} has no video');
      expect(exercise.bytes, greaterThan(0), reason: '${exercise.slug} has no declared size');
      expect(exercise.sha256.length, 64, reason: '${exercise.slug} has no sha256');
      expect(exercise.durationSec, greaterThan(0), reason: '${exercise.slug} has no duration');
    }
  });

  test('video urls resolve to absolute links', () {
    final siteHosted = library.items.firstWhere((e) => !e.video.startsWith('http'));
    final cdnHosted = library.items.firstWhere((e) => e.video.startsWith('http'));

    expect(
      siteHosted.videoUrl('https://sas-dusky.vercel.app'),
      'https://sas-dusky.vercel.app/media/exercises/${siteHosted.slug}.mp4',
    );
    expect(cdnHosted.videoUrl('https://sas-dusky.vercel.app'), cdnHosted.video);
  });

  test('the filter values come from the data, not a hardcoded list', () {
    expect(library.muscles.length, greaterThanOrEqualTo(10));
    expect(library.levels.toSet(), {'مبتدئ', 'متوسط', 'متقدم'});
    expect(library.equipments, contains('دمبل'));
  });

  test('filters narrow the list and the "all" label keeps everything', () {
    expect(library.filtered().length, 30);

    final chest = library.filtered(muscle: 'صدر');
    expect(chest, isNotEmpty);
    expect(chest.every((e) => e.muscle == 'صدر'), isTrue);
    expect(chest.length, lessThan(30));

    final beginners = library.filtered(level: 'مبتدئ');
    expect(beginners.every((e) => e.level == 'مبتدئ'), isTrue);

    final dumbbell = library.filtered(equipment: 'دمبل');
    expect(dumbbell.every((e) => e.equipment.contains('دمبل')), isTrue);

    final combined = library.filtered(muscle: 'صدر', level: 'مبتدئ');
    expect(combined.every((e) => e.muscle == 'صدر' && e.level == 'مبتدئ'), isTrue);

    // The query matches the Arabic name, the English name, the muscle and the
    // equipment, so "بنش" (bench) also finds the presses done on a bench.
    final searched = library.filtered(query: 'بنش');
    expect(searched, isNotEmpty);
    expect(searched.length, lessThan(30));
    expect(
      searched.every((e) =>
          e.name.contains('بنش') ||
          e.nameEn.toLowerCase().contains('بنش') ||
          e.muscle.contains('بنش') ||
          e.equipmentLabel.contains('بنش')),
      isTrue,
    );

    expect(library.filtered(query: 'حاجة مش موجودة خالص'), isEmpty);
  });
}
