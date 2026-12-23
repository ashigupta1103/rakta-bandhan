# Edge cases: what real users will hit (2026-10-28)

Picture 100 people in the app at once: requesters in hospital corridors on weak signal, donors asleep, a dozen donors tapping Accept on the same request, someone trying to cheat, someone's phone killing the app. For each case:

- **Situation**: what the person does.
- **What can go wrong**: the failure we must expect.
- **What the app does**: the safeguard in the code now.
- **Best fix / status**: the optimal answer, and whether it is **built**, **owner action** or **v1.1**.

`EDGE_CASES.md` (repo root) is the tick-box QA script for device testing. This page explains *why* each behaviour exists.

## A. Sign-in and onboarding

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| A1 | Types the email wrong | Code never arrives; the person thinks the app is broken | Nothing is created until a code is verified; the code screen leads back to change the address | Built |
| A2 | Code lands in spam | Stuck on the code screen | "Check spam or promotions" line; Resend on a DKIM/DMARC-signed sub-domain | Built + owner sets DNS |
| A3 | Hammers "Resend" | Mail cost, provider throttling | Server enforces a 30 s gap and 8 codes a day per address | Built |
| A4 | 100 people sign up at a camp on one Wi-Fi | Per-network limit blocks honest people | Limit raised to 100 codes per network per hour; App Check is the real barrier | Built |
| A5 | Bot sprays sign-ups | Fake accounts, fake requests, push spam | App Check + per-network limit + `email_verified_required` + request limits (C3) | Built; owner enforces App Check after a week of metrics |
| A6 | Store reviewer can't read email | Rejection for "can't sign in" | Fixed review code for 2 listed addresses, never an admin | Built; owner seeds accounts |
| A7 | Picks a username someone grabs a second earlier | Two people, one name | Claim is a transaction: one wins, the other is told it's taken | Built |
| A8 | App killed mid-registration | Half a profile | Profile + public listing + username are one transaction; relaunch resumes registration | Built |
| A9 | Enters someone else's phone number | Admins call the wrong person | The number is private and labelled "not verified" | v1.1: Truecaller / WhatsApp check (see SIGN_IN_AND_PHONE_VERIFICATION.md) |
| A10 | Under 18 ticks "I am 18+" | Minor donating | Tick box + Terms + the health checklist's "18 to 65" line; the hospital checks age | Accepted for v1; counsel may ask for date of birth |
| A11 | Self-declares the wrong blood group | Wrong-group alerts | Registration hint "use your donor card or lab report"; hospitals always cross-match | Built; optional card upload v1.1 |

## B. Location and permissions

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| B1 | Sees "Allow location?" with no context | Taps Deny, gets a worse experience | An explanation screen comes first; while-in-use only | Built |
| B2 | Denies location for good | Can't register an area | Search an address or drop a pin; nothing fake is stored (`preciseLocation()` returns null, never a default city) | Built |
| B3 | Denies notifications | Never alerted, silently skipped by fan-out | Asked after registration with a reason; "Alerts are off" banner with Open settings | Built |
| B4 | Denies the microphone, then answers a call | Call connects in silence or fails | Asked up front; call error offers Open settings | Built |
| B5 | Moves city | Alerts for the old city | Area can be re-pinned in profile | v1.1: prompt when GPS is >15 km from the saved area |
| B6 | Rotates the phone | Overflowing layouts | App locked to portrait | Built |

## C. Raising a request

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| C1 | Panicking family taps Submit twice | Two requests, double pushes | Button disabled while pending; 10 s timeout with a clear message | Built |
| C2 | Five relatives raise the same request | Donors flooded with duplicates and turn alerts off | Max 2 active and 5 a day per person (server); "Duplicate" report reason | Built; same-patient dedupe across accounts is v1.1 |
| C3 | Modified app sends 5,000 units / Mars coordinates / a 10,000-character place | Junk in every donor's feed, requests that never expire | Rules validate every field: group, units 1–10, urgency, India bounds, lengths, server timestamps, no extra fields | Built |
| C4 | Phone clock is 7 hours wrong | Request dies instantly or lives forever | Server resets `expires_at` to created + 6 h; lazy expiry also checks server time | Built |
| C5 | Raises a request with no donors nearby | Dead end at the worst moment | "We alerted N donors"; at 0, next steps: blood banks, e-RaktKosh, 108/112, 104 (TN), share on WhatsApp | Built |
| C6 | Believes the app is an emergency service | Delays calling an ambulance | One line on the request screen: not a blood bank; call 108/112 | Built |
| C7 | Needs 3 units | One donor accepts, request closes with 2 still needed | Donor accepts; requester can raise a new one | v1.1: "Still need more?" pre-filled follow-up, later multi-donor requests |
| C8 | Raises a critical request at 2 am and nobody accepts in 30 min | Patient waits; nobody human knows | Ops alert to every admin's phone | Built; owner names the on-call list |

