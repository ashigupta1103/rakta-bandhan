import 'dart:async';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/services.dart';

/// Sound + haptic pulse for the two moments that must be noticed even with
/// the phone face-down on a desk: an incoming in-app call (rings until
/// answered or stopped) and an urgent blood request (the "Rapido ride
/// request" ring: two rings, then quiet while the alert stays on screen).
/// Both sounds are generated in-house (assets/sounds/) — no licensed audio.
class AlertSound {
  AlertSound._(this._asset, {this.rings});

  static final incomingCall = AlertSound._('sounds/incoming_call.wav');
  static final urgentRequest = AlertSound._('sounds/urgent_alert.wav', rings: 2);

  final String _asset;

  /// How many times the sound plays; null loops until [stop].
  final int? rings;
  AudioPlayer? _player;
  Timer? _haptics;
  StreamSubscription<void>? _completions;

  Future<void> start() async {
    if (_player != null) return;
    final player = AudioPlayer();
    _player = player;
    _haptics = Timer.periodic(const Duration(milliseconds: 1400), (_) => HapticFeedback.heavyImpact());
    try {
      final rings = this.rings;
      if (rings == null) {
        await player.setReleaseMode(ReleaseMode.loop);
      } else {
        var played = 1;
        // ReleaseMode.stop rewinds and keeps the source, so resume replays it.
        await player.setReleaseMode(ReleaseMode.stop);
        _completions = player.onPlayerComplete.listen((_) {
          if (played++ < rings) {
            player.resume();
          } else {
            _haptics?.cancel();
          }
        });
      }
      await player.play(AssetSource(_asset));
    } catch (_) {
      // Browsers block autoplay until the page has had a user gesture —
      // the full-screen alert still shows; it just can't make noise.
    }
  }

  Future<void> stop() async {
    _haptics?.cancel();
    _haptics = null;
    await _completions?.cancel();
    _completions = null;
    final player = _player;
    _player = null;
    if (player == null) return;
    try {
      await player.stop();
      await player.dispose();
    } catch (_) {}
  }
}
