# Sign-in and phone verification (final, 2026-10-28)

How a person proves who they are in Rakta Bandhan: first their email (at launch), then their phone (version 1.1). The email part is fully coded. Once the domain and Amazon SES are set up, it needs no more code: one secret, one setting, one deploy and one build flag.

## 1. Email: the 6-digit code (launch)

### The flow

```
App: "Enter your email"
  │  normalise (trim, lowercase, basic format check)
  ▼
requestLoginCode({ email })                      functions/src/login.ts
  │  App Check (when ENFORCE_APP_CHECK=true)
  │  per network: at most 100 codes an hour (hash of the IP)
  │  per address: 30 s between codes, 8 codes a day (India midnight reset)
  │  code = crypto.randomInt → 6 digits
  │  store ONLY sha256(pepper | email | code) in login_codes/{sha256(email)},
  │        expires in 10 min, attempts = 0      (no client can read login_codes)
  │  send the email over SMTP_URL (Amazon SES, Mumbai)
  ▼
App: code screen, "Can't find it? Check spam", Resend button after 30 s
  ▼
verifyLoginCode({ email, code })
  │  wrong format → "Enter the 6-digit code"
  │  no code / used → "Ask for a new one"
  │  expired (10 min) → "This code has expired"
  │  5 wrong tries → code burned, "Ask for a new code"
  │  right code → hash deleted (one use only)
  │  same email = same Firebase account (created on first sign-in, emailVerified = true)
  │  disabled (banned) account → refused
  │  review address → fixed code, never an admin account, every use logged
  ▼
custom token with claim login = 'email_otp' → signInWithCustomToken
  ▼
signedInDestination(): no profile → registration (username, name, phone, blood group, area)
                       → consent → "Turn on alerts" → app
```

The database rules treat `login == 'email_otp'` as proof of the email (`isVerifiedUser()`). After the store build is live, set `config/features.email_verified_required = true`: from then on nobody without that proof can create anything.

### Why this design
- **No passwords:** nothing to forget, reset or leak. That also removes "Forgot password" support load.
- **Codes are never stored**, only salted hashes. They work once, last 10 minutes and allow 5 tries. Guessing one 6-digit code in 5 tries has a 1-in-200,000 chance, and there are at most 8 codes a day.
- **Provider-agnostic:** the server speaks plain SMTP, so Resend, Amazon SES, Brevo or Zoho ZeptoMail can be swapped by changing one secret. No code changes.
- **Store reviewers** can't read an email, so `REVIEW_EMAILS` + `REVIEW_CODE` give them a fixed code for two addresses only.

### Setting up Amazon SES on raktabandhan.com (owner, about 1 hour + AWS approval)
The team picked **Amazon SES (Mumbai, `ap-south-1`)**: about Rs 150–250 a month at launch volume (cost-estimate.md). The code needs no change; all of this is console work.

1. **Domain on Cloudflare DNS.** After buying `raktabandhan.com` on GoDaddy, add it to Cloudflare (free plan) and paste Cloudflare's two nameservers into GoDaddy → My Products → the domain → DNS → Nameservers → "I'll use my own". It takes up to a few hours.
2. **AWS account** for the club (aws.amazon.com, a club email, 2-step login on the root user). Region selector → **Asia Pacific (Mumbai)**.
3. **SES → Identities → Create identity → Domain → `raktabandhan.com`**, Easy DKIM (RSA 2048). Under **Custom MAIL FROM domain** enter `bounce.raktabandhan.com`. SES then shows 3 DKIM CNAMEs plus an MX and a TXT for `bounce`. Add all of them in Cloudflare DNS (**DNS only**, grey cloud). Also add a TXT `_dmarc` → `v=DMARC1; p=none; rua=mailto:raktabandhan2026@gmail.com`. The identity turns "Verified", usually within an hour.
4. **Request production access** (SES → Account dashboard → Request production access): *Transactional*, website `https://raktabandhan.com`, use case "one-time sign-in codes for a free blood-donation app run by Rotary Club of Madras Cosmos; only users who request a code receive mail; bounces and complaints are handled automatically", expected volume about 20,000 a month. Until approved (usually 24–48 h) SES only mails addresses you verified yourself, which is fine for testing.
5. **SES → SMTP settings → Create SMTP credentials.** You get an SMTP username and password **once**: save them in the password manager.
6. **Build the secret value.** The password often contains `/` or `+`, which must be URL-encoded (`/` → `%2F`, `+` → `%2B`, `=` → `%3D`):
   ```
   smtps://<SMTP username>:<URL-encoded SMTP password>@email-smtp.ap-south-1.amazonaws.com:465
   ```
   Then: `firebase functions:secrets:set SMTP_URL --project rakta-bandhan-india` and paste it.
