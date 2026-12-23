import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../theme/app_colors.dart';
import 'rb_icon.dart';

/// "Meeting safely" — shown once per install: to a donor right after they
/// accept, and to a requester the first time they open a matched request.
class MeetingSafelySheet {
  MeetingSafelySheet._();

  static const _seenKey = 'meeting_safely_seen';

  static const points = [
    (RbGlyph.building, 'Meet only at the hospital or blood bank'),
    (RbGlyph.shield, 'Never pay or accept money for blood'),
    (RbGlyph.person, 'Tell someone you trust where you are going'),
    (RbGlyph.flag, 'Report anything odd from the chat menu'),
  ];

  static Future<void> showOnce(BuildContext context) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      if (prefs.getBool(_seenKey) ?? false) return;
      await prefs.setBool(_seenKey, true);
    } catch (_) {
      return; // No storage: skip rather than show it on every visit.
    }
    if (!context.mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (sheet) => SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(20, 22, 20, 12 + MediaQuery.paddingOf(sheet).bottom),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Meeting safely', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.ink)),
            const SizedBox(height: 12),
            for (final (glyph, text) in points)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 7),
                child: Row(
                  children: [
                    RbIcon(glyph, size: 18, color: AppColors.brandRed),
                    const SizedBox(width: 12),
                    Expanded(child: Text(text, style: const TextStyle(fontSize: 14, color: AppColors.ink, height: 1.35))),
                  ],
                ),
              ),
            const SizedBox(height: 16),
            ElevatedButton(onPressed: () => Navigator.pop(sheet), child: const Text('Got it')),
          ],
        ),
      ),
    );
  }
}
