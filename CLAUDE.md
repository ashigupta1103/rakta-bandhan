# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Rakta Bandhan — a Flutter blood-donation app (requester raises a request → compatible nearby donors are notified → one donor accepts → chat/call in app → both sides confirm the donation). A service project of Madras Cosmos Charitable Trust (Rotary Club of Madras Cosmos), targeting India. Android first, then iOS; also builds for Web. Launch targets: ~5,000 monthly users, 1 lakh registered by end of 2027, under Rs 3,000–4,000/month running cost (modelled ≈ Rs 500–1,400) (`docs/publishing/cost-estimate.md`) — check new reads, writes and vendors against that.

Deployable parts in this repo:
- `lib/` — the Flutter app (the main product).
- `backend/` — Firestore + Storage security rules, indexes, and `rules-test/` (emulator tests).
- `functions/` — Cloud Functions (TypeScript, Blaze, deployed): push notifications, call ringing, nearby-donor fan-out (with the per-person request limit), broadcasts, emailed sign-in codes, and housekeeping jobs (expiry, stuck matches, critical-request ops alerts, server-time corrections). Data invariants stay in the rules; functions notify and maintain.
- `admin/frontend/` — React 19 + Vite + Tailwind + shadcn admin dashboard, reads Firestore directly (Inbox: support, partnership and chat/post reports with replies; Content, incl. the testimonial review queue; Requests can confirm a donation; Settings flips the `config/features` switches), deployed to Firebase Hosting target `admin` (`admin/frontend/build`, the `.web.app` address), with static legal pages (`public/legal/`) and the share page (`public/app/`). raktabandhan.com is served by `website/`, not Firebase; the old Hosting target `web` was never deployed. `admin/backend/functions/` is an old, undeployed draft — the live functions are in `functions/`.

- `website/` — raktabandhan.com: a static Astro site (landing, `/need-blood`, blog, about, partner, support, legal) on Cloudflare Workers static assets, no Worker code. `src/lib/site.ts` holds `APP_IS_LIVE` (flip it the day the Play listing is public; every launch message follows) and the contact email. `src/lib/blood.ts` must match `bloodCompatibility` in the app (a test compares them). Articles are Markdown in `src/content/blog/`; health facts need an official source in `sources` and must say 120 days for women wherever they say 90. Legal pages read `admin/frontend/public/legal/*.html` at build time, so export those first. The CSP in `public/_headers` allows only the site's own scripts. Link previews, icons and app screens come from `tool/make_website_assets.py`.

`design/` (`v1_original/`, `v2_new/`, `v3_updated/`; the approved final is `v3_updated/Rakta Bandhan Redesign.dc.html`) holds design artifacts and a separate reference Flutter snapshot (`design/v2_new/flutter`, excluded from analysis) — not app source. `docs/` is split into `architecture/`, `handoff/`, `planning/`, `launch/`, `publishing/` and `specs/`; `releases/` holds old APKs. Launch state lives in `docs/launch/LAUNCH_DECISIONS.md` (an answer for every card in `PRODUCTION_READINESS.html`), `docs/publishing/PLAY_STORE_STEP_BY_STEP.md` (owner steps), `docs/launch/OPERATIONS.md` (moderation + incidents), `docs/launch/SIGN_IN_AND_PHONE_VERIFICATION.md` and `docs/launch/EDGE_CASE_ANALYSIS.md`.

## Commands

