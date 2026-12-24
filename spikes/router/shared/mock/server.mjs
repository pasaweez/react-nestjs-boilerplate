// Tiny mock API on 56601. Needs `authorization: Bearer ...` for everything except POST /login.
import http from 'node:http';
const stations = [
  { id: '1', name: 'Din Daeng', district: 'Din Daeng', tempC: 33.1, pm25: 41 },
  { id: '2', name: 'Bang Na', district: 'Bang Na', tempC: 32.4, pm25: 55 },
  { id: '3', name: 'Chatuchak', district: 'Chatuchak', tempC: 31.8, pm25: 38 },
];
const send = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' });
  res.end(JSON.stringify(body));
};
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (req.method === 'POST' && url.pathname === '/login') {
    let b = ''; req.on('data', (c) => (b += c));
    return req.on('end', () => { const j = JSON.parse(b || '{}'); j.password === 'secret' ? send(res, 200, { token: 'tok-123' }) : send(res, 401, { error: 'wrong credentials' }); });
  }
  if (!(req.headers.authorization ?? '').startsWith('Bearer tok-')) return send(res, 401, { error: 'unauthorized' });
  if (url.pathname === '/weather/current') return send(res, 200, { tempC: 33, humidity: 62, condition: 'Partly cloudy', windKph: 11, updatedAt: new Date().toISOString() });
  if (url.pathname === '/air/pm25') return send(res, 200, { pm25: 46, aqi: 126, level: 'unhealthy' });
  if (url.pathname === '/stations') return send(res, 200, stations.map(({ id, name, district }) => ({ id, name, district })));
  const m = url.pathname.match(/^\/stations\/([^/]+)$/);
  if (m) { const s = stations.find((x) => x.id === m[1]); return s ? send(res, 200, s) : send(res, 404, { error: 'station not found' }); }
  send(res, 404, { error: 'not found' });
}).listen(56601, '127.0.0.1', () => console.log('mock api on 56601'));
