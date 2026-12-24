// Serves dist/ the way the host will: mounted at the base path, with directory
// indexes, a redirect from /path to /path/, and 404.html for unknown routes.
//   npm run preview            -> http://localhost:4173/ (or the configured base path)
//   PORT=5000 npm run preview  -> another port
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const config = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'));
const base = process.env.BASE_PATH || config.basePath;
const port = Number(process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json',
};

const notFound = (res) => {
  res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
  res.end(fs.readFileSync(path.join(dist, '404.html')));
};

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname === '/' && base !== '/') {
      // preview tools probe the root and want a 200 here; at base "/" the site itself answers
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(
        `<!doctype html><meta http-equiv="refresh" content="0;url=${base}"><a href="${base}">${base}</a>`
      );
    }
    if (pathname + '/' === base) {
      res.writeHead(301, { location: base + url.search });
      return res.end();
    }
    if (!pathname.startsWith(base)) return notFound(res);
    let file = path.join(dist, pathname.slice(base.length));
    if (!file.startsWith(dist)) return notFound(res);
    try {
      if (fs.statSync(file).isDirectory()) {
        if (!pathname.endsWith('/')) {
          res.writeHead(301, { location: pathname + '/' + url.search });
          return res.end();
        }
        file = path.join(file, 'index.html');
      }
      const body = fs.readFileSync(file);
      res.writeHead(200, {
        'content-type': types[path.extname(file)] || 'application/octet-stream',
        'cache-control': 'no-cache',
      });
      res.end(body);
    } catch {
      notFound(res);
    }
  })
  .listen(port, () => console.log(`Previewing dist/ at http://localhost:${port}${base}`));
