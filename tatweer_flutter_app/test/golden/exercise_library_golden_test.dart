import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tatweer_flutter_app/models/exercise.dart';
import 'package:tatweer_flutter_app/screens/member/exercise_library_screen.dart';
import 'package:tatweer_flutter_app/theme/app_theme.dart';

/// Renders the real screens with the real library file and writes the PNGs the
/// review needs. The video surface needs a platform view, so these renders show
/// the poster state the member sees before a video starts.
Future<void> _loadArabicFont() async {
  final dir = Directory('test/fonts');
  if (!dir.existsSync()) return;
  final fonts = dir
      .listSync()
      .whereType<File>()
      .where((file) => file.path.toLowerCase().endsWith('.ttf'))
      .toList();
  if (fonts.isEmpty) return;
  final loader = FontLoader('Cairo');
  for (final font in fonts) {
    loader.addFont(Future.value(ByteData.sublistView(font.readAsBytesSync())));
  }
  await loader.load();
}

/// The app's theme asks Google Fonts for Cairo at runtime, which a test cannot
/// do. The renders use the same palette and the same family, loaded from disk.
ThemeData _theme() {
  return ThemeData(
    useMaterial3: true,
    scaffoldBackgroundColor: AppTheme.background,
    colorScheme: ColorScheme.fromSeed(
      seedColor: AppTheme.primary,
      primary: AppTheme.primary,
      secondary: AppTheme.accentLime,
      surface: Colors.white,
    ),
    fontFamily: 'Cairo',
    appBarTheme: const AppBarTheme(
      backgroundColor: Colors.white,
      elevation: 0,
      centerTitle: true,
      iconTheme: IconThemeData(color: AppTheme.textPrimary),
    ),
  );
}

Widget _wrap(Widget child) {
  return MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: _theme(),
    locale: const Locale('ar'),
    supportedLocales: const [Locale('ar'), Locale('en')],
    localizationsDelegates: const [
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    home: child,
  );
}

ExerciseLibrary _library() {
  final raw = File('test/fixtures/library.json').readAsStringSync();
  return ExerciseLibrary.parse(raw);
}

Future<void> _sizeSurface(WidgetTester tester) async {
  tester.view.physicalSize = const Size(1080, 2280);
  tester.view.devicePixelRatio = 3.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  setUpAll(_loadArabicFont);

  testWidgets('exercise library: the full grid', (tester) async {
    await _sizeSurface(tester);
    await tester.pumpWidget(
      _wrap(ExerciseLibraryScreen(injectedLibrary: _library(), enableVideo: false)),
    );
    await tester.pumpAndSettle();

    expect(find.text('مكتبة التمارين'), findsOneWidget);
    expect(find.text('30 تمرين'), findsOneWidget);
    expect(find.text('الخطوات'), findsNothing);

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('goldens/01_library_grid.png'),
    );
  });

  testWidgets('exercise library: filtered by muscle and level', (tester) async {
    await _sizeSurface(tester);
    await tester.pumpWidget(
      _wrap(ExerciseLibraryScreen(injectedLibrary: _library(), enableVideo: false)),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.descendant(of: find.byType(ListView), matching: find.text('صدر')).first);
    await tester.pumpAndSettle();
    await tester.tap(find.descendant(of: find.byType(ListView), matching: find.text('متوسط')).first);
    await tester.pumpAndSettle();

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('goldens/02_library_filtered.png'),
    );
  });

  testWidgets('exercise library: one exercise with its video and cues', (tester) async {
    await _sizeSurface(tester);
    final library = _library();
    final exercise = library.items.firstWhere((e) => e.slug == 'dumbbell-bench-press');

    await tester.pumpWidget(
      _wrap(ExerciseDetailScreen(exercise: exercise, enableVideo: false)),
    );
    await tester.pumpAndSettle();

    expect(find.text('الخطوات'), findsOneWidget);
    for (final cue in exercise.cues) {
      expect(find.text(cue), findsOneWidget);
    }

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('goldens/03_exercise_detail.png'),
    );
  });

  testWidgets('exercise library: a search with no matches says so', (tester) async {
    await _sizeSurface(tester);
    await tester.pumpWidget(
      _wrap(ExerciseLibraryScreen(injectedLibrary: _library(), enableVideo: false)),
    );
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField), 'zzz مش موجود');
    await tester.pumpAndSettle();

    expect(find.text('مفيش تمرين بالفلاتر دي. جرب فلتر تاني.'), findsOneWidget);

    await expectLater(
      find.byType(MaterialApp),
      matchesGoldenFile('goldens/04_library_empty.png'),
    );
  });
}
