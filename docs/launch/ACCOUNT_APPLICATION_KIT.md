# Account application kit

Everything to have in hand **before** applying for the D-U-N-S number, the Google Play organisation account and (in December) the Apple organisation account. These accounts check that the same name, address and phone match everywhere. A mismatch is the most common reason for delays, so fill section 1 once and copy it into every form exactly.

## 1. The trust's master details (fill once, copy everywhere)

| Field | Value |
|---|---|
| Legal name (exactly as on the registration certificate) | Madras Cosmos Charitable Trust ← check the spelling, spacing and "The" against the certificate |
| Registration number + date | ____________ |
| PAN of the trust | ____________ |
| Registered address (as on the certificate, with PIN) | ____________, Chennai, Tamil Nadu ______ |
| Public phone number of the trust | **+91 70109 63979**, used everywhere. D&B and Google may call it, and Google Play **shows it publicly** as the developer phone |
| Website | https://raktabandhan.com (section 4 makes it live) |
| Email for all accounts | raktabandhan2026@gmail.com (owner); later support@raktabandhan.com for public contact |
| Authorised signatory (name, designation) | ____________, Managing Trustee / Secretary |
| Second owner (name, email) | ____________ |
| Line of business (for D&B) | Charitable trust: voluntary blood-donation coordination (non-profit) |
| Year established, number of staff/volunteers | ____ / ____ |

## 2. Documents to scan (PDF or clear photo)
1. Trust registration certificate, or the trust deed's first and last pages with the registration seal.
2. PAN card of the trust.
3. Address proof for the registered address: a bank statement or utility bill, under 3 months old, in the trust's name.
4. **Authorisation letter** on the trust letterhead, signed by the trustees. It authorises the signatory to apply for a D-U-N-S number and to create and manage the Google Play and Apple developer accounts for the trust. Apple requires the enrolling person to have this authority.
5. 12A / 80G certificates, if the trust has them. They help show non-profit status (and an Apple fee waiver, if offered).
6. Written OK from the club president to use the Rotary name and wheel (readiness item C9). The store graphics use only the droplet mark, so this is needed only where the full logo appears.

Also have: a **card that allows international online payments** (Google Play $25; Apple $99 in December; AWS needs a card on file), and the trust's bank account details for the Google payments profile.

## 3. D-U-N-S number (compulsory, free; about 5 business days via Apple)
Google cannot create an organisation account without a D-U-N-S, and this app needs one because Google files blood donation under *Medical* health apps. D&B India assigns numbers to **Apple Developer** requests free **within 5 business days** (other free requests: up to 30 business days). The same number then works for Google Play. So go through Apple:
1. **Apple ID:** create a free one at appleid.apple.com with raktabandhan2026@gmail.com. Turn on two-factor sign-in; use +91 70109 63979 or the signatory's mobile.
2. Open **developer.apple.com/enroll/duns-lookup** and sign in with that Apple ID.
3. Enter the trust's **legal entity name** exactly: *Madras Cosmos Charitable Trust*, not "Rotary Club of Madras Cosmos". The trust is the registered legal entity; Apple refuses trade names, branches and chapters. Add the registered headquarters address, the mailing address if different, and the contact: name, title (trustee/officer), work email and phone.
4. **If a match is found**, that's your number; note it. **If not**, choose *Submit your information*. Apple forwards it to D&B and emails a confirmation, which includes the Apple tracking number.
5. D&B India may phone or email for verification and may ask for the registration certificate. Keep documents 1–3 ready and answer quickly. The request must come from a trustee or officer ("registered executive officer").
6. The 9-digit number arrives by email, usually within 5 business days. If nothing has come by day 6, use **dnb.co.in → Get a D-U-N-S** with registration reason **Apple Developer** and the Apple tracking number, or ask D&B about their paid 5-day *D-U-N-SFile* service.
7. Check that D&B's record shows the exact legal name and address from section 1; ask D&B to correct it if not. Google matches these against the payments profile, and Apple can take up to about 2 business days to see a new number.

**Without a D-U-N-S, the only options are worse:** a personal account would likely be refused or suspended for a Medical app (and needs 12 testers × 14 days). Publishing under another organisation's Play account would show *their* name and address as the developer, which contradicts the privacy policy's data fiduciary.

## 4. The public website raktabandhan.com (needed by Google and Apple)
The site is in `website/` and runs on Cloudflare, where the domain's DNS already is. The admin console stays on the Firebase `.web.app` address.
1. Once: `cd website && npx wrangler login` with the Rakta Bandhan Cloudflare account.
2. `npm run deploy` builds the site and publishes it. Do this again after any change.
3. Check `https://raktabandhan.com`, `/support`, `/legal/privacy.html` and `/legal/delete-account.html`. Use these URLs in the Play and Apple forms.
4. The day the app is public on Google Play, set `APP_IS_LIVE = true` in `website/src/lib/site.ts` and deploy again.

## 5. Google Play organisation account (the day the D-U-N-S arrives)
play.google.com/console → sign in as raktabandhan2026@gmail.com → **Organisation**:

| Form field | What to enter | Public? |
|---|---|---|
| Developer name | Rakta Bandhan (Madras Cosmos Charitable Trust) | Yes |
| Organisation type / size | Non-profit / 1–50 | No |
| D-U-N-S | the 9 digits | No |
| Organisation name and address | section 1, exactly | **Yes**, the legal name and address are shown on Play |
| Organisation phone | section 1 | No |
| Organisation website | https://raktabandhan.com | Yes |
| Contact name / email / phone | the signatory, raktabandhan2026@gmail.com, their mobile | No (OTP-verified) |
| Developer email / phone | raktabandhan2026@gmail.com (later support@raktabandhan.com) / the trust's public number | **Yes** (OTP-verified) |
| Payments profile | Organisation profile in the trust's name and address; pay $25 | No |

The payments profile may be verified by a small bank deposit or bank documents (up to 5 days). Google may also ask you to sign in to the Play Console app on a real Android phone. Afterwards: **Users and permissions → invite the second owner as Admin**.

## 6. Already prepared in the repo (nothing to make)
- Store listing text, Data safety, Health declaration, App access, content-rating answers: `docs/publishing/store-listing.md`
- 512 px icon and 1024×500 feature graphic: `docs/publishing/store-assets/`
- Privacy policy, terms, community guidelines, delete-account page: generated by `tool/export_legal_html.py`, live on both domains after step 4
- Release build command, keystore steps, testers via Firebase App Distribution: `docs/publishing/PLAY_STORE_STEP_BY_STEP.md`

Still to make yourself: 6–8 screenshots with made-up people, a 30–60 s video of an incoming call (for the foreground-service declaration), and the two review accounts.

## 7. Apple organisation account (December)
developer.apple.com/programs/enroll → Organisation: the same D-U-N-S, legal name, address, website and a work email. Apple phones the signatory to confirm their authority (document 4). The fee is $99/year; ask about the non-profit fee waiver during enrolment. Then add Push Notifications + Time Sensitive Notifications to the App ID (see the iOS section of the step-by-step).

## 8. Answers still missing (blocks the store submission, not the account)
- Doctor's OK on the health checklist; lawyer's OK on the legal pages
- The 2 inbox people + backup (docs/launch/OPERATIONS.md)
