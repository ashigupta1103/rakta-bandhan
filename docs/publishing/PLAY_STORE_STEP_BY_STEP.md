# From this repo to Google Play, then the App Store

For the owner. Every step is in order; nothing here needs code changes. Decisions behind them: `docs/launch/LAUNCH_DECISIONS.md`. Form answers to paste: `store-listing.md`.

**Target: public on Play by the end of November 2026.** It works if the D-U-N-S is applied for **this week**. The public listing needs the organisation account, and Google files blood donation under *Medical* health features, which only organisation accounts may publish. The personal-account route is no faster and would likely be refused (step 0.1).

| By | What | Steps |
|---|---|---|
| **Thu 29 Oct** | Apply for D-U-N-S · buy raktabandhan.com, DNS to Cloudflare · AWS account, SES domain + production-access request · keystore · budget alert | 0.1, 0.4–0.7 |
| **Sat 31 Oct** | Backend deployed (indexes → rules/functions/hosting), TTL, backups, `config` switches · first release APK to 15–20 Rotary testers on Firebase App Distribution | 1.2–1.9, 0.2 |
| **1–14 Nov** | Two-phone tests (section P), fixes, rebuilds · doctor + lawyer sign-off · Grievance Officer name · screenshots + call video · testers register as the first donors and post 5–8 announcements | 2.1–2.8 |
| **~5–10 Nov** | D-U-N-S arrives via the Apple route (chase D&B India on day 6, or buy their 5-day D-U-N-SFile service) → organisation Play account (Google verifies the organisation, allow 2–5 days) | 0.2b |
| **18–20 Nov** | Create the app, all App content forms, internal testing upload, then **send production for review** | 3.1–3.6 |
| **20–27 Nov** | Google's review (new organisation accounts: allow up to 7 days) · fix anything they ask for | — |
| **End of Nov** | Approved → the club announces · Launch-day steps · watch Crashlytics and costs every 2 days | 3.7, launch day |
| **December** | iOS: Apple organisation account (same D-U-N-S), Codemagic → TestFlight → App Store | iOS section |

If the D-U-N-S slips past about 15 Nov, the public date moves with it. Testers keep using the App Distribution build in the meantime, so the club loses nothing.
---

## Day 0: start the slow things (today)

**Before anything: fill `docs/launch/ACCOUNT_APPLICATION_KIT.md`**. It holds the trust's exact name, address and phone, the documents to scan, and every form field pre-filled.

**0.1 D-U-N-S, free (the critical path for Play and Apple).** Go through **Apple's D-U-N-S lookup** (developer.apple.com/enroll/duns-lookup, with a free Apple ID). D&B India assigns Apple Developer requests free within about **5 business days**; the same number works for Google Play. Step by step: `docs/launch/ACCOUNT_APPLICATION_KIT.md` §3.

**Why not a personal Play account?** It's $25 and needs only an ID, but:
1. Play requires an organisation account for Medical health apps, and the health declaration form files blood donation under Medical. Declaring "no health features" to get around it would itself break policy.
2. New personal accounts must run a closed test with **12 testers for 14 days**, then wait about a week for production review. That's about 3 weeks, roughly the D-U-N-S wait anyway.
3. Apple also expects healthcare apps to come from an organisation (guideline 5.1.1(ix)).
So the account to open is the **organisation account, the day the D-U-N-S arrives**. A personal account is worth it only for Play's *internal testing* track (no review). Step 0.2 does the same job for free.

**0.2 Testers on real phones today, free: Firebase App Distribution.** Firebase console → App Distribution → Get started → Testers & groups: add 15–20 Rotary members (their Gmail addresses). After step 1.9, upload the release **APK** there. Testers get an email, install it, and get updates automatically. Use this for the two-phone tests and club seeding until the Play internal track exists.

**0.2b Google Play organisation account ($25, once), as soon as the D-U-N-S arrives:** play.google.com/console → Organisation → the D-U-N-S, the trust's name and address, `raktabandhan2026@gmail.com` (later support@raktabandhan.com) as the developer email. Add a second owner. Organisation accounts skip the 12-tester rule and can go straight to production.

**0.3 Version control.** This folder has **no `.git`**. Before any release, copy these changes into the project's git repository (branch `feat/prelaunch`, base `master`) and commit them, so every release can be tagged and rolled back.

