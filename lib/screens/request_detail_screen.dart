import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../services/backend.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';
import '../widgets/blood_group_droplet.dart';
import '../widgets/health_declaration_sheet.dart';
import '../widgets/meeting_safely_sheet.dart';
import '../widgets/place_link.dart';
import '../widgets/loading_button.dart';
import 'accept_result_screen.dart';
import '../widgets/rb_icon.dart';

String _timeAgo(DateTime time) {
  final diff = DateTime.now().difference(time);
  if (diff.inMinutes < 1) return 'just now';
  if (diff.inMinutes < 60) return '${diff.inMinutes} min ago';
  if (diff.inHours < 24) return '${diff.inHours} hour(s) ago';
  return '${diff.inDays} day(s) ago';
}

/// Request details + Accept. The "single active match" rule the prototype
/// enforces (blocked/claimed outcomes) isn't implemented in backend.dart —
/// it's checked here with a plain read query against the existing
/// `requests` collection, not a new backend capability.
class RequestDetailScreen extends StatefulWidget {
  final String requestId;

  const RequestDetailScreen({super.key, required this.requestId});

  @override
  State<RequestDetailScreen> createState() => _RequestDetailScreenState();
}

class _RequestDetailScreenState extends State<RequestDetailScreen> {
  Position? _position;
  bool _isAccepting = false;
  Stream<Map<String, dynamic>?> get _doc => Backend.instance.requestStream(widget.requestId);

  @override
  void initState() {
    super.initState();
    // Distance only when we truly know where the donor is.
    Backend.instance.preciseLocation().then((p) {
      if (mounted) setState(() => _position = p);
    });
    _loadReported();
  }

  Future<String?> _findExistingActiveMatch() async {
    final myUid = Backend.instance.currentUser?.uid;
    final snap = await FirebaseFirestore.instance
        .collection('requests')
        .where('matched_donor_id', isEqualTo: myUid)
        .where('status', isEqualTo: 'matched')
        .get();
    final other = snap.docs.where((d) => d.id != widget.requestId);
    return other.isEmpty ? null : other.first.id;
  }

  static const _reportReasons = ['Fake request', 'Asks for money', 'Duplicate', 'Wrong blood group', 'Something else'];
  static const _reportedKey = 'reported_requests';
  bool _reported = false;

