import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:google_fonts/google_fonts.dart';
import 'models/user_model.dart';
import 'services/auth_service.dart';
import 'screens/login_screen.dart';
import 'screens/member/member_pass_screen.dart';
import 'screens/admin/admin_dashboard_screen.dart';
import 'theme/app_theme.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'features/voice_coach/presentation/bloc/voice_coach_bloc.dart';
import 'features/voice_coach/data/datasources/speech_recognition_datasource.dart';
import 'features/voice_coach/data/datasources/audio_capture_datasource.dart';
import 'features/voice_coach/data/datasources/audio_playback_datasource.dart';
import 'features/voice_coach/data/repositories/voice_coach_repository_impl.dart';

void main() async {
  runZonedGuarded(() async {
    WidgetsFlutterBinding.ensureInitialized();

    // Prevent GoogleFonts from failing catastrophically on offline launch
    try {
      GoogleFonts.config.allowRuntimeFetching = true;
    } catch (_) {}

    // Global Flutter error catching to prevent crash-on-launch
    FlutterError.onError = (FlutterErrorDetails details) {
      FlutterError.presentError(details);
      debugPrint('Tatweer Flutter Error: ${details.exceptionAsString()}');
    };

    // Safe System UI styling
    try {
      SystemChrome.setSystemUIOverlayStyle(
        const SystemUiOverlayStyle(
          statusBarColor: Colors.transparent,
          statusBarIconBrightness: Brightness.dark,
          systemNavigationBarColor: Colors.transparent,
          systemNavigationBarDividerColor: Colors.transparent,
          systemNavigationBarIconBrightness: Brightness.dark,
        ),
      );
    } catch (e) {
      debugPrint('SystemChrome error: $e');
    }

    // Check saved session for instant offline-first entry safely
    UserModel? savedUser;
    try {
      savedUser = await AuthService.getCurrentUser();
    } catch (e) {
      debugPrint('AuthService getCurrentUser error: $e');
    }

    runApp(TatweerSasApp(initialUser: savedUser));
  }, (error, stackTrace) {
    debugPrint('Uncaught App Error: $error\n$stackTrace');
  });
}

class TatweerSasApp extends StatelessWidget {
  final UserModel? initialUser;

  const TatweerSasApp({super.key, this.initialUser});

  @override
  Widget build(BuildContext context) {
    return BlocProvider<VoiceCoachBloc>(
      create: (context) => VoiceCoachBloc(
        speech: SpeechRecognitionDatasource(),
        capture: AudioCaptureDatasource(),
        playback: AudioPlaybackDatasource(),
        repository: VoiceCoachRepositoryImpl(),
      ),
      child: MaterialApp(
        title: 'Tatweer SAS',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.lightTheme,
        
        // Native Full Arabic RTL Configuration
        locale: const Locale('ar', 'EG'),
        supportedLocales: const [
          Locale('ar', 'EG'),
          Locale('en', 'US'),
        ],
        localizationsDelegates: const [
          GlobalMaterialLocalizations.delegate,
          GlobalWidgetsLocalizations.delegate,
          GlobalCupertinoLocalizations.delegate,
        ],

        // Safe Error Boundary to prevent red screen or crash
        builder: (context, child) {
          ErrorWidget.builder = (FlutterErrorDetails errorDetails) {
            return Scaffold(
              backgroundColor: AppTheme.background,
              body: Center(
                child: Padding(
                  padding: const EdgeInsets.all(24.0),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.warning_amber_rounded, size: 48, color: Colors.amber),
                      const SizedBox(height: 16),
                      const Text(
                        'حدث تنبيه أثناء التحميل',
                        style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        errorDetails.exceptionAsString(),
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 12, color: Colors.grey),
                        maxLines: 4,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 16),
                      ElevatedButton(
                        onPressed: () {
                          Navigator.of(context).pushAndRemoveUntil(
                            MaterialPageRoute(builder: (_) => const LoginScreen()),
                            (route) => false,
                          );
                        },
                        child: const Text('العودة لتسجيل الدخول'),
                      ),
                    ],
                  ),
                ),
              ),
            );
          };
          return child ?? const SizedBox();
        },
        
        // Auto-enter directly if user has saved session, otherwise Login
        home: _getInitialScreen(),
      ),
    );
  }

  Widget _getInitialScreen() {
    if (initialUser != null) {
      try {
        if (initialUser!.isMember) {
          return MemberPassScreen(user: initialUser!);
        } else {
          return AdminDashboardScreen(user: initialUser!);
        }
      } catch (e) {
        debugPrint('Initial screen error: $e');
        return const LoginScreen();
      }
    }
    return const LoginScreen();
  }
}

