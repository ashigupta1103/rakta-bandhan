import 'dart:async';
import 'package:firebase_app_check/firebase_app_check.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_crashlytics/firebase_crashlytics.dart';
import 'package:flutter/foundation.dart'
    show LicenseEntry, LicenseEntryWithLineBreaks, LicenseRegistry, defaultTargetPlatform, kDebugMode, kIsWeb, kReleaseMode;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import 'firebase_options.dart';
import 'services/backend.dart';
import 'services/push_service.dart';
import 'theme/app_colors.dart';
import 'theme/app_theme.dart';
import 'screens/splash_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Both fonts ship in assets/google_fonts/: no download on a weak hospital
  // network, and no request (with the phone's IP) to Google's font servers.
  GoogleFonts.config.allowRuntimeFetching = false;
  LicenseRegistry.addLicense(_fontLicenses);
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  _reportCrashes();
  _softErrorWidget();
  await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  if (!(kDebugMode && const bool.fromEnvironment('USE_EMULATORS'))) {
    unawaited(_activateAppCheck());
  }
  // Local end-to-end testing against the Firebase emulators (debug only):
  //   flutter run --dart-define=USE_EMULATORS=true
  if (kDebugMode && const bool.fromEnvironment('USE_EMULATORS')) {
    await Backend.connectToEmulators(const String.fromEnvironment('EMULATOR_HOST', defaultValue: '10.0.2.2'));
  }
  // Background message handler, notification taps, and the native
  // incoming-call screen's accept/decline events.
  await PushService.instance.init();
  runApp(const MyApp());
}

Stream<LicenseEntry> _fontLicenses() async* {
  for (final family in ['Barlow', 'Newsreader']) {
    yield LicenseEntryWithLineBreaks([family], await rootBundle.loadString('assets/google_fonts/OFL-$family.txt'));
  }
}

/// Release phone builds send crashes to Crashlytics; debug builds collect
/// nothing. Only the error, its stack trace and the device details travel:
/// no user id and no custom keys are ever set.
void _reportCrashes() {
  final phone = !kIsWeb && (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS);
  if (!phone) return;
  unawaited(FirebaseCrashlytics.instance.setCrashlyticsCollectionEnabled(kReleaseMode).catchError((_) {}));
  if (!kReleaseMode) return;
  FlutterError.onError = FirebaseCrashlytics.instance.recordFlutterFatalError;
  WidgetsBinding.instance.platformDispatcher.onError = (error, stack) {
    FirebaseCrashlytics.instance.recordError(error, stack, fatal: true);
    return true;
  };
}

/// A widget that throws must not paint the framework's full-screen grey box
/// in release builds. `--dart-define=SHOW_ERRORS=true` adds the exception
/// text, for test builds only.
void _softErrorWidget() {
  if (!kReleaseMode) return;
  const showDetails = bool.fromEnvironment('SHOW_ERRORS');
  ErrorWidget.builder = (details) => Directionality(
        textDirection: TextDirection.ltr,
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Text(
              showDetails ? 'Something went wrong here:\n${details.exceptionAsString()}' : 'Something went wrong on this screen. Please go back and try again.',
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12.5, color: AppColors.ink2, height: 1.4),
            ),
          ),
        ),
      );
}

Future<void> _activateAppCheck() async {
  const siteKey = String.fromEnvironment('RECAPTCHA_SITE_KEY');
  if (kIsWeb && siteKey.isEmpty) return;
  try {
    await FirebaseAppCheck.instance.activate(
      androidProvider: kDebugMode ? AndroidProvider.debug : AndroidProvider.playIntegrity,
      appleProvider: kDebugMode ? AppleProvider.debug : AppleProvider.deviceCheck,
      webProvider: kIsWeb ? ReCaptchaV3Provider(siteKey) : null,
    );
  } catch (_) { debugPrint('App Check activation unavailable; startup continues.'); }
}

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Rakta Bandhan',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      // The final artifact's shell is a fixed ~430px mobile composition,
      // centred on wide viewports rather than stretched full-width. This
      // must live in MaterialApp.builder (wrapping the Navigator's output),
      // not inside a single screen — a screen-local wrap only covers that
      // screen's own route; every screen reached via Navigator.push renders
      // as its own top-level route and would bypass a wrap placed anywhere
      // lower in the tree.
      builder: (context, child) {
        // Dark status/nav-bar icons wherever a screen sets none (AppBars and
        // the ember screens set their own), so white icons never linger.
        final page = AnnotatedRegion<SystemUiOverlayStyle>(
          value: AppTheme.systemBarsOnLight,
          child: child ?? const SizedBox.shrink(),
        );
        if (!kIsWeb) return page;
        return ColoredBox(
          color: AppColors.warmPageBackground,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 430),
              child: page,
            ),
          ),
        );
      },
      home: const SplashScreen(),
    );
  }
}
