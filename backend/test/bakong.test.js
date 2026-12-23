const test = require('node:test');
const assert = require('node:assert/strict');

process.env.BAKONG_ACCOUNT = 'bakong-test-account';
process.env.BAKONG_TOKEN = 'bakong-test-token';

const { checkBakongTransaction } = require('../utils/bakong');

test('treats HTTP 404 transaction lookup as an unpaid pending payment', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({ status: 404, ok: false, json: async () => ({}) });
  try {
    assert.equal(await checkBakongTransaction('pending-md5'), null);
  } finally {
    global.fetch = originalFetch;
  }
});

test('treats a not-found response code as an unpaid pending payment', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    status: 200,
    ok: true,
    json: async () => ({ responseCode: 1, responseMessage: 'Transaction not found' }),
  });
  try {
    assert.equal(await checkBakongTransaction('pending-md5'), null);
  } finally {
    global.fetch = originalFetch;
  }
});
