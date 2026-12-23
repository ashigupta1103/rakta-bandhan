import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';

import '../services/push_service.dart';
import '../theme/app_colors.dart';
import 'rb_icon.dart';
import 'rb_ui.dart';
import 'settings_snack_bar.dart';

/// Shown only while this phone blocks notifications (nothing on web and
/// desktop, which have no push). [card] is the Notifications screen's card;
/// otherwise a slim strip (the Request tab). The button asks the phone, or
/// opens the app's settings once a request has been refused, since the
/// phone stops showing its dialog after that. Re-checks when the app comes
/// back from the settings page.
class NotificationsOffNotice extends StatefulWidget {
  final bool card;
  const NotificationsOffNotice({super.key, this.card = false});

  @override
  State<NotificationsOffNotice> createState() => _NotificationsOffNoticeState();
}

class _NotificationsOffNoticeState extends State<NotificationsOffNotice> with WidgetsBindingObserver {
  bool _off = false;
  bool _refused = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _check();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _check();
  }

  Future<void> _check() async {
    final allowed = await PushService.instance.notificationsAllowed();
    final refused = await PushService.instance.refusedBefore();
    if (!mounted) return;
    setState(() {
      _off = allowed == false;
      _refused = refused;
    });
  }

  Future<void> _act() async {
    if (_refused) {
      await Geolocator.openAppSettings();
      return;
    }
    final messenger = ScaffoldMessenger.of(context);
    final allowed = await PushService.instance.requestPermission();
    if (!mounted) return;
    setState(() {
      _off = !allowed;
      _refused = !allowed;
    });
    messenger.showSnackBar(allowed
        ? const SnackBar(content: Text('Notifications are on.'))
        : openSettingsSnackBar('Notifications are still off. Allow them in your device settings.'));
  }

  @override
  Widget build(BuildContext context) {
    if (!_off) return const SizedBox.shrink();
    if (!widget.card) {
      return Container(
        color: AppColors.goldTint,
        padding: const EdgeInsets.fromLTRB(16, 4, 8, 4),
        child: Row(
          children: [
            const RbIcon(RbGlyph.bellOff, size: 16, color: AppColors.goldDeep),
            const SizedBox(width: 10),
            const Expanded(
              child: Text('Alerts are off. You may miss requests near you.', style: TextStyle(fontSize: 12.5, color: AppColors.goldDeepest, height: 1.35)),
            ),
            TextButton(
              onPressed: _act,
              style: TextButton.styleFrom(foregroundColor: AppColors.goldDeepest),
              child: Text(_refused ? 'Open settings' : 'Turn on', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
            ),
          ],
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.only(top: 8, bottom: 4),
      child: RbCard(
        color: AppColors.goldTint,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                RbIcon(RbGlyph.bellOff, size: 18, color: AppColors.goldDeep),
                SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Notifications are off', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: AppColors.goldDeepest)),
                      SizedBox(height: 2),
                      Text('Turn them on to hear about nearby requests and messages straight away.', style: TextStyle(fontSize: 13, color: AppColors.goldDeep, height: 1.4)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            ElevatedButton(onPressed: _act, child: Text(_refused ? 'Open settings' : 'Turn on notifications')),
          ],
        ),
      ),
    );
  }
}