```bash
flutter pub get
flutter analyze                                   # lint (flutter_lints)
flutter test                                      # all widget tests
flutter test test/logout_confirmation_test.dart   # single file
flutter test --plain-name "substring of test name"
flutter run -d chrome        # or -d windows / an Android device
flutter build apk --release   # dev build: email + password with the simulated email check; EDGE_URL defaults to the live Worker (R2 photos + TURN calls)
flutter build appbundle --release --dart-define=EMAIL_CODE_LIVE=true --dart-define=GOOGLE_MAPS=true --dart-define=LOCATIONIQ_KEY=<key>   # the store build. Never SHOW_ERRORS

firebase deploy --only firestore:rules,firestore:indexes,storage,functions  # after editing backend/* or functions/ (owner deploys; indexes first)
cd backend/rules-test && npm test     # rules tests on the emulator (Java 21: JAVA_HOME = Android Studio's jbr; Firestore emulator port 8080 must be free)
bash tool/e2e_screenshots.sh build/e2e_donor integration_test/app_flow_test.dart   # real app on an Android emulator vs the Firebase emulators (also requester_flow_, account_flow_, engagement_flow_test.dart; see integration_test/support.dart)
cd functions && npm test              # functions unit tests;  npm run smoke  = emulator smoke test
flutter build appbundle --release --dart-define=GOOGLE_MAPS=true   # store build with native Google Maps
python tool/export_legal_html.py   # after editing lib/legal/* — regenerates the hosted privacy/terms/guidelines/delete-account pages
python tool/make_share_page.py     # share page + social preview image (admin/frontend/public/app/)
python tool/make_app_icons.py      # regenerate launcher icons from assets/branding (needs Pillow)
python tool/make_store_graphics.py <Newsreader.ttf> <Barlow-Medium.ttf>   # Play 512 icon + 1024x500 feature graphic → docs/publishing/store-assets/

cd admin/frontend && npm run dev | npm run build | npm run lint   # oxlint
cd website && npm run dev | npm test | npm run check | npm run deploy   # raktabandhan.com on Cloudflare
python tool/make_website_assets.py   # website icons, link previews (rerun after adding an article) and app screens
```

## Backend model (read before touching data code)

