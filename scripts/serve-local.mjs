#!/usr/bin/env node
// Local HTTP server for the API handler, so the switch can be checked before
// anything is deployed.   node scripts/serve-local.mjs
//
// Vercel's runtime hands the handler an Express-flavoured response (status,
// json, send) and a parsed body; plain Node does not, so this adds both.
import http from 'node:http';
import handler from '../api/index.js';

const port = Number(process.env.PORT || 3101);

function shim(res) {
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => {
    if (!res.headersSent) res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(obj));
    return res;
  };
  res.send = (v) => { res.end(typeof v === 'string' ? v : JSON.stringify(v)); return res; };
  return res;
}

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (raw) {
    try { req.body = JSON.parse(raw); } catch { req.body = raw; }
  }
  try {
    await handler(req, shim(res));
  } catch (e) {
    console.error('handler error:', e && e.stack ? e.stack.split('\n')[0] : e);
    if (!res.headersSent) res.statusCode = 500;
    res.end(JSON.stringify({ success: false, message: 'internal error' }));
  }
}).listen(port, () => console.log(`listening on ${port}`));
