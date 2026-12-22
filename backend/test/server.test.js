const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');

process.env.CLIENT_ORIGIN = 'https://phonekh.vercel.app';
process.env.NODE_ENV = 'production';
process.env.RENDER = 'true';
const { app, getAllowedOrigins } = require('../server');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('allows configured production origin through CORS', async () => {
  const response = await fetch(`${baseUrl}/`, { headers: { Origin: 'https://phonekh.vercel.app' } });
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://phonekh.vercel.app');
});

test('allows localhost only outside production', () => {
  const developmentOrigins = getAllowedOrigins({ NODE_ENV: 'development', CLIENT_ORIGIN: 'https://phonekh.vercel.app' });
  const productionOrigins = getAllowedOrigins({
    NODE_ENV: 'production',
    RENDER: 'true',
    CLIENT_ORIGIN: 'https://phonekh.vercel.app,http://localhost:5173',
  });

  assert.equal(developmentOrigins.has('http://localhost:5173'), true);
  assert.equal(developmentOrigins.has('http://127.0.0.1:5173'), true);
  assert.equal(productionOrigins.has('http://localhost:5173'), false);
  assert.equal(productionOrigins.has('http://127.0.0.1:5173'), false);
});

test('does not allow unconfigured origins through CORS', async () => {
  const response = await fetch(`${baseUrl}/`, { headers: { Origin: 'https://untrusted.example' } });
  assert.equal(response.headers.has('access-control-allow-origin'), false);
});
