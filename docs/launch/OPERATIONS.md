# Running Rakta Bandhan day to day

For the club members who run the admin site. The app is only as safe as the people answering its reports. Admin site: `https://rakta-bandhan-india.web.app` (sign in with your admin email + password, 2-step on).

## Daily rhythm
- **Two named people plus a backup** check the Inbox at **9 am and 6 pm**. If you're away, hand over in the club group.
- **Targets:** safety reports (money, harassment, fake requests) **24 h** · ID checks **48 h** · support questions **72 h** · testimonial removal **72 h**.
- **Critical-request alerts:** admins who have registered in the app with their admin email (that gives the server a push token) get a push when a critical request has no donor after 30 minutes. One person calls nearby blood banks and phones the requester (number on the Donors page).
- **Weekly (Monday):** read the Audit log, look at Firebase usage/billing and the Cloudflare Workers metrics, and check that broadcasts stayed at 2 or fewer.

## Moderation runbook

| Report | First check | Action | Who decides |
|---|---|---|---|
| **Asks for or offers money** | Read the chat (Inbox → View conversation) | Ban the account (Donors → Ban). The ban closes their requests and releases their match. Reply to the reporter. | Any admin |
| **Fake or duplicate request** | Open the request panel in the Inbox | Close request. Repeat offender: ban. | Any admin |
| **Harassment, threats, stalking** | Read the chat | Ban. If there is a threat to safety, tell the reporter to go to the police and keep the record (reports are never deleted). | Any admin; tell the club president |
| **Abusive or private photo / post** | Open the post | Hide at once; delete if clearly against the guidelines | Any admin |
| **Wrong blood group / medical claim** | Read the request or profile | Message the user via reply; ban if deliberate | Any admin |
| **Under-18 user** | Profile and chat | Delete the donor profile; reply politely | Any admin |
| **Legal notice / police request** | Do not reply with data | Forward to the Grievance Officer and the lawyer the same day; record date, sender and request | Grievance Officer |
| **Data access / deletion request** | Confirm it comes from the account's email | Point to Settings → Download my data / Delete my account; anything else goes to the Grievance Officer within 7 days | Grievance Officer |

Never share a member's phone number, ID photo or chat with anyone outside the admin team, except on the lawyer's advice. Every ban, verification and deletion is written to the Audit log automatically.

**Broadcasts:** at most 2 a week, only for donation drives, events or emergencies, wording checked by a second admin before sending.

**Stuck matches:** the Requests page marks donations the server completed automatically ("auto · donor confirmed"). Glance at them weekly. If one looks wrong, contact both people before changing anything.

## Incident sheet

| What broke | First sign | Do this | Console / command |
|---|---|---|---|
| **App down / everyone gets errors** | Crashlytics spike, Play vitals, user reports | Check the Firebase status page and Firestore usage. If a release caused it, **halt the rollout** in Play Console → Releases. If rules caused it, redeploy the previous rules from the last release folder | `firebase deploy --only firestore:rules` |
| **Pushes not arriving** | Testers get nothing; function logs show "push failed" | Functions → Logs → filter `onRequestCreated` / `push failed`. Check that the donor has `fcm_token`. Check the FCM API is enabled in Google Cloud | Firebase console → Functions → Logs |
| **Calls don't connect** | Reports from mobile data | `https://rakta-bandhan-edge.raktabandhan.workers.dev/health` should say ok; check Worker metrics for 429/5xx (daily limit → Workers Paid); check the TURN key in Cloudflare Realtime | Cloudflare → Workers → rakta-bandhan-edge |
| **Sign-in codes not arriving** | "We couldn't send the email" | Resend dashboard → Logs (bounces, daily cap). If Resend is down, set `SMTP_URL` to the backup provider and redeploy functions | `firebase functions:secrets:set SMTP_URL` then `firebase deploy --only functions` |
| **Bill spike** | Budget alert email | Firestore → Usage: which day jumped. A read spike usually means a screen re-downloading in a loop → tell the developer and roll back the release. Temporarily turn off broadcasts | Google Cloud → Billing → Reports |
| **Leaked key or password** | Seen in chat, email, git | Rotate at once: TURN (Cloudflare Realtime → new key → `wrangler secret put`), Resend (new API key → `SMTP_URL`), admin password + sign out all sessions. Check the Audit log for the exposure window | as listed |
| **Data breach (suspected)** | Unknown admin activity, leaked export | 1) Contain: remove the admin doc / disable the account, rotate keys. 2) Record what, who, when. 3) Tell the Grievance Officer and the lawyer the same day. 4) Notify affected users and the Data Protection Board as the DPDP Act requires; the lawyer decides the wording and timing | — |

**Who to call:** fill in before launch.
- Technical (developer): __________ · phone __________
- Grievance Officer: __________ · phone __________
- Club president: __________ · phone __________
- Google Cloud / Firebase owner account: __________
