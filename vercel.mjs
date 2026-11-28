const value = process.env.LOGISTICS_API_ORIGIN;
const api = value ? new URL(value) : null;
if (api && (api.protocol !== 'https:' || api.username || api.password || api.pathname !== '/' || api.search || api.hash
  || api.hostname === 'localhost' || api.hostname.endsWith('.localhost'))) {
  throw new Error('LOGISTICS_API_ORIGIN must be an HTTPS origin without credentials, a path, a query, or a fragment.');
}

export const config = {
  framework: 'vite',
  installCommand: 'npm --prefix frontend ci',
  buildCommand: `VITE_LOGISTICS_UI_PREVIEW=${api ? '0' : '1'} npm --prefix frontend run build`,
  outputDirectory: 'frontend/dist',
  rewrites: [
    ...(api ? [
      { source: '/api', destination: `${api.origin}/api` },
      { source: '/api/:path*', destination: `${api.origin}/api/:path*` },
    ] : []),
    { source: '/((?!api(?:/|$)|assets/).*)', destination: '/index.html' },
  ],
  headers: [{
    source: '/(.*)',
    headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'same-origin' },
    ],
  }],
};
