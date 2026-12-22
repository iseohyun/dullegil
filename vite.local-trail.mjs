import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/**
 * 로컬 개발/미리보기에서 GitHub Pages(iseohyun/trail) 배포 전에도
 * 이웃 저장소(../trail)를 /trail-local/ 로 바로 서빙해 공식 둘레길이 기본 로드되게 한다.
 */
export function localTrailPlugin() {
  const trailRoot = path.resolve(HERE, '../trail');
  const handler = (req, res, next) => {
    const rawUrl = req.url || '';
    if (!rawUrl.startsWith('/trail-local/')) return next();
    const rel = decodeURIComponent(rawUrl.slice('/trail-local/'.length).split('?')[0]).replace(/^\/+/, '');
    const fp = path.resolve(trailRoot, rel);
    if (!fp.startsWith(trailRoot) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fp).toLowerCase();
    const ct =
      ext === '.json'
        ? 'application/json; charset=utf-8'
        : ext === '.js'
          ? 'text/javascript; charset=utf-8'
          : 'application/octet-stream';
    res.setHeader('Content-Type', ct);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-cache');
    res.end(fs.readFileSync(fp));
  };
  return {
    name: 'dullegil-local-trail',
    configureServer(server) { server.middlewares.use(handler); },
    configurePreviewServer(server) { server.middlewares.use(handler); },
  };
}
