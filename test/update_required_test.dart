import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rakta_bandhan/screens/update_required_screen.dart';
import 'package:rakta_bandhan/theme/app_theme.dart';

void main() {
  test('forced update: only when this build is below min_build, and fails open', () {
    expect(updateUrlFor(null, 1), isNull, reason: 'no config/app document');
    expect(updateUrlFor({}, 1), isNull);
    expect(updateUrlFor({'min_build': '5'}, 1), isNull, reason: 'a bad value never locks people out');
    expect(updateUrlFor({'min_build': 1}, 1), isNull);
    expect(updateUrlFor({'min_build': 2}, 1), kDefaultStoreUrl);
    expect(updateUrlFor({'min_build': 2, 'store_url': 'https://example.com/app'}, 1), 'https://example.com/app');
    expect(updateUrlFor({'min_build': 2, 'store_url': 'javascript:alert(1)'}, 1), kDefaultStoreUrl);
  });

  testWidgets('the update screen has one way forward', (tester) async {
    await tester.pumpWidget(MaterialApp(theme: AppTheme.lightTheme, home: const UpdateRequiredScreen(storeUrl: kDefaultStoreUrl)));
    expect(find.text('Please update Rakta Bandhan'), findsOneWidget);
    expect(find.widgetWithText(ElevatedButton, 'Update'), findsOneWidget);
  });
}