**0.4 Domain `raktabandhan.com` on GoDaddy.** Turn on 2-step on the GoDaddy account. Then add the domain to Cloudflare (free plan) and change the GoDaddy nameservers to the two Cloudflare ones. Registration stays at GoDaddy, DNS moves to Cloudflare. That gives you:
- **Email Routing** (free): `support@`, `privacy@`, `grievance@raktabandhan.com` → `raktabandhan2026@gmail.com` and one more member.
- one place for the email records in 0.5.

**0.5 Email sign-in codes with Amazon SES.** Follow `docs/launch/SIGN_IN_AND_PHONE_VERIFICATION.md` §1, "Setting up Amazon SES on raktabandhan.com": verify the domain, request production access (24–48 h), create SMTP credentials and set the `SMTP_URL` secret. `MAIL_FROM` is already `no-reply@raktabandhan.com`.

**0.6 Budget alerts.** Google Cloud console → Billing → Budgets & alerts → Rs 3,000/month, alerts at 50/90/100% to 2 emails. Cloudflare → Notifications → usage alert. Calendar alarm: **move the free trial to a paid account before 25 Jan 2027** (Billing → Upgrade; nothing is lost).

**0.7 Upload keystore** (once, keep forever). In PowerShell:
```
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkey -v -keystore "$HOME\rakta-keys\rakta-upload.jks" -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```
Create `android\key.properties` (it is git-ignored):
```
storePassword=<the store password>
keyPassword=<the key password>
keyAlias=upload
storeFile=C:\\Users\\<you>\\rakta-keys\\rakta-upload.jks
```
Save both passwords in a password manager. Keep **two copies of the `.jks` off this PC** (pen drive + cloud). Print its fingerprints for later:
```
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -list -v -keystore "$HOME\rakta-keys\rakta-upload.jks" -alias upload
```

**0.8 Android SDK Command-line Tools:** Android Studio → SDK Manager → SDK Tools → tick *Android SDK Command-line Tools* → Apply, then `flutter doctor --android-licenses`. That makes the bundle ≈ 35 MB instead of ≈ 87 MB.

**0.9 Answer the club-only questions** at the bottom of `LAUNCH_DECISIONS.md` (contact email, Grievance Officer, operator, inbox people, doctor and lawyer sign-off).

## Day 1: backend live, first real build

**1.1 Legal details.** Contact email (raktabandhan2026@gmail.com) and Grievance Officer (Adarsh Betala) are set in `lib/legal/legal_config.dart`. When a lawyer approves the text, set `kLegalApproved = true` and re-run `python tool/export_legal_html.py`.

**1.2 Run every check** (Git Bash, repo root):
```
flutter pub get && flutter analyze && flutter test
cd functions && npm ci && npm test && cd ..
cd backend/rules-test && npm ci && npm test && cd ../..     # needs Java 21: export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"
# On this PC port 8080 is taken by an Oracle service: stop it, or run the emulators on another Firestore port.
python tool/export_legal_html.py && python tool/make_share_page.py
cd admin/frontend && npm ci && npm run build && cd ../..
```

**1.3 Deploy the backend**, indexes first:
```
firebase deploy --project rakta-bandhan-india --only firestore:indexes
# wait until Firestore → Indexes shows every index Enabled (three are new on `requests`)
firebase deploy --project rakta-bandhan-india --only firestore:rules,functions,hosting:admin
cd website && npm ci && npm run deploy && cd ..   # raktabandhan.com, on Cloudflare
```
Accept the Artifact Registry clean-up policy if asked. The new rules require the new app build: older test APKs can no longer raise requests, so uninstall them from test phones. This adds one scheduled function, `resolveStuckMatches` (hourly).

**1.4 Switches in Firestore** (console → Firestore → `config` collection):
- `config/app`: `min_build` (number) = `1`, `store_url` (string) = `https://play.google.com/store/apps/details?id=com.raktabandhan.app`
- `config/features`: `server_jobs` = `true`, `phone_required` = `false`. Set `email_verified_required` = `true` in step 2.3, after the code sign-in works on two phones.

**1.5 Automatic deletion (TTL)**. Run once (Cloud Shell or gcloud on this PC):
```
for g in requests messages calls caller_candidates callee_candidates; do
  gcloud firestore fields ttls update purge_at --collection-group=$g --enable-ttl --project=rakta-bandhan-india
done
```