Project `rakta-bandhan-india` is on **Blaze** (free-trial credit until 25 Jan 2027) with the functions deployed. Data logic still runs client-side in `lib/services/backend.dart` inside Firestore transactions, with `backend/firestore.rules` enforcing every invariant; functions push, mint sign-in tokens and do server-side housekeeping. There is no demo or preview mode; `lib/services/features.dart` says what depends on an outside service. Cloudflare Workers provide R2 photos and TURN relay without a Firebase service-account key. Consequences:
- **Auth has two modes**, picked at build time by `kEmailCodeLive` (`--dart-define=EMAIL_CODE_LIVE=true`). *Store build:* passwordless, a 6-digit code emailed by `requestLoginCode` over the `SMTP_URL` secret (any SMTP provider; Amazon SES Mumbai, sender `no-reply@raktabandhan.com` in `functions/.env`), traded by `verifyLoginCode` for a custom token with the claim `login: email_otp` (`functions/src/login.ts`; `LoginCodeScreen`); `deleteMyAuthAccount` removes the Auth user server-side; `REVIEW_EMAILS` + `REVIEW_CODE` give store reviewers a fixed code. *Dev build (default):* email + password with a labelled simulated email check (`EmailVerifyScreen`, code `123456`); deletion re-asks the password. Either way `signedInDestination()` (`screens/entry_route.dart`) decides the next screen, and rules let a verified account create anything (`isVerifiedUser()`: the `login` claim, a verified email, or a `phone_number` claim, or any non-anonymous account until `config/features.email_verified_required` is set; the edge Worker reads the same switch). The phone number is collected on registration and is **not verified** — never call it verified in UI or store text. Verification comes in v1.1 (Truecaller, then WhatsApp OTP) by writing `donors/{uid}.phone_verified_for` server-side; rules already gate on it via `config/features.phone_required` (plan: `docs/launch/SIGN_IN_AND_PHONE_VERIFICATION.md`). The two admin consoles sign in with email + password.
- **Two donor docs**: `donors/{uid}` (private phone, location, username and change date, alert preferences, `terms_version`/`terms_accepted_at`, `health_declared_at`; owner/admin only) and `donors_public/{uid}` (**first name only** via `firstWordOf`, username, group, coarse location, availability). Username claims are `usernames/{lowercase_name}` with `uid` and `created_at`; no list access. Claim/change/release and both mirrors share a transaction, using `getAfter` in rules. Usernames start with a letter, use 3–20 lowercase letters/digits/underscores, and have a 30-day change cooldown. Photos use R2; only legacy ID proofs remain as base64 in private attachments.
- **Request lifecycle** on `requests/{id}.status`: `open → matched → fulfilled`, or `cancelled` / `expired`. Accept is a transaction that locks via `donors/{uid}.active_request_id` and refuses donors on cooldown; the app shows the health declaration sheet (`widgets/health_declaration_sheet.dart`, the doctor-approved wording lives only there) before accepting and on first going available. **Completion is two-sided**: `donorConfirmDonation` and `requesterConfirmDonation`; whichever is second sets `fulfilled` — the rules enforce this — and the donor's 90-day cooldown + `donation_history` are applied once, at completion. Expiry runs every 15 min in `expireOldRequests` (plus lazy `expireIfStale`); reactivation is lazy (`maybeReactivate`) and daily (`reactivateDonors`).
- **The create rule is an exact field list** (`createRequest`: group, units 1–10, urgency, India bounds, lengths, `created_at == request.time`, `expires_at`, `purge_at`). Adding a field to a new request means changing the rule and its tests in the same change.
- **Server time wins over the phone clock:** `onRequestCreated` resets `expires_at` to created + 6 h and a reopen resets it to now + 6 h; lazy expiry also needs (released_at ?? created_at) + 6 h; a donor-written rest end must be ≥ request.time + 89 d and the server resets it to `donation_date` + 90 d.
- **Functions-only request fields:** `notified_count`, `cancel_reason` (`limit` = more than 2 active or 5 in 24 h, refused before fan-out; `banned`; `admin`; `requester_gone`), `nudged_*_at`, `auto_completed`, `auto_released_at`, `ops_alerted_at`. `resolveStuckMatches` (hourly) nudges the donor at 2 h and the requester at 4 h, completes after 48 h with one confirmation, and reopens (or cancels) after 24 h with none. Any matched→open transition clears the last match's confirmations, block, preview and **deletes its chat and call records** so the next donor can't read them.
- **Contact**: requester and donor names appear on the request. Phone numbers stay in private donor profiles for their owner and administrators; new requests never copy them. Matched people use in-app chat and calls; "Share my number" (`ChatService.shareMyNumber`) is the only path that reveals a number, as an explicit chat message.
- **Notifications**: the in-app feed is derived (`FirestoreNotificationsService`); push comes from the functions to `donors/{uid}.fcm_token` (one device per account) and to FCM topics (`all`, `bg_<group>` e.g. `bg_Apos` — keep `PushService.bloodGroupTopic` and `functions/src/geo.ts` in sync). Android channels (`messages` private on the lock screen, `requests`, `requests_quiet` for normal requests 22:00–07:00 IST, `urgent_alerts`, `general`) are created in `MainActivity.kt` and must match the `Channel` type in `functions/src/index.ts`. `donors/{uid}.request_alerts` (`all` | `urgent` | `off`) filters fan-out; `urgent_alerts` opts into the loud channel, whose sound `res/raw/urgent_alert.wav` is two ring cycles (~6 s) of `assets/sounds/urgent_alert.wav`. `PushService` handles token/topics, notification taps, and the native incoming-call screen (`flutter_callkit_incoming`) when the app is closed; `LiveEventsHost` routes taps and avoids double-ringing.
- **Alert radius** by urgency: normal 15 km, urgent 25 km, critical 40 km — `alertRadiusKm` in `backend.dart` (feeds filter per request) and in `functions/src/geo.ts` (fan-out) must stay equal.
- **Retention (Firestore TTL on `purge_at`)**: requests +365 d, messages +180 d, calls and their ICE candidates +7 d. Every new writer of those docs sets `purge_at`; the privacy policy states these periods.
- **Forced update**: `config/app.min_build` (readable signed-out) vs `kBuildNumber` in `lib/app_info.dart`; `test/app_info_test.dart` fails if `kAppVersion`/`kBuildNumber` drift from `pubspec.yaml`. Bump both for every store upload. Crashlytics runs in release builds only and must never receive personal data.
- **Maps**: native Google Maps on phones when built with `--dart-define=GOOGLE_MAPS=true` (`useGoogleMaps` in `widgets/map_tiles.dart`, key via `MAPS_API_KEY`), else `flutter_map` + OSM tiles. Geocoding is Nominatim/LocationIQ (`geo_config.dart`).
- **Never show coordinates**: use `Backend.shortPlace(label)` for addresses and the `donors_public.area` neighbourhood name (`reverseGeocodeArea`) for people.
- **Open requests**: user screens use `openRequestsNearStream(lat, lng)` (geohash cells, `(status, geohash)` index), never the nationwide `openRequestsStream()`.
- **Community posts** can carry one JPEG on Cloudflare R2 at `community/{uid}/{random}.jpg`. The service prepares JPEG <=1440 px, q78, <=2 MB. The app and admin consoles delete the R2 photo before deleting its post; community and avatar links are readable by anyone who has the link.
- Blood compatibility table (`bloodCompatibility`) is keyed **recipient → donor groups**.
- `donors_public` coordinates are coarsened to ~1 km (`Backend._coarse`); exact lat/lng only live on private `donors/{uid}`.
- **Location:** anything *stored* (registration area, request location, chat location) must come from `Backend.preciseLocation()` (nullable — real GPS or nothing), a search result, or `LocationPickerScreen` (Rapido-style fixed-centre pin). `currentPosition()` falls back to a default city and is for centring a map only; check `Backend.isFallback`. Map tiles and geocoding providers/keys live in `lib/services/geo_config.dart`; all maps use `appMapBase()` from `widgets/map_tiles.dart`.
- Counting donors: use `NearbyDonors.countCompatible` (Firestore `count()` aggregation), not a document listener.
- **Never scan `donors_public`** from user-facing screens — use `NearbyDonors` (geohash precision-5 cell + 8 neighbours, `limit(30)` per cell; needs the `(is_available, geohash)` index). `Backend.availableDonorsStream()` is a whole-collection scan kept only for admin paths.
- ID proofs use authenticated Worker reads at `id_proofs/{uid}/proof.jpg`; legacy `donors/{uid}/private/id_proof` remains a read fallback. The profile only has `has_id_proof`. `backend/storage.rules` is retained for legacy tests; the app no longer uses Firebase Storage.