  Future<void> _loadReported() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final reported = prefs.getStringList(_reportedKey) ?? const [];
      if (mounted && reported.contains(widget.requestId)) setState(() => _reported = true);
    } catch (_) {}
  }

  /// One report per person per request is enough; the button stays off
  /// afterwards on this phone.
  Future<void> _report() async {
    final reason = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (sheet) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 4),
              child: Text('Why are you reporting this request?', style: AppTextStyles.display(fontSize: 19, color: AppColors.ink)),
            ),
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 0, 20, 8),
              child: Text('Our team reviews every report. The requester isn’t told who reported it.', style: TextStyle(fontSize: 13, color: AppColors.ink2)),
            ),
            for (final r in _reportReasons)
              ListTile(title: Text(r, style: const TextStyle(fontSize: 14.5)), trailing: const RbIcon(RbGlyph.chevron, size: 16, color: AppColors.chevronMuted), onTap: () => Navigator.pop(sheet, r)),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
    if (reason == null || !mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    try {
      await Backend.instance.reportRequest(widget.requestId, reason: reason);
      setState(() => _reported = true);
      messenger.showSnackBar(const SnackBar(content: Text('Thanks — our team will review this request.')));
      final prefs = await SharedPreferences.getInstance();
      await prefs.setStringList(_reportedKey, [...?prefs.getStringList(_reportedKey), widget.requestId]);
    } catch (_) {
      if (!_reported) messenger.showSnackBar(const SnackBar(content: Text('Could not send the report. Please try again.')));
    }
  }

  Future<void> _handleAccept(String place) async {
    setState(() => _isAccepting = true);
    final activeMatchId = await _findExistingActiveMatch();
    if (activeMatchId != null) {
      if (!mounted) return;
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => AcceptResultScreen(outcome: AcceptOutcome.blocked, activeRequestId: activeMatchId),
        ),
      );
      setState(() => _isAccepting = false);
      return;
    }
    if (!mounted) return;
    final willGo = await HealthDeclarationSheet.show(
      context,
      title: 'Can you reach $place in the next few hours?',
      confirmLabel: 'Yes, I will go',
    );
    if (!willGo || !mounted) {
      if (mounted) setState(() => _isAccepting = false);
      return;
    }
    Backend.instance.recordHealthDeclaration().catchError((_) {});

    try {
      await Backend.instance.acceptRequest(widget.requestId);
      if (!mounted) return;
      HapticFeedback.mediumImpact();
      Navigator.push(
        context,
        MaterialPageRoute(builder: (context) => AcceptResultScreen(outcome: AcceptOutcome.success, activeRequestId: widget.requestId)),
      );
      MeetingSafelySheet.showOnce(context);
    } on RequestAlreadyClaimedException {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      Navigator.push(context, MaterialPageRoute(builder: (context) => const AcceptResultScreen(outcome: AcceptOutcome.claimed)));
    } on DonorOnCooldownException catch (e) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } on DonorAlreadyMatchedException catch (e) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } catch (e) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(Backend.actionError(e, 'Could not accept. Please try again.'))));
    } finally {
      if (mounted) setState(() => _isAccepting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.warmPageBackground,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          tooltip: 'Back',
          icon: const RbIcon(RbGlyph.back, color: AppColors.textPrimaryWarm),
          onPressed: () => Navigator.pop(context),
        ),
        title: const Text('Request details', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: AppColors.textPrimaryWarm)),
        centerTitle: true,
      ),
      body: SafeArea(
        child: StreamBuilder<Map<String, dynamic>?>(
          stream: _doc,
          builder: (context, snapshot) {
            if (snapshot.hasError) {
              return const Center(child: Text('Couldn’t load this request. Check your connection and try again.', textAlign: TextAlign.center, style: TextStyle(color: AppColors.textSecondary)));
            }
            if (snapshot.connectionState == ConnectionState.waiting) {
              return const Center(child: CircularProgressIndicator(strokeWidth: 2));
            }
            final data = snapshot.data;
            if (data == null) {
              return const Center(child: Text('Request not found.', style: TextStyle(color: AppColors.textSecondary)));
            }
            Backend.instance.expireIfStale(widget.requestId, data);
            final status = data['status'] as String? ?? 'open';
            final bloodGroup = data['blood_group'] as String? ?? '';
            final urgency = data['urgency'] as String? ?? 'normal';
            final units = data['units_needed'] ?? 1;
            final location = Backend.shortPlace(data['location_label'] as String?, fallback: 'Blood request');
            final createdAt = (data['created_at'] as Timestamp?)?.toDate();
            final lat = (data['lat'] as num?)?.toDouble();
            final lng = (data['lng'] as num?)?.toDouble();
            final distance = (_position != null && lat != null && lng != null)
                ? '${distanceKm(_position!.latitude, _position!.longitude, lat, lng).toStringAsFixed(1)} km away'
                : '—';

            final isMine = data['requester_uid'] == Backend.instance.currentUser?.uid;

            if (status != 'open') {
              return Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: Center(
                  child: Text(
                    requestOutcomeNote(data, forRequester: isMine) ?? switch (status) {
                      'matched' => 'This request has already been matched with a donor.',
                      'fulfilled' => 'This request has already been fulfilled. Thank you to everyone who helped.',
                      'cancelled' => 'This request was cancelled by the requester.',
                      'expired' => 'This request has expired.',
                      _ => 'This request is no longer open.',
                    },
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 14, color: AppColors.textSecondary),
                  ),
                ),
              );
            }

            return FutureBuilder<String?>(
              future: _findExistingActiveMatch(),
              builder: (context, matchSnap) {
                final blocked = matchSnap.data != null;
                return Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Container(
                        padding: const EdgeInsets.all(17),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          border: Border.all(color: AppColors.cardBorderWarm),
                          borderRadius: BorderRadius.circular(18),
                          boxShadow: [BoxShadow(color: AppColors.shadowCard, blurRadius: 14, offset: const Offset(0, 4))],
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.center,
                              children: [
                                BloodGroupDroplet(label: bloodGroup, size: 44, filled: true, color: AppColors.primary, textColor: AppColors.onEmber, fontSize: 15, serif: true),
                                const SizedBox(width: 10),
                                if (urgency != 'normal')
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                                    decoration: BoxDecoration(color: AppColors.gradientHeroEnd, borderRadius: BorderRadius.circular(9)),
                                    child: Text(
                                      urgency == 'critical' ? 'Critical' : 'Urgent',
                                      style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.whiteTextOnPrimary),
                                    ),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 16),
                            PlaceLink(label: location, lat: (data['lat'] as num?)?.toDouble(), lng: (data['lng'] as num?)?.toDouble(), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.textPrimaryWarm)),
                            const SizedBox(height: 10),
                            Wrap(
                              spacing: 14,
                              runSpacing: 6,
                              children: [
                                _metaChip(RbGlyph.pin, distance),
                                _metaChip(RbGlyph.hourglass, '$units ${units == 1 ? 'unit' : 'units'}'),
                                _metaChip(RbGlyph.clock, createdAt == null ? '—' : _timeAgo(createdAt)),
                              ],
                            ),
                          ],
                        ),
                      ),
                      if (blocked) ...[
                        const SizedBox(height: 16),
                        Container(
                          padding: const EdgeInsets.all(13),
                          decoration: BoxDecoration(color: AppColors.warmAmberBg, borderRadius: BorderRadius.circular(14)),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const RbIcon(RbGlyph.alert, size: 16, color: AppColors.warmAmberText),
                              const SizedBox(width: 9),
                              const Expanded(
                                child: Text(
                                  'You already have an active match — finish or cancel it before accepting another request.',
                                  style: TextStyle(fontSize: 12.5, color: Color(0xFF7A4A08), height: 1.4),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                      if (!isMine) ...[
                        const SizedBox(height: 18),
                        LoadingButton(
                          label: 'Accept & help',
                          isLoading: _isAccepting,
                          onPressed: blocked ? null : () => _handleAccept(Backend.shortPlace(data['location_label'] as String?, fallback: 'the hospital')),
                        ),
                        const SizedBox(height: 6),
                        Center(
                          child: TextButton.icon(
                            style: TextButton.styleFrom(foregroundColor: AppColors.textSecondary),
                            onPressed: _reported ? null : _report,
                            icon: const RbIcon(RbGlyph.flag, size: 15),
                            label: Text(_reported ? 'Reported' : 'Report this request', style: const TextStyle(fontSize: 13)),
                          ),
                        ),
                      ],
                    ],
                  ),
                );
              },
            );
          },
        ),
      ),
    );
  }

  Widget _metaChip(RbGlyph icon, String text) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        RbIcon(icon, size: 13, color: AppColors.textSecondary),
        const SizedBox(width: 5),
        Text(text, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
      ],
    );
  }
}