**1.6 Backups:**
```
gcloud firestore databases update --database="(default)" --enable-pitr --project=rakta-bandhan-india
gcloud firestore backups schedules create --database="(default)" --recurrence=daily --retention=7d --project=rakta-bandhan-india
```
Once, restore a backup into a scratch database to prove it works.

**1.7 One-time clean-up of old documents:** strips real names from old community posts and trims public donor names to the first name. It needs Admin credentials, like the other scripts in `functions/scripts/`.
```
cd functions
node scripts/strip-names.mjs --project rakta-bandhan-india --yes-live           # dry run: prints what would change
node scripts/strip-names.mjs --project rakta-bandhan-india --yes-live --apply   # does it
```

**1.8 Keys:**
- **Google Maps:** Google Cloud → APIs → enable *Maps SDK for Android* → Credentials → Create API key → restrict to Android apps `com.raktabandhan.app` + the upload SHA-1 (0.7; add the Play signing SHA-1 after step 3.4) → restrict to Maps SDK. Put `MAPS_API_KEY=<key>` in `android/local.properties`.
- **LocationIQ:** free account → access token → daily limit 5,000. Pass it at build time (below).
- **Firebase Android key:** Credentials → the auto-created Android key → restrict to the package + SHA-1s. Restrict the web key to your two hosting domains.

**1.9 Build the release** (bump `version:` in `pubspec.yaml` *and* `kBuildNumber` in `lib/app_info.dart` for every upload):
```
flutter build appbundle --release --dart-define=EMAIL_CODE_LIVE=true --dart-define=GOOGLE_MAPS=true --dart-define=LOCATIONIQ_KEY=<key>
```
Never add `SHOW_ERRORS`. Output: `build/app/outputs/bundle/release/app-release.aab`. For phone testing before Play is ready, build the same command with `apk` instead of `appbundle` and install it directly.

## Day 2–3: prove it on real phones

**2.1 Two-phone test** (install via Firebase App Distribution, step 0.2). Use section P of `PRODUCTION_READINESS.html` (28 steps) on two phones with two accounts. Use at least one Xiaomi/Redmi/Realme/Vivo, and one call across Jio and Airtel data. Write down every failure with a screenshot.

**2.2 Crashlytics:** Firebase console → Crashlytics → open it once. Crashes from release builds appear within minutes.

**2.3** When code sign-in works on both phones: `config/features.email_verified_required = true`.

**2.4 Review accounts:** two review emails in `REVIEW_EMAILS` (functions env) and a 6-digit `REVIEW_CODE` secret, redeploy functions, run `functions/scripts/seed-review-accounts.mjs` against the live project, and check both sign in on the release build (donor = available O+ in Chennai).

**2.5 Screenshots:** 6–8 phone screenshots from an emulator filled with **made-up people and a made-up hospital** (shot list in store-listing.md). The icon and feature graphic are ready in `docs/publishing/store-assets/`.

**2.6 Video for the foreground-service declaration:** screen-record an incoming in-app call on a locked phone with the app closed (30–60 s). Upload it unlisted to YouTube.

**2.7 Clean the data** right before the public release: delete test requests, donors, posts and reports in Firestore (keep `admins` and `config`), test sign-in users in Authentication (keep the admins), and test photos in the R2 bucket `bloodbank`. Then re-seed the two review accounts.

**2.8 Seed the launch:** the club posts 5–8 real announcements/stories, and 200+ Rotary members register as donors in Chennai before any public announcement.

## Play Console (the day the organisation account opens)

**3.1 Create app:** name *Rakta Bandhan*, default language English (India), App, Free.

**3.2 App content** (left menu → Policy → App content). Answers are in `store-listing.md`:
- Privacy policy URL · App access (review code text) · Ads: **No** · Content rating questionnaire · Target audience **18+** · News app: No · **Data safety** (table in store-listing.md, including Crashlytics) · Government app: No · Financial features: none · **Health apps**: blood and organ donation · **Foreground service**: Phone call, paste the video link · Account deletion URL `…/legal/delete-account.html` · Advertising ID: **No**.

**3.3 Store listing:** short and full description (store-listing.md), 512 icon, 1024×500 feature graphic, screenshots, category **Medical**, contact email (support@), website (the share page).

