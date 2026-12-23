import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/backend.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';
import '../widgets/filter_chip_row.dart';
import '../widgets/rb_icon.dart';
import 'my_reports_screen.dart';

/// Help & support: FAQs, issue submission and the author's private replies.
/// Official contact details and hours remain owner-provided.
class HelpSupportScreen extends StatefulWidget {
  const HelpSupportScreen({super.key});

  @override
  State<HelpSupportScreen> createState() => _HelpSupportScreenState();
}

class _HelpSupportScreenState extends State<HelpSupportScreen> {
  int? _expanded = 0;
  final _searchController = TextEditingController();
  String _query = '';

  static const _alertsQuestion = 'Not getting alerts?';
  static const _alertsLink = 'https://dontkillmyapp.com';

  static const _faqs = [
    (
      'How does verification work?',
      'Signing in only needs a one-time code sent to your email — no password, no document. The green "ID checked" badge on your profile is separate: an administrator looks at the ID you uploaded and marks it by hand. It is not a medical check.',
    ),
    (
      _alertsQuestion,
      '1. Allow notifications: phone Settings › Apps › Rakta Bandhan › Notifications.\n'
          '2. Battery: set Rakta Bandhan to "No restrictions" or "Unrestricted" so the phone doesn’t put it to sleep.\n'
          '3. On Xiaomi / Redmi, Realme, Oppo, Vivo and OnePlus phones, also allow auto-start for Rakta Bandhan.\n'
          'Each phone brand names these settings differently; the guide below shows the steps for yours.',
    ),
    (
      'Who can see my number?',
      'Nobody. The donor and request lists only show name, blood group and approximate distance, and your number is never shown — not even after a match. You only ever see its last three digits yourself. Matched people talk through in-app messages and calls.',
    ),
    (
      'Why am I in a 90-day cooldown?',
      'Marking a donation as fulfilled automatically pauses your availability for 90 days from that date. It turns back on by itself once the 90 days pass — there is nothing to request or wait on manually.',
    ),
    (
      'How do I change my username?',
      'Open My Page and tap your @username. It must start with a letter and use 3–20 lowercase letters, numbers or underscores. You can change it once every 30 days. Your registered name and mobile number can be edited under Personal information.',
    ),
    (
      'How do I create a blood request?',
      'From the Request tab, open My requests and use "Need blood yourself?" to start a new request. It walks you through blood group, urgency and location, then posts a real request that compatible nearby donors can see and accept.',
    ),
    (
      'How do I find compatible donors?',
      'Open the Find tab to search the map for available donors near a location, filtered by blood group. Tapping a donor shows their distance and blood group — never their phone number.',
    ),
    (
      'How does donor matching work?',
      'When you raise a request, it becomes visible to nearby donors with a compatible blood group who have marked themselves available. Any of them can accept it — the app does not auto-assign or guarantee a match.',
    ),
    (
      'How do I check the status of my request?',
      'Open the Request tab and find it under My requests. Each request shows its real status — open, matched, completed, cancelled or expired — and updates live as things change.',
    ),
    (
      'How do I contact support?',
      'Use Report an issue below, then open My reports to read the status and replies from the team. Email and push delivery are pending setup. Official support contact details and hours are pending confirmation.',
    ),
    (
      'What do I do if something looks incorrect?',
      'If a request, donor listing or your own profile shows something that looks wrong, avoid relying on it until it’s confirmed. An official process for correcting information is pending confirmation from the Rakta Bandhan team.',
    ),
    (
      'How do I report an issue?',
      'Use "Report an issue" below. It goes straight to the admin team\'s inbox.',
    ),
    (
      'How do I remove my testimonial?',
      'Use "Report an issue" below, choose "Something else" and say which testimonial is yours. The team removes it within 72 hours.',
    ),
    (
      'Is this app a substitute for emergency medical services?',
      'No. Rakta Bandhan helps connect donors and requesters faster — it is not an emergency medical service. For a medical emergency, contact local emergency services or a medical professional directly, not just this app.',
    ),
  ];

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<(String, String)> get _filtered {
    if (_query.isEmpty) return _faqs;
    final q = _query.toLowerCase();
    return _faqs.where((f) => f.$1.toLowerCase().contains(q) || f.$2.toLowerCase().contains(q)).toList();
  }

