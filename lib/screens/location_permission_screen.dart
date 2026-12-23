import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import '../theme/app_colors.dart';
import '../widgets/state_card.dart';

/// Says why before the phone's own location dialog appears. The
/// registration screen pushes it when location hasn't been asked yet;
/// Continue shows the system dialog (while the app is in use only — the
/// app never asks for background location) and pops with whether access
/// was granted. "Not now" pops with false: the area can still be searched
/// or pinned on the map.
class LocationPermissionScreen extends StatefulWidget {
  const LocationPermissionScreen({super.key});

  @override
  State<LocationPermissionScreen> createState() => _LocationPermissionScreenState();
}

class _LocationPermissionScreenState extends State<LocationPermissionScreen> {
  bool _requesting = false;

  Future<void> _continue() async {
    if (_requesting) return;
    setState(() => _requesting = true);
    var granted = false;
    try {
      final p = await Geolocator.requestPermission();
      granted = p == LocationPermission.whileInUse || p == LocationPermission.always;
    } catch (_) {}
    if (mounted) Navigator.pop(context, granted);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.warmPageBackground,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 26.0),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              StateCard.permission(
                title: 'Allow location access',
                message: 'We use your location only to find requests and donors near you. Other people see only an approximate area.',
                actionLabel: _requesting ? 'Requesting…' : 'Continue',
                onAction: _continue,
              ),
              TextButton(
                onPressed: _requesting ? null : () => Navigator.pop(context, false),
                child: const Text('Not now'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
