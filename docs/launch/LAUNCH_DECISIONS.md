# Launch decisions: answers to PRODUCTION_READINESS.html (2026-10-28)

Every card on the readiness page, answered against the targets the owner set on 2026-10-28: 1–2 lakh signups, about 5,000 monthly users, Rs 3,000–4,000 a month, Android in one week then iOS, Resend for email codes, and a GoDaddy domain.

Legend: **Built** = done in the code in this pass · **You** = owner/club action (steps in `docs/publishing/PLAY_STORE_STEP_BY_STEP.md`) · **Test** = needs real phones (`EDGE_CASES.md`, section P of the readiness page) · **Ask** = needs an answer only the club can give (bottom of this page) · **Later** = after launch.

## A. Accounts, money, keys
| ID | Decision | Status |
|---|---|---|
| A1 | No D-U-N-S yet (owner, 2026-10-28). Apply today, free, in the trust's legal name. Play files blood donation under *Medical* health features, which need an organisation account, so the public listing waits for it | You |
| A2 | Testers use Firebase App Distribution now (free); the organisation Play account ($25) opens the day the D-U-N-S arrives. A personal account is not faster (12 testers × 14 days + review) and would likely be refused for a Medical app | You |
| A3 | Upload keystore. Gradle already reads `android/key.properties`; commands are in the step list. Play App Signing on | You |
| A4 | Move the trial to a paid account well before 25 Jan 2027 (alarm 10 Jan) | You |
| A5 | Google Cloud budget Rs 3,000/month, alerts at 50/90/100% to 2 emails; Cloudflare usage notification | You |
| A6 | Rotate the TURN key just before launch | You |
| A7 | Stay on the Workers free plan at 5,000 monthly users (≈ 25–30k of 100k requests a day); move to Workers Paid ($5) only if daily requests pass ≈ 70k | You |
| A8 | `raktabandhan.com` on GoDaddy (owner, buying 2026-10-29). DNS on Cloudflare (free) for Email Routing and the SES records | You |
| A9 | support@, privacy@, grievance@ forwarded to 2 club members (Cloudflare Email Routing) | You |
| A10 | Authenticator 2-step on every account, printed backup codes with the secretary, a second owner everywhere | You |
| A11 | Wipe test data and test users right before the public build; empty test photos in R2 | You |
| A12 | Delete the old project `rakta-bandhan2026` and the spare Cloudflare accounts | Later |
| A13 | One shared renewals calendar (domain, Resend, Workers, Apple) | You |

## B. Sign-in, email check, phone check
| ID | Decision | Status |
|---|---|---|
| B1 | **Option B, emailed 6-digit code via Amazon SES** (owner, 2026-10-28). Code complete; build with `EMAIL_CODE_LIVE=true` | Built; You: SES + secret |
| B2 | Set `email_verified_required = true` after the store build signs in on 2 phones | You |
| B3 | Simulated phone-code screen removed; the number is collected and never called "verified" | Built |
| B4 | **Amazon SES (Mumbai)** with DKIM, a custom MAIL FROM and DMARC on raktabandhan.com; ≈ Rs 150–250/month. Sender `no-reply@raktabandhan.com` is set in `functions/.env` | You |
| B5 | "Check spam" line and a 30 s resend on the code screen | Built |
| B6 | Phone verification in v1.1: Truecaller first, WhatsApp OTP fallback (`SIGN_IN_AND_PHONE_VERIFICATION.md`) | Later |
| B7 | 2–3 admins, long unique passwords, weekly audit-log check | You |
| B8 | Covered by B2 + App Check + request limits | Built |

