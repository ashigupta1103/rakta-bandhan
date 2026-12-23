import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../app_info.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';
import '../widgets/brand_glyph.dart';
import '../widgets/rb_icon.dart';

const kDefaultStoreUrl = 'https://play.google.com/store/apps/details?id=com.raktabandhan.app';

/// Forced update, checked by the splash before routing: `config/app`
/// `{min_build, store_url}`, readable without signing in. Returns the store
/// link when this build is older than `min_build`, else null. Fails open:
/// offline, slower than 3 s, a missing document or a bad value all let the
/// app start as normal.
Future<String?> requiredUpdateUrl() async {
  try {
    final snap = await FirebaseFirestore.instance.doc('config/app').get().timeout(const Duration(seconds: 3));
    return updateUrlFor(snap.data(), kBuildNumber);
  } catch (_) {
    return null;
  }
}

/// [requiredUpdateUrl]'s decision on its own, for tests.
@visibleForTesting
String? updateUrlFor(Map<String, dynamic>? config, int build) {
  final min = config?['min_build'];
  if (min is! num || build >= min) return null;
  final url = config?['store_url'];
  return url is String && (url.startsWith('https://') || url.startsWith('market://')) ? url : kDefaultStoreUrl;
}

/// Full screen, no way past it: this build is too old to work safely with
/// the current data rules.
class UpdateRequiredScreen extends StatelessWidget {
  final String storeUrl;

  const UpdateRequiredScreen({super.key, required this.storeUrl});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.warmPageBackground,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 26),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const BrandGlyph(icon: RbGlyph.download),
              const SizedBox(height: 18),
              Text('Please update Rakta Bandhan', textAlign: TextAlign.center, style: AppTextStyles.display(fontSize: 22, color: AppColors.textPrimaryWarm)),
              const SizedBox(height: 8),
              const Text(
                'This version is no longer supported. Update to keep receiving requests and messages.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 14, color: AppColors.textSecondary, height: 1.5),
              ),
              const SizedBox(height: 24),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => launchUrl(Uri.parse(storeUrl), mode: LaunchMode.externalApplication),
                  child: const Text('Update'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