**3.4 Internal testing:** Testing → Internal testing → Create release → upload the `.aab` → release notes → add tester emails → roll out → install from the opt-in link on 2 phones and repeat the core flow. Then copy, from **Setup → App integrity**, the **app-signing SHA-1 and SHA-256**:
- add both to Firebase → Project settings → your Android app → SHA fingerprints;
- add the SHA-1 to the Maps and Android key restrictions (1.8).

**3.5 App Check:** Firebase → App Check → Android app → Play Integrity (uses the SHA-256 from 3.4). Watch the metrics for a week, then enforce Firestore, then Functions (`ENFORCE_APP_CHECK=true` in functions env + redeploy). Request the Play Integrity quota increase a week before launch if you expect more than 10,000 checks a day.

**3.6 Production:** Production → Countries: India → Create release → add the same bundle from the library → release notes (mention support@) → **100% for this first release** → Send for review. Nobody has the app yet and the club announces it on one day, so a staged percentage would only lock out the people the announcement brings. The App Distribution testers have already been the small first group.

**3.7 After approval:** announce. Watch Crashlytics and Play vitals daily for the first week. **Every later update** goes out as a staged rollout: 20% → 50% → 100%, 24–48 h apart. Halt it if more than 1% of users crash.

## Launch day

- Cloudflare Workers can stay on the **free plan** at 5,000 monthly users (≈ 25–30k requests a day of the 100k limit). Check Workers → Metrics weekly; switch to Workers Paid ($5) only if daily requests pass ≈ 70k.
- SES production access confirmed (SES → Account dashboard shows "Production").
- **Rotate the TURN key:** Cloudflare → Realtime → TURN → new key → `cd edge && npx wrangler secret put TURN_KEY_ID` and `TURN_API_TOKEN` → delete the old key.
- **Alerts:** Cloud Monitoring → Alerting → policy on Cloud Functions executions with status ≠ ok (> 5 in 10 min) → email 2 people. UptimeRobot (free) on `https://rakta-bandhan-edge.raktabandhan.workers.dev/health` and the hosting URL.
- The inbox people from `docs/launch/OPERATIONS.md` start their 9 am / 6 pm checks. Admins register in the app with their admin email so they receive critical-request alerts.

## Every later release

1. Bump `version:` (`+N`) in `pubspec.yaml` **and** `kBuildNumber` in `lib/app_info.dart`.
2. All checks in 1.2.
3. Deploy rules/indexes/functions **before** the app if the new app needs them. If old app versions can't work with the change, raise `config/app.min_build` after the new version is live.
4. Data handling changed? Update `lib/legal/legal_documents.dart`, `ios/Runner/PrivacyInfo.xcprivacy` and `store-listing.md` together, then `python tool/export_legal_html.py` and redeploy hosting.
5. Staged rollout again.

---

## Then iOS (the week after Android)

1. **Apple Developer organisation account** ($99/year; apply for the nonprofit fee waiver) with the same D-U-N-S. Enrolment can take a few days.
2. developer.apple.com → Identifiers → App ID `com.raktabandhan.app` with the **Push Notifications** and **Time Sensitive Notifications** capabilities. Both are declared in `ios/Runner/Runner.entitlements`, and signing fails if the App ID lacks them. Keys → create an **APNs key** (.p8) → upload it in Firebase → Project settings → Cloud Messaging → Apple app.
3. `flutterfire configure --project=rakta-bandhan-india --platforms=android,ios,web` (registers the iOS app and writes its config).
4. No Mac: **Codemagic** (free tier) → connect the git repo → iOS workflow → automatic signing with an App Store Connect API key → build with the same `--dart-define`s → publish to **TestFlight**. Test on 2 iPhones.
5. App Store Connect → App Privacy (store-listing.md, matches `PrivacyInfo.xcprivacy`), age rating 12+, privacy and support URLs, review notes with the review code.
6. Already done in the iOS project: iPhone-only (no iPad screenshots needed), portrait only, push + time-sensitive entitlements, the urgent ring `urgent_alert.wav` bundled (urgent pushes play it), and fonts bundled. Test haptics, the notch/home-bar spacing and the urgent ring on 2 real iPhones via TestFlight.
7. Known iOS gap: calls show as a time-sensitive notification, not a ringing call screen, until CallKit + PushKit are added (planned). The review notes already say so; don't add the `voip` background mode before that work.