## C. Legal, medical, compliance
| ID | Decision | Status |
|---|---|---|
| C1 | Contact email set to raktabandhan2026@gmail.com (support@raktabandhan.com later). **Grievance Officer's name still needed** | Built; Ask |
| C2 | Lawyer review, then flip `kLegalApproved` | You (counsel) |
| C3 | **Option A, confirmed by the owner:** Madras Cosmos Charitable Trust (Rotary Club of Madras Cosmos) only; Chennai Capital removed everywhere | Built |
| C4 | **Option A:** health self-declaration when going available and at Accept; wording kept in one widget for the doctor to edit | Built; doctor approves wording |
| C5 | **Option A:** 90 days for everyone; the checklist and Terms say "3 months (4 months for women)" | Built; doctor confirms |
| C6 | Not-an-emergency-service line on Raise request; "hospital tests again" on Accept | Built |
| C7 | Retention: messages 180 days, calls 7 days, requests 1 year; `terms_version` + `terms_accepted_at` saved; breach steps in OPERATIONS.md for counsel | Built; counsel reviews |
| C8 | Play forms pre-written in `store-listing.md`, updated for this build (Crashlytics, retention, permissions, review code) | Built; You paste |
| C9 | Written OK from the club president for the Rotary wheel; the store graphics use only the droplet mark | You |
| C10 | Each team member approves their name/photo (WhatsApp is enough) | You |
| C11 | "Issued by the Rakta Bandhan app. Not a medical record." on the certificate; no signature for v1 | Built |
| C12 | Help explains how to remove a testimonial; admins remove it within 72 h | Built |

## D. Permissions
| ID | Decision | Status |
|---|---|---|
| D1 | Explanation before the location prompt; while-in-use only | Built |
| D2 | "Turn on alerts" screen after registration; off-banner with Open settings | Built |
| D3 | Open settings when notifications are denied for good | Built |
| D4 | Microphone asked on the same screen; call error has Open settings | Built |
| D5 | CAMERA already removed | Built (earlier) |
| D6 | Bluetooth prompt in the first call | Test |
| D7 | Do Not Disturb permission removed (the plugin never uses it) | Built; Test a call on silent/DND |
| D8 | Storage permission limited to Android ≤10 (gal) for Save | Built; Test on Android 9 |
| D9 | Every "No" path | Test |

## E. Notifications and push
| ID | Decision | Status |
|---|---|---|
| E1 | Prove push on 2 phones | Test |
| E2 | Urgent sheet now says it rings with the app closed; DND hint | Built |
| E3 | Token re-registered every start/resume; requester sees the real "alerted N donors" | Built |
| E4 | Token save and topic subscriptions split | Built |
| E5 | **Option A:** Settings → All / Urgent only / Off (default All) | Built |
| E6 | Normal requests 10 pm–7 am arrive on a silent channel; urgent/critical always ring | Built |
| E7 | Chat channel private on the lock screen | Built |
| E8 | Support replies push first, email second | Built; You switch `ENABLE_SUPPORT_DELIVERY` on after testing |
| E9 | Help → "Not getting alerts?" with brand steps | Built |
| E10 | Nudges at 2 h (donor) and 4 h (requester) | Built |
| E11 | `notified_count` on the request, shown on Matching | Built |
| E12 | Max 2 broadcasts a week; admin confirm shows the audience size and the rule | Built + policy |
| E13 | Monitoring alert on function errors | You |

