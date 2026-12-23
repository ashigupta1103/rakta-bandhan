import 'package:flutter/material.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../services/push_service.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';
import '../widgets/brand_glyph.dart';
import '../widgets/rb_icon.dart';

enum _Ask { idle, asking, allowed, refused }

/// "Turn on alerts": the one place the app asks for notifications and the
/// microphone, each behind its own Allow button with the reason next to it.
/// Shown once after registration, and once on a phone that signs in to an
/// existing account with notifications still off. "Not now" never blocks.
class TurnOnAlertsScreen extends StatefulWidget {
  /// Where to go next (replaces this screen).
  final Widget next;

  const TurnOnAlertsScreen({super.key, required this.next});

  static const _offeredKey = 'rb_alerts_offered';

  /// For a returning sign-in: offer the screen if this phone never showed
  /// it and notifications are off. False on web and desktop.
  static Future<bool> shouldOffer() async {
    try {
      if ((await SharedPreferences.getInstance()).getBool(_offeredKey) ?? false) return false;
      return await PushService.instance.notificationsAllowed() == false;
    } catch (_) {
      return false;
    }
  }

  @override
  State<TurnOnAlertsScreen> createState() => _TurnOnAlertsScreenState();
}

class _TurnOnAlertsScreenState extends State<TurnOnAlertsScreen> {
  static const _compact = EdgeInsets.symmetric(horizontal: 18, vertical: 10);
  _Ask _notifications = _Ask.idle;
  _Ask _mic = _Ask.idle;

  @override
  void initState() {
    super.initState();
    SharedPreferences.getInstance().then((p) => p.setBool(TurnOnAlertsScreen._offeredKey, true)).catchError((_) => false);
    _loadNotificationState();
  }

  Future<void> _loadNotificationState() async {
    final allowed = await PushService.instance.notificationsAllowed();
    final refused = await PushService.instance.refusedBefore();
    if (!mounted || _notifications != _Ask.idle) return;
    setState(() => _notifications = allowed == true ? _Ask.allowed : (refused ? _Ask.refused : _Ask.idle));
  }

  Future<void> _allowNotifications() async {
    setState(() => _notifications = _Ask.asking);
    final allowed = await PushService.instance.requestPermission();
    if (mounted) setState(() => _notifications = allowed ? _Ask.allowed : _Ask.refused);
  }

  /// flutter_webrtc asks for the microphone the first time audio is opened:
  /// open it, then let go at once. Nothing is recorded.
  Future<void> _allowMic() async {
    setState(() => _mic = _Ask.asking);
    var allowed = false;
    try {
      final stream = await navigator.mediaDevices.getUserMedia({'audio': true, 'video': false});
      for (final track in stream.getTracks()) {
        await track.stop();
      }
      await stream.dispose();
      allowed = true;
    } catch (_) {}
    if (mounted) setState(() => _mic = allowed ? _Ask.allowed : _Ask.refused);
  }

  void _continue() => Navigator.pushReplacement(context, MaterialPageRoute(builder: (_) => widget.next));

  @override
  Widget build(BuildContext context) {
    final done = (_notifications == _Ask.allowed || !PushService.supported) && _mic == _Ask.allowed;
    return Scaffold(
      backgroundColor: AppColors.warmPageBackground,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 32, 20, 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const BrandGlyph(icon: RbGlyph.bell),
              const SizedBox(height: 16),
              Text('Turn on alerts', style: AppTextStyles.display(fontSize: 24, color: AppColors.textPrimaryWarm)),
              const SizedBox(height: 8),
              const Text(
                'Two permissions help you reach people in time. You can change them later in your phone’s settings.',
                style: TextStyle(fontSize: 14, color: AppColors.textSecondary, height: 1.45),
              ),
              const SizedBox(height: 22),
              if (PushService.supported) ...[
                _permission(
                  icon: RbGlyph.bell,
                  title: 'Notifications',
                  reason: 'So we can tell you when someone near you needs your blood group, and ring you when your matched person calls.',
                  state: _notifications,
                  onAllow: _allowNotifications,
                ),
                const SizedBox(height: 12),
              ],
              _permission(
                icon: RbGlyph.mic,
                title: 'Microphone',
                reason: 'So you can talk to your matched donor or requester in the app.',
                state: _mic,
                onAllow: _allowMic,
              ),
              const SizedBox(height: 24),
              if (done)
                SizedBox(width: double.infinity, child: ElevatedButton(onPressed: _continue, child: const Text('Continue')))
              else
                Center(
                  child: TextButton(
                    onPressed: _continue,
                    style: TextButton.styleFrom(foregroundColor: AppColors.textSecondary),
                    child: const Text('Not now'),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _permission({required RbGlyph icon, required String title, required String reason, required _Ask state, required VoidCallback onAllow}) {
    final Widget action = switch (state) {
      _Ask.allowed => const Row(mainAxisSize: MainAxisSize.min, children: [
          RbIcon(RbGlyph.checkCircle, size: 16, color: AppColors.successText),
          SizedBox(width: 6),
          Text('Allowed', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: AppColors.successText)),
        ]),
      _Ask.asking => const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)),
      // Once refused, the phone won't show its dialog again.
      _Ask.refused => OutlinedButton(onPressed: Geolocator.openAppSettings, style: OutlinedButton.styleFrom(padding: _compact), child: const Text('Open settings')),
      _Ask.idle => ElevatedButton(onPressed: onAllow, style: ElevatedButton.styleFrom(padding: _compact), child: const Text('Allow')),
    };
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: AppColors.cardBorderWarm),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              RbIcon(icon, size: 18, color: AppColors.brandRed),
              const SizedBox(width: 10),
              Expanded(child: Text(title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.textPrimaryWarm))),
              action,
            ],
          ),
          const SizedBox(height: 8),
          Text(reason, style: const TextStyle(fontSize: 13, color: AppColors.textSecondary, height: 1.45)),
        ],
      ),
    );
  }
}
