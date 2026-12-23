import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import 'pressable.dart';

/// The donor's health self-declaration. The wording lives only here so a
/// doctor can review and edit it in one place. It is a self-check, not a
/// medical screening: the hospital checks again before any donation.
const healthDeclarationItems = [
  'I am 18 to 65 years old',
  'I weigh at least 45 kg',
  'I feel well today: no fever, cold or antibiotics',
  'No tattoo, piercing or surgery in the last 6 months',
  'My last donation was over 3 months ago (4 months for women)',
  'I’m not pregnant or breastfeeding',
];

const healthDeclarationNote = 'The hospital will check your blood group and health again before you donate.';

/// Bottom sheet listing [healthDeclarationItems]; the confirm button stays
/// off until every item is ticked. Shown before accepting a request and the
/// first time a donor switches availability on.
class HealthDeclarationSheet extends StatefulWidget {
  final String title;
  final String confirmLabel;
  final String cancelLabel;

  const HealthDeclarationSheet({super.key, required this.title, required this.confirmLabel, this.cancelLabel = 'Not now'});

  /// True only when every item was ticked and the donor confirmed.
  static Future<bool> show(BuildContext context, {required String title, required String confirmLabel, String cancelLabel = 'Not now'}) async {
    final result = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (_) => HealthDeclarationSheet(title: title, confirmLabel: confirmLabel, cancelLabel: cancelLabel),
    );
    return result ?? false;
  }

  @override
  State<HealthDeclarationSheet> createState() => _HealthDeclarationSheetState();
}

class _HealthDeclarationSheetState extends State<HealthDeclarationSheet> {
  final _ticked = List<bool>.filled(healthDeclarationItems.length, false);

  @override
  Widget build(BuildContext context) {
    final allTicked = !_ticked.contains(false);
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 10, 20, 12 + MediaQuery.paddingOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 36,
              height: 4,
              decoration: BoxDecoration(color: AppColors.border, borderRadius: BorderRadius.circular(2)),
            ),
          ),
          const SizedBox(height: 18),
          Text(widget.title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.ink, height: 1.35)),
          const SizedBox(height: 6),
          const Text('Tick each one that is true for you today.', style: TextStyle(fontSize: 13, color: AppColors.ink2, height: 1.45)),
          const SizedBox(height: 8),
          for (var i = 0; i < healthDeclarationItems.length; i++)
            Pressable(
              onTap: () => setState(() => _ticked[i] = !_ticked[i]),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(
                  children: [
                    Checkbox(
                      value: _ticked[i],
                      onChanged: (v) => setState(() => _ticked[i] = v ?? false),
                      activeColor: AppColors.primary,
                      materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                    const SizedBox(width: 4),
                    Expanded(child: Text(healthDeclarationItems[i], style: const TextStyle(fontSize: 14, color: AppColors.ink, height: 1.35))),
                  ],
                ),
              ),
            ),
          const SizedBox(height: 10),
          const Text(healthDeclarationNote, style: TextStyle(fontSize: 12, color: AppColors.ink2, height: 1.45)),
          const SizedBox(height: 18),
          ElevatedButton(onPressed: allTicked ? () => Navigator.pop(context, true) : null, child: Text(widget.confirmLabel)),
          const SizedBox(height: 4),
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            style: TextButton.styleFrom(foregroundColor: AppColors.textSecondary),
            child: Text(widget.cancelLabel),
          ),
        ],
      ),
    );
  }
}