7. **Sender:** `functions/.env` already has `MAIL_FROM="Rakta Bandhan <no-reply@raktabandhan.com>"`. Set `REVIEW_EMAILS=<two review addresses>` there, and `firebase functions:secrets:set REVIEW_CODE` (6 digits).
8. `firebase deploy --only functions --project rakta-bandhan-india`, then build the app with `--dart-define=EMAIL_CODE_LIVE=true` (full command in `docs/publishing/PLAY_STORE_STEP_BY_STEP.md`).
9. **Test:** sign in with a Gmail and an Outlook address. The code should arrive within a minute and not in spam. SES → Reputation metrics should show 0% bounces/complaints.
10. **Mailboxes:** Cloudflare → Email → Email Routing: `support@`, `privacy@` and `grievance@raktabandhan.com` → `raktabandhan2026@gmail.com` (plus a second member). When that works, change `kLegalContactEmail` to `support@raktabandhan.com` and re-export the legal pages.

**Fallback:** if SES is slow to approve, Resend's free plan (100 a day) or Brevo's (300 a day) can carry testing through the same `SMTP_URL` secret: `smtps://resend:<api key>@smtp.resend.com:465`.

### Edge cases the code already handles
| Situation | What happens |
|---|---|
| Typo in the email | The code never arrives; the code screen has a way back to change the address. Nothing is created until a code is verified. |
| Code went to spam | The screen says to check spam/promotions. DKIM + a custom MAIL FROM + DMARC keep that rare. |
| Taps "Resend" repeatedly | 30-second gap enforced by the server, not just the button. Eight codes a day per address. |
| 100 people at a camp on one Wi-Fi | Allowed: up to 100 codes an hour per network. App Check stops scripts. |
| Script tries thousands of addresses | App Check (once enforced) + per-network limit. Codes cost money only when sent. |
| Old code entered after a new one was sent | Refused: only the newest code's hash exists. |
| Same email on two phones | Same account on both. Note: pushes go to the phone that registered last (one token per account). |
| Uppercase or spaces in the email | Normalised, so `Ravi@Gmail.com ` and `ravi@gmail.com` are one account. |
| Banned person signs in | Refused at code verification (the account is disabled by `accounts.ts`). |
| Mail provider is down | "We couldn't send the email. Try again." Nothing else breaks. Swap `SMTP_URL` if it lasts. |
| Reviewer signs in | Fixed code for the two review addresses only; can never open an admin account. |

## 2. Phone: recommendation (version 1.1, 2–4 weeks after launch)

### Options compared, at 5,000–10,000 signups a month

| Option | Cost per check | Coverage | Setup time | Verdict |
|---|---|---|---|---|
| **Truecaller one-tap (OAuth SDK)** | Free | Android phones with Truecaller (very common in India) | 3–7 days: developer account, app approval, release SHA-1 | **Use first** |
| **WhatsApp OTP** (Meta Cloud API, authentication template) | ≈ Rs 0.14 | Almost everyone | 1–2 weeks: Meta Business verification, a dedicated number | **Fallback** |
| "Verify on WhatsApp" (user sends a pre-filled message to the club's number) | Free | Almost everyone | Same as above | Switch to it if WhatsApp cost matters |
| SMS OTP through a DLT-registered Indian provider | ≈ Rs 0.20 + Rs 5,900 a year DLT | Everyone, including feature phones | 1–2 weeks for DLT | Last resort only |
| Firebase Phone Auth (SMS) | Highest per message for India, and the usual target of SMS-pumping fraud | Everyone | Fast | **Rejected on cost and abuse** |

**Recommendation:** Truecaller first, with WhatsApp OTP as the fallback; add SMS only if many users have neither. Expected cost: about half the users verify free via Truecaller, so roughly 2,500–5,000 WhatsApp codes a month ≈ **Rs 350–700 a month**.

**At launch** the phone is collected at registration, private, and labelled "not verified". The old simulated code screen has been removed from the flow (store reviewers can treat a fake check as misleading). `config/features.phone_required` stays `false`.

### How it plugs into the existing code (no redesign needed)
- The rules already have the switch: `phoneAllowed()` checks `donors/{uid}.phone_verified_for == phone` when `config/features.phone_required` is true, and clients can never write `phone_verified_for` themselves.
- **Truecaller:** the app gets an authorization code plus a PKCE verifier from the Truecaller SDK. A new callable `verifyPhoneTruecaller` exchanges them with Truecaller for the verified number, normalises it (`normalizeIndianMobile` in `otp.ts`) and writes `phone` and `phone_verified_for` with the Admin SDK.
- **WhatsApp:** reuse the email-code machinery. `otp.ts` already has a `Channel` type and per-destination limits. Add channel `'whatsapp'`: `requestPhoneCode` sends the template through the Graph API, and `verifyPhoneCode` sets `phone_verified_for`.
- **One number, one account:** keep `phone_index/{sha256(phone)} → uid` in the same transaction, so a number verified on one account can't be verified on another without releasing it first.
- When both are live and tested: flip `phone_required = true`.

### What the owner needs for 1.1
- A Truecaller developer account (free), with the package `com.raktabandhan.app` and the **Play app-signing SHA-1** (Play Console → App integrity, after the first upload).
- A Meta Business Manager, business verification, a WhatsApp Business number not already used on WhatsApp, and an authentication template with a copy-code button.
