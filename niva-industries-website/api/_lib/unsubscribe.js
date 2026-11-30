/**
 * Signed unsubscribe links for the newsletter.
 *
 * A link looks like  /api/unsubscribe?e=<email, base64url>&t=<HMAC-SHA256 signature>.
 * The signature is made with the server-only secret UNSUBSCRIBE_SECRET (Vercel → Settings →
 * Environment Variables; any long random string). Nobody can unsubscribe someone else's address
 * without a link we generated for it, and nothing needs to be stored to make the link work.
 *
 * If UNSUBSCRIBE_SECRET is not set, unsubscribeUrl() returns null and emails fall back to a
 * mailto: unsubscribe only. Changing the secret later invalidates links in emails already sent.
 */

const crypto = require('crypto');

const SITE_URL = 'https://www.nivapowerindustries.com';

function sign(email, secret) {
  return crypto.createHmac('sha256', secret).update(`unsubscribe:${email}`).digest('base64url');
}

function normalise(email) {
  return String(email).trim().toLowerCase();
}

// Returns the full unsubscribe URL for an address, or null when no secret is configured.
function unsubscribeUrl(email) {
  const secret = process.env.UNSUBSCRIBE_SECRET;
  if (!secret) return null;
  const e = normalise(email);
  const params = new URLSearchParams({ e: Buffer.from(e).toString('base64url'), t: sign(e, secret) });
  return `${SITE_URL}/api/unsubscribe?${params}`;
}

// Returns the address when (e, t) is a valid signed pair, otherwise null.
function verifyUnsubscribe(encodedEmail, token) {
  const secret = process.env.UNSUBSCRIBE_SECRET;
  if (!secret || typeof encodedEmail !== 'string' || typeof token !== 'string') return null;
  if (encodedEmail.length > 400 || token.length > 100) return null;

  let email;
  try {
    email = Buffer.from(encodedEmail, 'base64url').toString('utf8');
  } catch {
    return null;
  }
  if (!email || email !== normalise(email) || email.length > 254) return null;

  const expected = Buffer.from(sign(email, secret));
  const given = Buffer.from(token);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  return email;
}

module.exports = { SITE_URL, unsubscribeUrl, verifyUnsubscribe };
