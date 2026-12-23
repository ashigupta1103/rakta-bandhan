/** Facts and switches used across the whole site. */

/** Flip to true the day the Play listing is public. Every launch message follows. */
export const APP_IS_LIVE = false;
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.raktabandhan.app';

/** Move to support@raktabandhan.com once Cloudflare Email Routing forwards it. */
export const EMAIL = 'raktabandhan2026@gmail.com';

export const mailto = (subject: string, body = '') =>
  `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ''}`;

/** The one app button: the store once it is live, an email until then. */
export const appLink = APP_IS_LIVE
  ? { label: 'Get it on Google Play', href: PLAY_URL }
  : {
      label: 'Tell me when it opens',
      href: mailto('Tell me when Rakta Bandhan opens', 'Please email me when the Rakta Bandhan app is on Google Play.\n\nMy city: '),
    };

export const nav = [
  { label: 'How it works', href: '/#how' },
  { label: 'Safety', href: '/#safety' },
  { label: 'Blog', href: '/blog' },
  { label: 'About', href: '/about' },
];

export const formatDate = (d: Date) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d);
