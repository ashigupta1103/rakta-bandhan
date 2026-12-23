import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rakta_bandhan/screens/turn_on_alerts_screen.dart';
import 'package:rakta_bandhan/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  testWidgets('"Turn on alerts" explains both permissions and "Not now" never blocks', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(MaterialApp(theme: AppTheme.lightTheme, home: const TurnOnAlertsScreen(next: Text('NEXT'))));
    await tester.pump();

    expect(find.text('Turn on alerts'), findsOneWidget);
    expect(find.textContaining('needs your blood group'), findsOneWidget);
    expect(find.textContaining('talk to your matched donor or requester'), findsOneWidget);
    expect(find.widgetWithText(ElevatedButton, 'Allow'), findsNWidgets(2));

    await tester.tap(find.text('Not now'));
    await tester.pumpAndSettle();
    expect(find.text('NEXT'), findsOneWidget);
    expect((await SharedPreferences.getInstance()).getBool('rb_alerts_offered'), isTrue, reason: 'offered once per phone');
  });
}
