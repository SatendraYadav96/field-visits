/**
 * Optional. A real HTTP endpoint for the app to sync to, with no dependencies.
 *
 *   node server/stub-server.js            # listens on http://localhost:4000
 *   EXPO_PUBLIC_SYNC_URL=http://localhost:4000 npx expo start
 *
 * On a physical phone, localhost is the phone itself. Use your machine's LAN address,
 * for example EXPO_PUBLIC_SYNC_URL=http://192.168.1.20:4000.
 *
 * It is deliberately a bit unreliable (see FAILURE_RATE) so the retry path is easy to see.
 */
const http = require('node:http');

const PORT = Number(process.env.PORT || 4000);
const FAILURE_RATE = Number(process.env.FAILURE_RATE || 0.25);
const received = new Map();

const server = http.createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/visits') {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ count: received.size, visits: [...received.values()] }));
    return;
  }

  if (request.method !== 'POST' || request.url !== '/visits') {
    response.writeHead(404, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  let body = '';
  request.on('data', (chunk) => {
    body += chunk;
  });
  request.on('end', () => {
    if (Math.random() < FAILURE_RATE) {
      response.writeHead(503, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: 'Temporarily unavailable. Try again.' }));
      return;
    }
    let visit;
    try {
      visit = JSON.parse(body);
    } catch {
      response.writeHead(400, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: 'Bad JSON' }));
      return;
    }
    if (!visit || typeof visit.id !== 'string') {
      response.writeHead(400, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: 'A visit needs an id' }));
      return;
    }
    // Same id means the same visit: a retry stores one copy, not two.
    const duplicate = received.has(visit.id);
    if (!duplicate) {
      received.set(visit.id, { ...visit, receivedAt: new Date().toISOString() });
    }
    console.log(`${duplicate ? 'duplicate' : 'stored'} ${visit.id} (${visit.shopName})`);
    response.writeHead(duplicate ? 200 : 201, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ id: visit.id, duplicate }));
  });
});

server.listen(PORT, () => {
  console.log(`Stub sync endpoint on http://localhost:${PORT} (fails ${Math.round(FAILURE_RATE * 100)}% of the time)`);
});