**Urgent ring (owner's requirement):** an urgent or critical request rings donors who opted in to urgent alerts. The ring is about 6 seconds (two ring cycles) through the `urgent_alerts` channel when the app is closed. With the app open, a full-screen alert plays two cycles. Everything else is a normal push.

## F. Voice calls
| ID | Decision | Status |
|---|---|---|
| F1, F2, F7, F8, F9 | Real-network and audio-route tests | Test |
| F3 | Respect DND; hint in the urgent sheet | Built |
| F4 | Call glare: answer the incoming ring instead of placing a second call | Built |
| F5 | ICE restart on network switch | Later (if tests show it) |
| F6 | **Option A:** "Share my number with {name}" in chat | Built |
| F10 | No call-hour limit in v1; block + report | Built |

## G. Pop-ups and wording
| ID | Decision | Status |
|---|---|---|
| G1 | Accept confirmation with the health checklist | Built |
| G2 | Release command has no `SHOW_ERRORS`; I check the final build | Built |
| G3 | 10 s timeout on raise/accept/confirm/release with "No connection" | Built |
| G4 | `config/app.min_build` forced-update screen from build 1 | Built |
| G5 | Requester wording fixed; bell dot lights for unseen items | Built |
| G6 | **Option B:** English first, Tamil in 1.1 (2–4 weeks) | Later |
| G7 | Large text / TalkBack | Later |
| G8 | In-app review prompt | Later |
| G9 | Portrait lock | Built |

## H. Request lifecycle
| ID | Decision | Status |
|---|---|---|
| H1 | **Option A:** hourly job: nudges at 2 h/4 h, auto-complete after 48 h with one confirmation (flagged on the admin Requests page), reopen or close after 24 h with none | Built |
| H2 | Server time for expiry and the 90-day rest (rules + function reset) | Built |
| H3 | Field-by-field validation of new requests in the rules | Built |
| H4 | Max 2 active / 5 a day per person, enforced in the fan-out function | Built |
| H5 | "Report this request"; the admin Inbox can close it | Built |
| H6 | **Option A:** 15 / 25 / 40 km (normal / urgent / critical) for feed and push | Built |
| H7 | Prompt when the donor has moved | Later |
| H8 | "Still need more blood?" follow-up | Later |
| H9 | Ban cancels requests, hides the listing, releases the match | Built |
| H10 | "Ask nearby donors for {group}" wording | Built |
| H11 | No-donor next steps (blood banks, e-RaktKosh, 108/112, 104, WhatsApp share) | Built |
| H12 | Planned time / ETA | Later |

## I. Safety and trust
| ID | Decision | Status |
|---|---|---|
| I1 | **Option A:** optional, badge renamed "ID checked" | Built |
| I2 | Registration hint about the donor card / lab report | Built |
| I3 | "Meeting safely" sheet once after a match | Built |
| I4 | **Option A:** first name only in the public listing (map pins already ~1 km) | Built; You run the one-time script for old profiles |
| I5 | Report-only for v1; admins review within 24 h; auto-hide at 3 reports in 1.1 | Built + policy |
| I6 | No number filter; report + ban | Built |
| I7 | 18+ tick for v1 | Built; counsel may ask for date of birth |
| I8 | Verified hospital list | Later |

## J. Security
| ID | Decision | Status |
|---|---|---|
| J1 | Restrict the Android, web and Maps keys; daily quotas | You |
| J2 | App Check: register after the first upload, watch a week, then enforce | You |
| J3 | PITR + daily export, one test restore | You |
| J4 | TTL on `purge_at` (messages 180 d, calls 7 d, requests 1 yr) | Built; You enable the 5 TTL policies |
| J5 | Rotate secrets; none in the repo | You |
| J6 | `allowBackup="false"` | Built |
| J7 | Every suite before every release | Built (see the test results in this pass) |
| J8 | `npm audit` / `flutter pub outdated` monthly | Later |
| J9 | Admin site behind strong login + 2-step | You |
| J10 | Per-user upload cap in the Worker | Later |

## K. Network and devices
| ID | Decision | Status |
|---|---|---|
| K1, K2, K4 | Slow network, cheap phone, dark mode/fonts | Test |
| K3 | Install Android SDK Command-line Tools for the smaller bundle | You |

## L. Monitoring, release, cost
| ID | Decision | Status |
|---|---|---|
| L1 | Firebase Crashlytics (release only, no personal data); Data safety + privacy policy updated | Built |
| L2 | Error + read-spike alerts, uptime checks on the Worker and hosting | You |
| L3 | First public release at 100% (end of November, announced by the club; App Distribution testers were the trial group). Every later update: staged 20 → 50 → 100%, halt above 1% crashes | You |
| L4 | Cost check every 2 days in month 1, then weekly. Model at 5,000 monthly users: ≈ Rs 500–1,400 a month plus one-time Play/domain/Apple (cost-estimate.md) | You |
| L5 | Deploy rules/indexes from the released code; check every index shows Enabled | You |

## M. Product
| ID | Decision | Status |
|---|---|---|
| M1 | **Option B:** keep the sponsor slot, skip the screen when there's no image | Built |
| M2 | Posts no longer store the real name; rules reject it; one-time script strips old posts | Built; You run the script |
| M3 | Emergency contact stays, labelled "saved only on this phone" | Built (earlier) |
| M4 | Corporate partnerships stays as a plain contact form | Built (no change) |
| M5 | **Option A:** Chennai first; 200+ Rotary donors registered before promoting | You |
| M6 | Club posts 5–8 announcements/stories before launch | You |
| M7 | Old screens and docs clean-up | Later |

## N. People and daily running
| ID | Decision | Status |
|---|---|---|
| N1 | 2 named people + a backup, inbox at 9 am and 6 pm | Ask |
| N2 | Moderation runbook written: `docs/launch/OPERATIONS.md` | Built; club approves |
| N3 | Critical request unmatched for 30 min → push to every admin | Built; admins install the app |
| N4 | Incident sheet: `docs/launch/OPERATIONS.md` | Built |
| N5 | Walk every admin page with real data | Test |
| N6 | Data-request / police-request template | You (counsel) |

## O. Store listing and release
| ID | Decision | Status |
|---|---|---|
| O1 | Screenshots from an emulator with fictional people (shot list in store-listing.md) | You |
| O2 | 512 px icon and 1024×500 feature graphic generated from the droplet mark: `docs/publishing/store-assets/` (`tool/make_store_graphics.py`) | Built |
| O3 | Two review accounts with the fixed review code + a 60–90 s video | You |
| O4 | Final build command in the step list | Built |
| O5 | Check the name on Play; backup "Rakta Bandhan: Blood Donors" | You |
| O6 | App access filled, so the pre-launch crawl gets in | You |
| O7 | Release notes + 5% start | You |

## P. Two-phone tests
All 28 steps stay as written on the readiness page; run them on the internal-testing build. P16 (wrong clock) and P17 (airplane mode) should now pass.

## Q. iPhone
| ID | Decision | Status |
|---|---|---|
| Q1 | Apple organisation account ($99, ask for the nonprofit waiver), needs the same D-U-N-S | You |
| Q2 | `flutterfire configure` for iOS + APNs key | You + me |
| Q3 | CallKit + PushKit for ringing calls on iPhone | Later (iOS phase) |
| Q4 | Codemagic (no Mac) → TestFlight on 2 iPhones | You |
| Q5 | `PrivacyInfo.xcprivacy` updated with crash data; review notes in store-listing.md | Built |

## Questions only the club can answer

Answered 2026-10-28: no D-U-N-S (apply now, see A1/A2); contact email raktabandhan2026@gmail.com; operator Madras Cosmos Charitable Trust / Rotary Club of Madras Cosmos; domain raktabandhan.com; email via Amazon SES.

Still open:
1. ~~Grievance Officer~~: Adarsh Betala (set 2026-10-29). Trust phone +91 70109 63979.
2. **N1 / N3:** the 2 people (+ a backup) who check the admin inbox daily and get critical-request alerts.
3. **Doctor sign-off (not known yet):** ask a doctor in the club or the partner blood bank to read `lib/widgets/health_declaration_sheet.dart` and the 90-day rule. A WhatsApp "approved" is enough to record. Until then the checklist ships as typical Indian (NBTC) criteria. It's a self-declaration, and the hospital screens again.
4. **Lawyer sign-off (not known yet):** a Rotarian lawyer can review the three documents pro bono (the DPDP Act basics are listed in C7). Until then the pages show "Draft". Google and Apple accept a draft-labelled policy less readily, so get this done before the production submission.
