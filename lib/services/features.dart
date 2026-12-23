// Which outside services are connected. Everything not listed here is real
// and works on the free Firebase (Spark) plan: Firestore data, chat, calls,
// photos (Cloudflare R2) and the TURN relay.

/// Emailed 6-digit sign-in code (`requestLoginCode` / `verifyLoginCode`,
/// Cloud Functions on the Blaze plan). The store build is made with
/// `--dart-define=EMAIL_CODE_LIVE=true`. Without the flag (development
/// builds) sign-in is email + password and the "check your email" step after
/// sign-up is a labelled simulation.
const kEmailCodeLive = bool.fromEnvironment('EMAIL_CODE_LIVE');

/// Development builds only (see [kEmailCodeLive]): the simulated email check
/// sends nothing and proves nothing.
const kSimulatedEmailCode = '123456';

// The mobile number is collected at registration and never checked: there is
// no SMS / WhatsApp / Truecaller provider, so no screen asks for a code and
// nothing in the app calls the number "verified".
