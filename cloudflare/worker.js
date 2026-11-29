// tikun.fyi: serves the site that GitHub Pages publishes from docs/ (herzigma.github.io/tikun)
// on its own domain. Merging to main still publishes; this Worker only passes requests through.
// www.tikun.fyi and plain http redirect to https://tikun.fyi.
const ORIGIN = 'https://herzigma.github.io/tikun';
const PASS = ['accept', 'accept-encoding', 'accept-language', 'if-none-match', 'if-modified-since', 'range', 'user-agent'];

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.hostname.startsWith('www.') || url.protocol === 'http:') {
      url.hostname = url.hostname.replace(/^www\./, '');
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const upstream = new URL(ORIGIN + url.pathname + url.search);
    const headers = new Headers();
    for (const h of PASS) if (request.headers.has(h)) headers.set(h, request.headers.get(h));
    const res = await fetch(upstream, { method: request.method, headers, redirect: 'manual' });
    // GitHub redirects a folder to its trailing-slash address on github.io; keep visitors on this domain
    const loc = res.headers.get('location');
    if (loc) {
      const to = new URL(loc, upstream);
      if (to.href.startsWith(ORIGIN)) {
        const out = new Headers(res.headers);
        out.set('location', to.href.slice(ORIGIN.length) || '/');
        return new Response(res.body, { status: res.status, headers: out });
      }
    }
    return res;
  },
};
