import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rakta_bandhan/widgets/startup_ad_screen.dart';

void main() {
  Future<void> pumpAd(WidgetTester t, StartupAdLoader loader) => t.pumpWidget(
        MaterialApp(home: StartupAdScreen(next: const Text('NEXT'), loader: loader)),
      );

  Future<Widget?> sponsor() async => const ColoredBox(color: Colors.white, child: Text('SPONSOR'));

  testWidgets('with no sponsor it is skipped: no empty box, no 3-second wait', (t) async {
    await pumpAd(t, () async => null);
    await t.pump();
    expect(find.text('Advertisement'), findsNothing);
    await t.pumpAndSettle();
    expect(find.text('NEXT'), findsOneWidget);
  });

  testWidgets('a loader that throws is skipped too', (t) async {
    await pumpAd(t, () => throw Exception('no fill'));
    await t.pumpAndSettle();
    expect(find.text('NEXT'), findsOneWidget);
  });

  testWidgets('with a sponsor: shows the label, then continues after 3s', (t) async {
    await pumpAd(t, sponsor);
    await t.pump();
    expect(find.text('Advertisement'), findsOneWidget);
    expect(find.text('SPONSOR'), findsOneWidget);
    await t.pump(const Duration(milliseconds: 2900));
    expect(find.text('NEXT'), findsNothing);
    await t.pump(const Duration(milliseconds: 200));
    await t.pumpAndSettle();
    expect(find.text('NEXT'), findsOneWidget);
  });

  testWidgets('no overflow on small phone', (t) async {
    t.view.physicalSize = const Size(320, 480);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await pumpAd(t, sponsor);
    await t.pump();
    expect(t.takeException(), isNull);
    await t.pump(StartupAdScreen.maxDuration);
    await t.pumpAndSettle();
  });

  testWidgets('the ad area takes about 90% of the screen height', (t) async {
    t.view.physicalSize = const Size(400, 800);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await pumpAd(t, sponsor);
    await t.pump();
    expect(t.getSize(find.byType(StartupAdSlot)).height, greaterThanOrEqualTo(800 * 0.85));
    await t.pump(StartupAdScreen.maxDuration);
    await t.pumpAndSettle();
  });
}
