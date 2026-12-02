// Open Source PDF sign-in helper (Netlify Function) — only needed for the optional "Sign in with GitHub" button.
// GitHub only hands out a user's access token in exchange for the app's client secret, which a web page can't keep
// hidden. This tiny function holds the secret and does that one exchange. It never sees or stores anyone's files,
// and it only talks to github.com. (Same design as NotePad Studio.)
//
// Netlify → Site configuration → Environment variables:
//   GITHUB_CLIENT_ID      the GitHub App's Client ID
//   GITHUB_CLIENT_SECRET  a client secret generated on the GitHub App's settings page
//   ALLOWED_ORIGINS       comma-separated site addresses allowed to use this helper,
//                         e.g. https://techarcanist.github.io,https://pdf.example.com

const allowed = () => new Set((process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean));

const headersFor = origin => {
  const h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
  if (origin && allowed().has(origin)) Object.assign(h, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' });
  return h;
};

export default async (req) => {
  const origin = req.headers.get('origin');
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: headersFor(origin) });

  if (origin && !allowed().has(origin) && origin !== new URL(req.url).origin) return json(403, { error: 'Not allowed from this site.' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: headersFor(origin) });
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' });

  const id = process.env.GITHUB_CLIENT_ID, secret = process.env.GITHUB_CLIENT_SECRET;
  if (!id || !secret) return json(503, { error: 'Sign-in is not set up yet on this site.' });

  let body;
  try { body = await req.json(); } catch (_) { return json(400, { error: 'Bad request.' }); }

  const params = new URLSearchParams({ client_id: id, client_secret: secret });
  if (typeof body.code === 'string' && /^[\w-]{4,100}$/.test(body.code)) params.set('code', body.code);
  else if (typeof body.refresh_token === 'string' && /^[\w.-]{10,400}$/.test(body.refresh_token)) { params.set('grant_type', 'refresh_token'); params.set('refresh_token', body.refresh_token); }
  else return json(400, { error: 'Bad request.' });

  let r, j;
  try {
    r = await fetch('https://github.com/login/oauth/access_token', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: params });
    j = await r.json();
  } catch (_) { return json(502, { error: 'Could not reach GitHub. Try again.' }); }
  if (!r.ok || j.error || !j.access_token) return json(400, { error: j.error_description || j.error || 'GitHub refused the sign-in.' });

  return json(200, { access_token: j.access_token, expires_in: j.expires_in || null, refresh_token: j.refresh_token || null, refresh_token_expires_in: j.refresh_token_expires_in || null });
};
