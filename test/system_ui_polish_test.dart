// Reduced motion stops the live-status pulse, and the theme keeps status-bar
// icons dark over the cream pages (a transparent AppBar would otherwise read
// as a dark background and get white icons).
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rakta_bandhan/theme/app_colors.dart';
import 'package:rakta_bandhan/theme/app_theme.dart';
import 'package:rakta_bandhan/widgets/pulsing_dot.dart';

Widget _dot({required bool reduceMotion}) => MediaQuery(
      data: MediaQueryData(disableAnimations: reduceMotion),
      child: const Center(child: PulsingDot(color: AppColors.brandRed)),
    );

void main() {
  testWidgets('PulsingDot loops normally and stands still under reduced motion', (tester) async {
    await tester.pumpWidget(_dot(reduceMotion: false));
    expect(tester.hasRunningAnimations, isTrue);

    await tester.pumpWidget(_dot(reduceMotion: true));
    expect(tester.hasRunningAnimations, isFalse);
  });

  testWidgets('a transparent AppBar over a cream page gets dark status-bar icons', (tester) async {
    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.lightTheme,
      home: Scaffold(
        backgroundColor: AppColors.warmPageBackground,
        appBar: AppBar(backgroundColor: Colors.transparent, title: const Text('Page')),
      ),
    ));

    final region = tester.widget<AnnotatedRegion<SystemUiOverlayStyle>>(
      find.descendant(of: find.byType(AppBar), matching: find.byType(AnnotatedRegion<SystemUiOverlayStyle>)).first,
    );
    expect(region.value.statusBarIconBrightness, Brightness.dark);
    expect(region.value.statusBarBrightness, Brightness.light);
  });
}