## Chat, calls, urgent alerts (see `docs/specs/2026-09-26-chat-calls-alerts-compliance-design.md`)

- **Chat** (`ChatService`, `ChatScreen`): `requests/{id}/messages` (kinds `text`/`call`/`location`), only between the requester and the matched donor, writable only while the request is `matched` and `chat_closed_by` is unset (block). Each send is a batch that also writes `last_message` + the sender's `requester_read_at`/`donor_read_at` on the request — that powers the **Messages inbox** (`ConversationsScreen`, `ChatService.watchConversations`), unread badges, "Seen", and the in-app `MessageBanner`. Reports go to `reports/` (admin-read).
- **In-app calls**: audio-only WebRTC; Firestore carries the handshake. `CallService` fetches `/ice` from `EDGE_URL` with a 3-second timeout, caches TURN credentials per uid until expiry minus 5 minutes, and retains built-in STUN as fallback.
- **Urgent alerts** (`UrgentAlertService`, `UrgentAlertScreen`, `UrgentAlertToggle`): opt-in via `donors/{uid}.urgent_alerts`. Full-screen takeover + looping `AlertSound` (in-house WAVs in `assets/sounds/`).
- `LiveEventsHost` (mounted in `MainNavigationScreen`) pushes incoming-call / urgent-alert routes over any screen while the app is open; with the app in the background the push + native call screen take over.
- Store-policy constraints baked in: `USE_FULL_SCREEN_INTENT`, `CAMERA`, `ACCESS_NOTIFICATION_POLICY`, the camera foreground-service type and the Advertising ID permissions are removed in the manifest (`tools:node="remove"`); storage write only up to API 29 (certificate save); `allowBackup="false"`; portrait only; no `CALL_PHONE`/call-log permissions (phone fallback is a `tel:` intent); no iOS `voip` background mode until PushKit + CallKit are added. iOS is iPhone-only and portrait; `ios/Runner/Runner.entitlements` declares push + time-sensitive notifications; urgent pushes play the bundled `ios/Runner/urgent_alert.wav` (keep it identical to Android's `res/raw` file) and night-time normal requests go out silent (`buildMessage`). Every permission change must be mirrored in `docs/publishing/store-listing.md`.
- **Account data**: `AccountService` does JSON export and in-app deletion (required by App Store 5.1.1(v) / Google Play). Deletion order matters — see its doc comment. `Backend.releaseMatch` lets a matched donor back out (request reopens).
- **Legal**: text in `lib/legal/legal_documents.dart` must match real behaviour — update it in the same change when data handling changes. `legal_config.dart` holds contact/grievance fields and `kLegalApproved` (draft banner until true).

## App structure

- `main.dart` → `SplashScreen`; on web the whole app is constrained to a 430px centered column in `MaterialApp.builder` (do it there, not per screen).
- `MainNavigationScreen` is an `IndexedStack` tab shell. Flow screens (find donors, donor details, matching, tracking, contact) are pushed on top so the nav bar hides — don't turn them into tabs.
- State is plain `StatefulWidget` + `StreamBuilder` over Firestore; no state-management library.
- No sample, demo or preview content anywhere: every screen shows real data or an honest empty state. Never add invented people, stats or partners.

## Design system rules

`docs/handoff/PROJECT_HANDOFF.md` documents the original redesign; its palette section is **outdated** — the live tokens are in `lib/theme/`:
- Colors only via `AppColors` (logo-derived warm system: `brandRed` ramp, vermilion/orange, gold, warm neutrals, `emberField*` gradient reserved for emotional-peak screens — consent, matching, match, certificate). Many legacy aliases (`primary`, `textPrimaryWarm`, …) point at the same tokens; don't add new duplicates.
- Two type voices: Barlow (theme default, all UI chrome) and Newsreader via `AppTextStyles.display()` for names, headlines, counts only. Both are bundled in `assets/google_fonts/` (static TTFs named `Family-Variant.ttf`, Newsreader instanced at opsz 18) and `GoogleFonts.config.allowRuntimeFetching = false` — a new weight or italic means adding its file there.
- Icons: `lucide_icons_flutter` only. No emoji or Unicode glyphs as icons, no Material `Icons.*`. Icon-on-tint mounts use `BrandGlyph` (droplet), not a tinted circle.
- Sentence case everywhere — no tracked ALL-CAPS eyebrow labels.
- Text/icons on the ember gradient use the `AppColors.onEmber*` tokens, never inline hex.
- Custom tappables use `Pressable` (0.97 press scale); motion stays under ~300ms, ease-out, and respects `MediaQuery.disableAnimations`.
- Any request cancel goes through `ConfirmSheet`.
- No native OS date/time pickers — custom in-app components.
- Radii: `AppTheme.controlRadius` (12) for controls/tiles, 20 for raised cards/sheets.
- Keep the existing logo (`assets/branding/`) unchanged.
- Widget tests in `test/` are regression guards (double-bordered search field, logout confirm, back navigation, legal reader, blood compatibility table) — keep them passing when restyling. Tests must not touch `Backend.instance` (it eagerly creates Firebase singletons).

## Publishing

Release checklist, store-form answers and the Blaze cost model live in `docs/publishing/`; the prioritised audit is `docs/AUDIT.md`. Keep `lib/legal/legal_documents.dart`, `ios/Runner/PrivacyInfo.xcprivacy` and `docs/publishing/store-listing.md` consistent whenever data handling changes.
