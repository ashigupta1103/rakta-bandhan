import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'backend.dart';
import 'call_service.dart';

@immutable
class UrgentAlert {
  final String requestId;
  final String bloodGroup;
  final int units;
  final String urgency;
  final String locationLabel;
  final double distanceKm;

  const UrgentAlert({
    required this.requestId,
    required this.bloodGroup,
    required this.units,
    required this.urgency,
    required this.locationLabel,
    required this.distanceKm,
  });
}

/// The opt-in "ring me for urgent requests" alert — the ride-hailing style
/// full-screen ping with sound, for donors who want it.
///
/// Fires only when every one of these holds, so it stays rare and worth
/// answering:
/// - the donor opted in (`donors/{uid}.urgent_alerts`), hasn't set request
///   alerts to off, is available, not banned, and not already matched on
///   another request;
/// - the request is `urgent` or `critical`, blood-compatible, not their
///   own, within that urgency's [alertRadiusKm] (25 km urgent, 40 km
///   critical), raised in the last [freshFor];
/// - this device hasn't already alerted for that request.
///
/// While the app is open this is a live Firestore listener over nearby
/// open requests. When the app is in the background or closed, the
/// `onRequestCreated` Cloud Function (functions/src/index.ts) applies the
/// same filter server-side and pushes to the token PushService saves.
class UrgentAlertService {
  UrgentAlertService._();
  static final UrgentAlertService instance = UrgentAlertService._();

  static const freshFor = Duration(minutes: 20);
  static const _seenKey = 'rb_urgent_alert_seen_ids';

  Stream<UrgentAlert> watch() {
    final controller = StreamController<UrgentAlert>();
    Map<String, dynamic>? donor;
    final seen = <String>{};
    StreamSubscription<dynamic>? donorSub;
    StreamSubscription<dynamic>? requestSub;
    List<QueryDocumentSnapshot<Map<String, dynamic>>>? lastRequests;
    String? watchingArea;

    Future<void> remember(String id) async {
      seen.add(id);
      try {
        final prefs = await SharedPreferences.getInstance();
        final list = seen.toList();
        await prefs.setStringList(_seenKey, list.length > 100 ? list.sublist(list.length - 100) : list);
      } catch (_) {}
    }

    // Evaluates the whole open-request set every time (the seen-set makes
    // it idempotent), so requests that arrived before the donor profile
    // loaded aren't lost.
    void evaluate(List<QueryDocumentSnapshot<Map<String, dynamic>>> docs) {
      lastRequests = docs;
      final me = donor;
      if (me == null) return;
      final optedIn = me['urgent_alerts'] == true && me['request_alerts'] != 'off';
      final eligible = me['is_available'] == true &&
          me['is_banned'] != true &&
          me['active_request_id'] == null &&
          !Backend.onCooldown(me);
      if (!optedIn || !eligible || CallService.instance.active != null) return;

      final myGroup = me['blood_group'] as String?;
      final myLat = (me['lat'] as num?)?.toDouble();
      final myLng = (me['lng'] as num?)?.toDouble();
      if (myGroup == null || myLat == null || myLng == null) return;
      final canGiveTo = Backend.instance.compatibleRecipientGroups(myGroup);
      final myUid = Backend.instance.currentUser?.uid;

      for (final doc in docs) {
        final data = doc.data();
        if (seen.contains(doc.id)) continue;
        if (data['requester_uid'] == myUid) continue;
        final urgency = data['urgency'] as String? ?? 'normal';
        if (urgency != 'urgent' && urgency != 'critical') continue;
        if (!canGiveTo.contains(data['blood_group'])) continue;
        final created = (data['created_at'] as Timestamp?)?.toDate();
        if (created != null && DateTime.now().difference(created) > freshFor) continue;
        final lat = (data['lat'] as num?)?.toDouble();
        final lng = (data['lng'] as num?)?.toDouble();
        if (lat == null || lng == null) continue;
        final km = distanceKm(myLat, myLng, lat, lng);
        if (km > alertRadiusKm(urgency)) continue;

        remember(doc.id);
        controller.add(UrgentAlert(
          requestId: doc.id,
          bloodGroup: data['blood_group'] as String? ?? '',
          units: (data['units_needed'] as num?)?.toInt() ?? 1,
          urgency: urgency,
          locationLabel: data['location_label'] as String? ?? '',
          distanceKm: km,
        ));
      }
    }

    controller.onListen = () async {
      try {
        final prefs = await SharedPreferences.getInstance();
        seen.addAll(prefs.getStringList(_seenKey) ?? const []);
      } catch (_) {}
      donorSub = Backend.instance.myDonorDocStream().listen((s) {
        donor = s.data();
        // Watch only requests around the donor's registered area; re-aim
        // the listener if they move it.
        final lat = (donor?['lat'] as num?)?.toDouble();
        final lng = (donor?['lng'] as num?)?.toDouble();
        final area = lat == null || lng == null ? null : '$lat,$lng';
        if (area != null && area != watchingArea) {
          watchingArea = area;
          requestSub?.cancel();
          requestSub = Backend.instance
              .openRequestsNearStream(lat!, lng!, radiusKm: kMaxAlertRadiusKm)
              .listen(evaluate, onError: (_) {});
        }
        final last = lastRequests;
        if (last != null) evaluate(last);
      }, onError: (_) {});
    };
    controller.onCancel = () async {
      await donorSub?.cancel();
      await requestSub?.cancel();
    };
    return controller.stream;
  }

  /// Settings › Request alerts: which request pushes this donor gets —
  /// 'all' (the default when unset), 'urgent' (urgent and critical only) or
  /// 'off'. The push functions read `donors/{uid}.request_alerts`.
  static const requestAlertChoices = ['all', 'urgent', 'off'];

  Future<void> setRequestAlerts(String choice) {
    assert(requestAlertChoices.contains(choice));
    return FirebaseFirestore.instance.collection('donors').doc(Backend.instance.currentUser!.uid).update({'request_alerts': choice});
  }
}