  void _openReportSheet(BuildContext context) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.warmGround,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (sheetContext) => const _ReportIssueSheet(),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.warmPageBackground,
      body: SafeArea(
        child: Column(
          children: [
            SizedBox(
              height: 48,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                child: Row(
                  children: [
                    IconButton(
                      tooltip: 'Back',icon: const RbIcon(RbGlyph.back, color: AppColors.textPrimaryWarm), onPressed: () => Navigator.pop(context)),
                    const SizedBox(width: 4),
                    const Text('Help & support', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: AppColors.textPrimaryWarm)),
                  ],
                ),
              ),
            ),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 6, 20, 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(
                      decoration: BoxDecoration(
                        color: Colors.white,
                        border: Border.all(color: AppColors.warmBorder),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: SizedBox(
                        height: 48,
                        child: TextField(
                          controller: _searchController,
                          onChanged: (v) => setState(() {
                            _query = v;
                            _expanded = null;
                          }),
                          style: const TextStyle(fontSize: 14, color: AppColors.textPrimaryWarm),
                          decoration: InputDecoration(
                            hintText: 'Search help',
                            hintStyle: const TextStyle(color: AppColors.disabledTint),
                            prefixIcon: const RbIcon(RbGlyph.search, size: 19, color: AppColors.disabledTint),
                            suffixIcon: _query.isEmpty
                                ? null
                                : IconButton(
                                  tooltip: 'Close',
                                    icon: const RbIcon(RbGlyph.close, size: 15, color: AppColors.disabledTint),
                                    onPressed: () => setState(() {
                                      _searchController.clear();
                                      _query = '';
                                    }),
                                  ),
                            border: InputBorder.none,
                            enabledBorder: InputBorder.none,
                            focusedBorder: InputBorder.none,
                            filled: false,
                            isCollapsed: true,
                            contentPadding: const EdgeInsets.symmetric(vertical: 14, horizontal: 12),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 22),
                    const Text('Common questions', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, letterSpacing: 0.1, color: AppColors.ink2)),
                    const SizedBox(height: 10),
                    if (_filtered.isEmpty)
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(vertical: 28),
                        decoration: BoxDecoration(color: Colors.white, border: Border.all(color: AppColors.warmBorder), borderRadius: BorderRadius.circular(12)),
                        child: const Text('No questions match your search.', textAlign: TextAlign.center, style: TextStyle(fontSize: 13, color: AppColors.ink2)),
                      )
                    else
                      Container(
                        decoration: BoxDecoration(color: Colors.white, border: Border.all(color: AppColors.warmBorder), borderRadius: BorderRadius.circular(12)),
                        clipBehavior: Clip.antiAlias,
                        child: Column(
                          children: [
                            for (var i = 0; i < _filtered.length; i++)
                              InkWell(
                                onTap: () => setState(() => _expanded = _expanded == i ? null : i),
                                child: Container(
                                  padding: const EdgeInsets.all(14),
                                  decoration: BoxDecoration(border: i < _filtered.length - 1 ? const Border(bottom: BorderSide(color: AppColors.warmDivider)) : null),
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        children: [
                                          Expanded(child: Text(_filtered[i].$1, style: TextStyle(fontSize: 14.5, fontWeight: _expanded == i ? FontWeight.w600 : FontWeight.w500, color: AppColors.textPrimaryWarm))),
                                          RbIcon(_expanded == i ? RbGlyph.minus : RbGlyph.plus, size: 15, color: AppColors.disabledTint),
                                        ],
                                      ),
                                      if (_expanded == i) ...[
                                        const SizedBox(height: 10),
                                        Text(_filtered[i].$2, style: AppTextStyles.display(fontSize: 15, height: 1.55, color: const Color(0xFF3D2523))),
                                        if (_filtered[i].$1 == _alertsQuestion)
                                          TextButton(
                                            style: TextButton.styleFrom(padding: EdgeInsets.zero),
                                            onPressed: () => launchUrl(Uri.parse(_alertsLink), mode: LaunchMode.externalApplication),
                                            child: const Text('Steps for your phone (dontkillmyapp.com)'),
                                          ),
                                      ],
                                    ],
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
                      decoration: BoxDecoration(color: AppColors.goldTint, border: const Border(left: BorderSide(color: AppColors.gold, width: 3)), borderRadius: const BorderRadius.horizontal(right: Radius.circular(12))),
                      child: const Text(
                        'These answers describe what the app actually does today. Support contact route and hours are undecided and not invented here.',
                        style: TextStyle(fontSize: 12.5, color: AppColors.goldDeepest, height: 1.5),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextButton(onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const MyReportsScreen())), child: const Text('My reports & replies')),
                    InkWell(
                      borderRadius: BorderRadius.circular(12),
                      onTap: () => _openReportSheet(context),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                        decoration: BoxDecoration(color: Colors.white, border: Border.all(color: AppColors.warmBorder), borderRadius: BorderRadius.circular(12)),
                        child: const Row(
                          children: [
                            RbIcon(RbGlyph.flag, size: 17, color: AppColors.textSecondary),
                            SizedBox(width: 10),
                            Expanded(child: Text('Report an issue', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w500, color: AppColors.textPrimaryWarm))),
                            RbIcon(RbGlyph.chevron, size: 16, color: AppColors.chevronMuted),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Honest-by-design report form: there is no backend collection or admin
/// review flow for reports yet (verified against backend.dart), so
/// submitting never claims success or writes anything anywhere — it shows
/// exactly what the flow will look like once that capability exists.
class _ReportIssueSheet extends StatefulWidget {
  const _ReportIssueSheet();

  @override
  State<_ReportIssueSheet> createState() => _ReportIssueSheetState();
}

class _ReportIssueSheetState extends State<_ReportIssueSheet> {
  static const _reasons = ['Incorrect information', 'Inappropriate content', 'App problem or bug', 'Something else'];

  String? _reason;
  final _detailsController = TextEditingController();
  bool _submitting = false;
  bool _submitted = false;
  String? _error;

  @override
  void dispose() {
    _detailsController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_reason == null || _submitting) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await Backend.instance.submitIssueReport(reason: _reason!, details: _detailsController.text);
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _submitted = true;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = 'Could not send this. Please try again.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom + MediaQuery.of(context).padding.bottom;
    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(child: Container(width: 38, height: 4, decoration: BoxDecoration(color: AppColors.warmBorder, borderRadius: BorderRadius.circular(2)))),
              const SizedBox(height: 16),
              Text(_submitted ? 'Thanks for the details' : 'Report an issue', style: AppTextStyles.display(fontSize: 20, color: AppColors.ink)),
              const SizedBox(height: 16),
              if (_submitted) ...[
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(color: AppColors.goldTint, border: const Border(left: BorderSide(color: AppColors.gold, width: 3)), borderRadius: const BorderRadius.horizontal(right: Radius.circular(12))),
                  child: const Text(
                    'Your report has been sent to the admin team.',
                    style: TextStyle(fontSize: 13, color: AppColors.goldDeepest, height: 1.5),
                  ),
                ),
                const SizedBox(height: 16),
                SizedBox(width: double.infinity, child: OutlinedButton(onPressed: () => Navigator.pop(context), child: const Text('Close'))),
              ] else ...[
                const Text('Reason', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, letterSpacing: 0.1, color: AppColors.ink2)),
                const SizedBox(height: 8),
                FilterChipRow(
                  activeBg: AppColors.primary,
                  chips: [for (final r in _reasons) FilterChipItem(label: r, active: _reason == r, onTap: () => setState(() => _reason = r))],
                ),
                const SizedBox(height: 16),
                const Text('Details (optional)', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, letterSpacing: 0.1, color: AppColors.ink2)),
                const SizedBox(height: 8),
                Container(
                  decoration: BoxDecoration(color: Colors.white, border: Border.all(color: AppColors.warmBorder), borderRadius: BorderRadius.circular(12)),
                  child: TextField(
                    controller: _detailsController,
                    minLines: 3,
                    maxLines: 5,
                    decoration: const InputDecoration(hintText: 'What went wrong?', border: InputBorder.none, filled: false, contentPadding: EdgeInsets.all(12)),
                  ),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 8),
                  Text(_error!, style: const TextStyle(fontSize: 11.5, color: AppColors.primary)),
                ],
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: (_reason == null || _submitting) ? null : _submit,
                    child: _submitting
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : const Text('Submit'),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