## D. Donor alerts (push and ring)

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| D1 | Urgent request raised | Donor sleeps through a silent notification | Opted-in donors get the urgent channel: a proper ring (~6 s, two cycles) and vibration | Built |
| D2 | Normal request at 2 am | Wakes 60 donors for something that can wait | Night channel: delivered silently 10 pm–7 am; urgent/critical still ring | Built |
| D3 | A donor gets 10 pings a day | Turns all notifications off and misses the urgent one | Settings: All / Urgent only / Off; radius 15/25/40 km by urgency | Built |
| D4 | Donor sees a request 40 km away in the feed but was never pinged | Confusion, "why didn't I get an alert?" | Feed and push use the same radius per urgency | Built |
| D5 | Xiaomi / Realme / Vivo kills the app | No alerts at all | High-priority FCM; Help → "Not getting alerts?" with auto-start/battery steps | Built; test on 2 brands |
| D6 | Do Not Disturb at night | Urgent ring silenced | Respected (overriding DND needs a sensitive permission); hint to add the app to DND exceptions | Built (by design) |
| D7 | Phone locked | Chat text readable on the lock screen | Chat channel is private on the lock screen | Built |
| D8 | Push token never saved (offline at first launch) | Donor counted but never alerted | Token re-registered on every start and resume; topics retried separately | Built |
| D9 | Push sender breaks after a config change | Silent failure for days | Failures logged; Cloud Monitoring alert on errors | Owner sets the alert (step list) |
| D10 | Admin sends 5 broadcasts a week | Everyone mutes the app | Confirm dialog shows the audience size and the 2-a-week rule | Built + policy |

## E. Accepting: 100 people at once

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| E1 | 12 donors tap Accept in the same second | Two donors both think they're matched | Accept is a Firestore transaction; rules check it again; 1 wins, 11 see "Someone already accepted" | Built |
| E2 | One donor accepts two requests from two phones | Double-booked donor | `donors/{uid}.active_request_id` is a lock inside the same transaction, and the rules check it too | Built |
| E3 | Donor on a 90-day rest tries to accept | Unsafe donation | Refused in the app and in the rules (server time) | Built |
| E4 | Taps Accept by mistake | Requester told a donor is coming | Confirmation sheet with the health checklist first | Built |
| E5 | Requester cancels while a donor is accepting | Donor matched to a cancelled request | Both are transactions on the same doc; the second one sees the new status and stops | Built |
| E6 | Unfit donor accepts | Wasted trip or a health risk | Health self-declaration (doctor to approve the wording); hospital screening | Built (wording pending doctor) |

## F. Chat and calls

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| F1 | Both call each other at the same moment | Both ring 45 s, both "missed" | Before calling, the app answers an existing incoming ring instead | Built |
| F2 | Two phones on different mobile networks | Call never connects (NAT) | TURN relay via the Worker, cached creds, STUN fallback within 3 s | Built; test Jio↔Airtel |
| F3 | App closed when the call comes | Missed call | Data push opens the native call screen; missed-call notification after 45 s | Built (Android) |
| F4 | Locked phone | Small banner, easy to miss | Heads-up call notification (full-screen intent removed by policy) | Accepted; louder ring if testers miss it |
| F5 | Bad hospital signal, need a normal call | No way to talk | "Share my number with {name}", one explicit tap, only that person | Built |
| F6 | Harassing messages or 3 am calls | Abuse | Block closes chat and calls for both; report goes to admins (24 h target) | Built + runbook |
| F7 | Someone asks for money | Scam | Pinned "blood is never sold" line; report reason "Asked for money"; ban | Built |
| F8 | Network drops mid-call | Call hangs forever | Ends with "Connection lost" | v1.1: one ICE restart before ending |
| F9 | Messages sent while blocked or after completion | Leaks after the match ends | Rules allow chat only while matched and not blocked | Built |
| F10 | Donor backs out; a second donor accepts the reopened request | Second donor reads the first donor's chat with the requester | On reopen the server deletes the previous match's messages and call records (only those from before the release) | Built |

## G. Completion, cooldown, stuck matches

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| G1 | Donor donates, requester never confirms | Donor locked forever, no certificate | Reminder pushes; after 48 h with one confirmation the donation is recorded (flagged for admins) | Built |
| G2 | Donor goes silent after accepting | Requester waits blind | Donor nudged at 2 h, requester at 4 h; after 24 h with no confirmation the request reopens and the donor is unlocked | Built |
| G3 | Requester deletes the app mid-match | Donor stuck | 24 h rule cancels it if the requester is gone; account deletion releases matches | Built |
| G4 | Both confirm at the same second | Double cooldown / double history | Transactions + history keyed by request id + the lock as an "apply once" guard | Built |
| G5 | Donor sets the phone clock back to shorten the 90-day rest | Unsafe frequent donation | Rules require the rest to end ≥ 89 days after server time; the server resets it to exactly 90 days | Built |
| G6 | Woman donor, 90 days | Indian guidance is 4 months for women | Health checklist says "3 months (4 for women)"; Terms say the same | Built; doctor to confirm; optional gender-based rest v1.1 |
| G7 | Certificate treated as official | Misuse as proof | "Issued by the Rakta Bandhan app. Not a medical record." | Built |

