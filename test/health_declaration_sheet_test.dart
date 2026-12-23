import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rakta_bandhan/theme/app_theme.dart';
import 'package:rakta_bandhan/widgets/health_declaration_sheet.dart';

/// The health self-declaration gates accepting a request and going
/// available: the confirm button stays off until every item is ticked.
void main() {
  testWidgets('health declaration needs every box ticked', (tester) async {
    tester.view.physicalSize = const Size(360, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    bool? result;
    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.lightTheme,
      home: Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () async => result = await HealthDeclarationSheet.show(context, title: 'Can you reach Apollo Hospital in the next few hours?', confirmLabel: 'Yes, I will go'),
            child: const Text('Open'),
          ),
        ),
      ),
    ));
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text(healthDeclarationNote), findsOneWidget);

    ElevatedButton confirm() => tester.widget<ElevatedButton>(find.widgetWithText(ElevatedButton, 'Yes, I will go'));
    for (final item in healthDeclarationItems.take(healthDeclarationItems.length - 1)) {
      await tester.ensureVisible(find.text(item));
      await tester.tap(find.text(item));
      await tester.pump();
    }
    expect(confirm().onPressed, isNull, reason: 'one item still unticked');

    final last = find.text(healthDeclarationItems.last);
    await tester.ensureVisible(last);
    await tester.tap(last);
    await tester.pump();
    expect(confirm().onPressed, isNotNull);

    await tester.ensureVisible(find.text('Yes, I will go'));
    await tester.tap(find.text('Yes, I will go'));
    await tester.pumpAndSettle();
    expect(result, isTrue);
  });

  testWidgets('"Not now" declines', (tester) async {
    bool? result;
    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.lightTheme,
      home: Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () async => result = await HealthDeclarationSheet.show(context, title: 'Before you become available', confirmLabel: 'Continue'),
            child: const Text('Open'),
          ),
        ),
      ),
    ));
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Not now'));
    await tester.tap(find.text('Not now'));
    await tester.pumpAndSettle();
    expect(result, isFalse);
  });
}
