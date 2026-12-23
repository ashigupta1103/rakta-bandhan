/// Facts the legal documents depend on that only the Rakta Bandhan /
/// Rotary team can supply. Fill these, have the text in
/// `legal_documents.dart` reviewed by a lawyer, then flip [kLegalApproved]
/// — until then every legal page shows a "draft" banner, so unreviewed
/// text is never presented as a policy in force.
library;

const kLegalApproved = false;

const kLegalVersion = '1.2';
const kLegalEffectiveDate = '28 October 2026';

/// The data fiduciary (DPDP Act, 2023) — the organisation responsible.
/// Rakta Bandhan is a service project of this trust, managed by Rotary Club
/// of Madras Cosmos, with support from Rotary International District 3233.
/// (Chennai Capital Trust removed on 2026-10-28, readiness item C3,
/// confirmed by the owner.)
const kLegalEntity = 'Madras Cosmos Charitable Trust';
const kLegalOperators = 'Rotary Club of Madras Cosmos';
const kLegalCity = 'Chennai, Tamil Nadu';

/// Required before launch: a monitored inbox for privacy requests, and the
/// name of the Grievance Officer (IT Rules 2011 / DPDP Act, 2023). App
/// Store and Play listings also need a public web URL for the privacy
/// policy and for account-deletion requests.
/// Move to support@raktabandhan.com once the domain's email forwarding works.
const kLegalContactEmail = 'raktabandhan2026@gmail.com';
const kGrievanceOfficerName = 'Adarsh Betala';