## H. Safety, trust and abuse

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| H1 | Fake request in the feed | Donors travel for nothing, money scams | "Report this request" (fake, money, duplicate, wrong group); admins close it from the Inbox | Built; auto-hide at 3 reports is v1.1 |
| H2 | Stalker browses the donor map | Women donors located | Public listing: first name, ~1 km area only; no phone, no exact point | Built |
| H3 | Strangers meet at a hospital | Safety | "Meeting safely" sheet once after a match | Built |
| H4 | Abusive community photo | Harm, store risk | Report → admin hide/delete within 24 h; photo deleted with the post | Built + runbook |
| H5 | Banned user has open requests | Donors keep responding to a banned account | Ban cancels their requests, hides their listing, releases their match | Built |
| H6 | Admin password leaked | Every phone number exposed | 2–3 admins, password manager, weekly audit-log check | Owner action |

## I. Account lifecycle and devices

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| I1 | Deletes the account with an open request | Ghost request | Open requests cancelled, match released, name scrubbed, Auth user deleted server-side | Built |
| I2 | Logs out; a second person logs in on the same phone | First person's alerts arrive on this phone | Token cleared on logout and re-registered for the new account | Built; verify in test P19 |
| I3 | Same account on two phones | Only the last phone gets pushes | One `fcm_token` per account | Known limit; multi-device tokens v1.1 if users ask |
| I4 | Reinstall / new phone | Old backup restores stale login and token | `allowBackup="false"`; fresh token on first start | Built |
| I5 | Old app version after a rules change | "Permission denied" everywhere | `config/app.min_build` forces an update screen (fails open) | Built; owner bumps it when needed |

## J. Network, devices, time

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| J1 | Airplane mode, taps Raise/Accept | Spinner forever, then a surprise success | 10 s timeout and "No connection. Try again." | Built |
| J2 | 2 GB phone, Android 8 | Slow or crashes | Bounded listeners, compressed photos; Crashlytics shows real crashes | Built; test on a cheap phone |
| J3 | Android 9 saves the certificate | Save fails | Storage permission limited to Android ≤10; Share always works | Built |
| J4 | 200% font size / TalkBack | Cut-off text, unlabeled buttons | Partly handled | v1.1 accessibility pass |
| J5 | Phone clock wrong | Expiry and rest periods off | All decisions use server time (C4, G5) | Built |

## K. Scale and cost (5,000 monthly users, launch spikes)

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| K1 | Launch week: 10,000 people open the app | Firestore reads explode | Feeds are geohash-bounded (≤ 9 cells × 60), counts use `count()`, never a nationwide listener | Built |
| K2 | A screen re-subscribes in a loop | Bill spike overnight | Budget alerts at 50/90/100% of Rs 3,000; check usage every 2 days in month 1 | Owner action |
| K3 | Photos viewed 100,000 times a day | Worker free limit hit, photos and call set-up fail | At 5,000 monthly users ≈ 25–30k a day (free plan); TURN creds cached per user; switch to Workers Paid ($5) past ≈ 70k a day | Owner watches Workers metrics weekly |
| K4 | Email codes in a launch spike | Resend free cap (100/day) blocks sign-ins | Resend Pro ($20) from launch, or SES via the same secret | Owner action |
| K5 | Chats and call records pile up forever | Storage, privacy exposure | TTL: messages 180 d, calls 7 d, requests 1 yr | Built; owner enables TTL policies |
| K6 | First call after a quiet hour | Ring arrives 2–5 s late (cold start) | Acceptable | Keep one warm instance only if tests show it |
| K7 | Mass deletion by mistake | Data gone | Firestore PITR (7 days) + daily export | Owner action |

## L. Operations

| # | Situation | What can go wrong | What the app does | Best fix / status |
|---|---|---|---|---|
| L1 | Reports arrive and nobody looks | Safety promise is empty | Inbox with statuses; 2 named people check at 9 am and 6 pm | Owner names people (OPERATIONS.md) |
| L2 | Police or a user asks for data | Ad-hoc, risky replies | Data export in-app; legal template | Counsel |
| L3 | Bad release | Everyone crashes at once | Staged rollout 5→20→50→100%, Crashlytics, halt at >1% crashes | Owner action |
