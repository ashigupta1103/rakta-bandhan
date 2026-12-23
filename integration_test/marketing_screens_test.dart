// Screenshots for the website and the store listings: the real app on an
// Android emulator, with made-up people and no hospital's name. Run it like
// the other on-device tests (see support.dart):
//
//   bash tool/e2e_screenshots.sh build/marketing integration_test/marketing_screens_test.dart
//
// Then `python tool/make_website_assets.py` resizes them for the site.

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

import 'package:rakta_bandhan/main.dart' as app;
import 'package:rakta_bandhan/services/backend.dart' show encodeGeohash;
import 'package:rakta_bandhan/widgets/health_declaration_sheet.dart' show healthDeclarationItems;

import 'support.dart';

const _reqId = 'shots_request';
const _requester = 'shots_requester';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('marketing screenshots', (t) async {
    await app.main();
    final now = DateTime.now();
    await signUpAndRegister(t, email: 'shots-${now.millisecondsSinceEpoch}@example.com', name: 'Karthik R', bloodGroup: 'O+');
    final me = FirebaseAuth.instance.currentUser!.uid;

    for (final (i, (name, group, lat, lng, area)) in const [
      ('Arjun', 'B+', 13.0700, 80.2600, 'Egmore, Chennai'),
      ('Meera', 'O-', 13.0500, 80.2500, 'Nungambakkam, Chennai'),
      ('Ravi', 'A+', 13.0900, 80.2800, 'Park Town, Chennai'),
      ('Fathima', 'AB+', 13.0790, 80.2430, 'Kilpauk, Chennai'),
      ('Joseph', 'O+', 13.0610, 80.2790, 'Chepauk, Chennai'),
    ].indexed) {
      await fsSet('donors_public/shots_donor_$i', {
        'name': name,
        'blood_group': group,
        'lat': lat,
        'lng': lng,
        'geohash': encodeGeohash(lat, lng, precision: 6),
        'area': area,
        'is_available': true,
        'is_verified': i != 1,
        'updated_at': now,
      });
    }

    // 1. The requester's side: raise a request, then the search.
    await tapWhenReady(t, find.text('Request'));
    await tapWhenReady(t, find.text('Need blood yourself?'));
    await waitFor(t, find.text('Who needs blood?'), why: 'new request form');
    await tapWhenReady(t, find.text('A+'));
    await tapWhenReady(t, find.text('Urgent'));
    final submit = find.widgetWithText(ElevatedButton, 'Alert nearby donors');
    final ready = DateTime.now().add(const Duration(seconds: 40));
    while (DateTime.now().isBefore(ready) && (submit.evaluate().isEmpty || t.widget<ElevatedButton>(submit).onPressed == null)) {
      await t.pump(const Duration(milliseconds: 300));
    }
    await snap(t, 'm1_new_request');
    await tapWhenReady(t, submit);
    await waitFor(t, find.text('Keep waiting in background'), why: 'matching screen', timeout: const Duration(seconds: 60));
    await snap(t, 'm2_matching');
    final mine = (await fsList('requests')).firstWhere((d) => fsString(d, 'requester_uid') == me);
    final myReq = 'requests/${(mine['name'] as String).split('/').last}';
    await fsUpdate(myReq, {
      'status': 'matched',
      'matched_donor_id': 'shots_donor_2',
      'matched_donor_name': 'Ravi',
      'matched_donor_username': 'ravi_t',
      'matched_at': DateTime.now(),
    });
    await waitFor(t, find.text('Track request'), why: 'donor found', timeout: const Duration(seconds: 60));
    await tapWhenReady(t, find.text('Got it'));
    await snap(t, 'm3_donor_found');
    await popToRoot(t);
    await fsUpdate(myReq, {'status': 'cancelled'});

    // 2. The donor's side: someone nearby needs A+, an O+ donor can give.
    await fsSet('requests/$_reqId', {
      'requester_uid': _requester,
      'requester_name': 'Lakshmi',
      'blood_group': 'A+',
      'units_needed': 1,
      'urgency': 'urgent',
      'location_label': 'Hospital blood bank, Egmore, Chennai, 600008, India',
      'geohash': encodeGeohash(hospital.lat, hospital.lng),
      'lat': hospital.lat,
      'lng': hospital.lng,
      'status': 'open',
      'created_at': DateTime.now(),
      'expires_at': DateTime.now().add(const Duration(hours: 6)),
    });
    await tapWhenReady(t, find.text('Request'));
    await tapWhenReady(t, find.text('Near you'));
    await waitFor(t, find.text('See request & help'), why: 'nearby request card');
    await snap(t, 'm4_near_you');
    await tapWhenReady(t, find.text('See request & help'));
    await tapWhenReady(t, find.text('Accept & help'));
    for (final item in healthDeclarationItems) {
      await tapWhenReady(t, find.text(item));
    }
    await snap(t, 'm5_health_check');
    await tapWhenReady(t, find.text('Yes, I will go'));
    await waitFor(t, find.text('View contact details'), why: 'accept success');
    await snap(t, 'm6_accepted');
    await tapWhenReady(t, find.text('View contact details'));
    await waitFor(t, find.text('Message'), why: 'match contact screen');
    await snap(t, 'm7_connected');

    // 3. A short, ordinary conversation.
    final t0 = DateTime.now().subtract(const Duration(minutes: 6));
    for (final (i, (sender, text)) in [
      (_requester, 'Thank you so much. We are at the blood bank, ground floor.'),
      (me, 'I am 10 minutes away. Leaving now.'),
      (_requester, 'I will wait near the entrance.'),
      (me, 'See you there.'),
    ].indexed) {
      await fsSet('requests/$_reqId/messages/shots_$i', {
        'sender_uid': sender,
        'kind': 'text',
        'text': text,
        'sent_at': t0.add(Duration(minutes: i)),
      });
    }
    await tapWhenReady(t, find.text('Message'));
    await pumpFor(t, const Duration(seconds: 3));
    await snap(t, 'm8_chat');
    await popOnce(t);

    // 4. Both confirm.
    await tapWhenReady(t, find.text('I’ve donated — confirm'));
    await tapWhenReady(t, find.text('Yes, I donated'));
    await waitFor(t, find.textContaining('Your confirmation is saved'), why: 'donor confirmation saved');
    await fsUpdate('requests/$_reqId', {'requester_confirmed_at': DateTime.now(), 'status': 'fulfilled', 'fulfilled_at': DateTime.now()});
    await waitFor(t, find.text('Done'), why: 'thank-you screen', timeout: const Duration(seconds: 60));
    await snap(t, 'm9_thank_you');
    await tapWhenReady(t, find.text('Done'));
    await popToRoot(t);
    await tapWhenReady(t, find.text('My Page'));
    await waitFor(t, find.textContaining('Paused during your recovery'), why: 'locked availability');
    await snap(t, 'm10_my_page');

    // 5. The donor map.
    await tapWhenReady(t, find.text('Find'));
    await pumpFor(t, const Duration(seconds: 10));
    await snap(t, 'm11_find_map');
  });
}
