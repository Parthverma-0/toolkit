// On Vercel the static frontend cannot answer deep links such as /mentor/sessions (a reload asks for a file that
// does not exist). vercel.json sends those page addresses here, and we reply with the app's own index.html, which
// the frontend service serves at /index.html. React Router then shows the right screen.
let cached = { html: null, at: 0 };
const TTL_MS = 60 * 1000;

const spaFallback = async (req, res, next) => {
  if (!process.env.VERCEL || req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/uploads') || /\.[a-z0-9]+$/i.test(req.path)) return next();
  try {
    if (!cached.html || Date.now() - cached.at > TTL_MS) {
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const response = await fetch(`https://${host}/index.html`, { headers: { accept: 'text/html' } });
      if (!response.ok) throw new Error(`index.html answered ${response.status}`);
      cached = { html: await response.text(), at: Date.now() };
    }
    // The API's security headers (CSP, same-origin opener policy) would block Google sign-in on this page
    ['Content-Security-Policy', 'Cross-Origin-Opener-Policy', 'Cross-Origin-Resource-Policy', 'Cross-Origin-Embedder-Policy', 'Origin-Agent-Cluster']
      .forEach((h) => res.removeHeader(h));
    res.set('Cache-Control', 'public, max-age=0, must-revalidate').type('html').send(cached.html);
  } catch (err) {
    console.error(`[spa] could not load index.html: ${err.message}`);
    next();
  }
};

module.exports = spaFallback;
