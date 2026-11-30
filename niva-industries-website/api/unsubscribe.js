/**
 * NIVA Power Industries — Newsletter Unsubscribe
 * Vercel serverless function (Node.js runtime).
 *
 * Linked from the confirmation email (footer link) and from its List-Unsubscribe header, which is
 * what makes Gmail show its own "Unsubscribe" link and list the sender under "Manage subscriptions".
 *
 *  GET   -> shows a confirmation page with an Unsubscribe button. It changes nothing: email
 *           security scanners and link previews open links automatically and must not unsubscribe anyone.
 *  POST  -> unsubscribes. Used by that button and by Gmail/Apple Mail's one-click unsubscribe
 *           (RFC 8058, body "List-Unsubscribe=One-Click"; sent by the mail provider, so no Origin header).
 *
 * Authorisation is the signed link itself (api/_lib/unsubscribe.js), not the Origin check used by the
 * website forms. Unsubscribing frees the address in the subscriber store so it can subscribe again,
 * and sends the company a short notice.
 */

const { escapeHtml, getMailer } = require('./_lib/mailer');
const { releaseSubscription } = require('./_lib/subscribers');
const { verifyUnsubscribe } = require('./_lib/unsubscribe');

function page(res, status, title, bodyHtml) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.status(status).send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${escapeHtml(title)} | NIVA Power Industries</title>
</head>
<body style="margin:0; background:#f4f7fc; font-family: Arial, Helvetica, sans-serif; color:#1a1a1a;">
  <main style="max-width:520px; margin:12vh auto; padding:0 20px;">
    <div style="background:#ffffff; border:1px solid #d6e4f8; border-top:4px solid #0063eb; padding:32px;">
      <p style="margin:0 0 20px; font-weight:700; color:#00215e; letter-spacing:0.04em;">NIVA POWER INDUSTRIES PVT. LTD.</p>
      ${bodyHtml}
      <p style="margin:28px 0 0;"><a href="https://www.nivapowerindustries.com/" style="color:#0063eb;">Go to nivapowerindustries.com</a></p>
    </div>
  </main>
</body>
</html>`);
}

module.exports = async function handler(req, res) {
  const email = verifyUnsubscribe(req.query && req.query.e, req.query && req.query.t);

  if (!email) {
    return page(res, 400, 'Link not valid',
      `<h1 style="font-size:22px; color:#00215e; margin:0 0 12px;">This unsubscribe link is not valid</h1>
       <p style="margin:0; line-height:1.6;">The link may be incomplete or out of date. To stop receiving our emails, reply to any email from us with the word &ldquo;unsubscribe&rdquo; and we will remove you.</p>`);
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    return page(res, 200, 'Unsubscribe',
      `<h1 style="font-size:22px; color:#00215e; margin:0 0 12px;">Unsubscribe from our emails?</h1>
       <p style="margin:0 0 20px; line-height:1.6;">You will stop receiving product updates and company news at <strong>${escapeHtml(email)}</strong>.</p>
       <form method="POST" style="margin:0;">
         <button type="submit" style="background:#0063eb; color:#ffffff; border:0; padding:12px 22px; font-size:15px; font-weight:700; cursor:pointer;">Unsubscribe</button>
       </form>`);
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, HEAD, POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }

  await releaseSubscription(email);

  // Tell the company, best effort: a failed notice must not stop the person unsubscribing.
  try {
    const mailer = getMailer();
    if (mailer) {
      await mailer.transporter.sendMail({
        from: mailer.from,
        to: mailer.to,
        subject: `Newsletter unsubscribe — ${email}`,
        text: `${email} unsubscribed from product updates and company news using the link in the confirmation email.`,
      });
    }
  } catch (err) {
    console.error('Unsubscribe: could not notify the company.', err);
  }

  return page(res, 200, 'Unsubscribed',
    `<h1 style="font-size:22px; color:#00215e; margin:0 0 12px;">You have been unsubscribed</h1>
     <p style="margin:0; line-height:1.6;"><strong>${escapeHtml(email)}</strong> will no longer receive product updates and company news from us. You can subscribe again at any time from the footer of our website.</p>`);
};
