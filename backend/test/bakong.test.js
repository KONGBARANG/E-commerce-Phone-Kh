const test = require('node:test');
const assert = require('node:assert/strict');

process.env.BAKONG_ACCOUNT = 'bakong-test-account';
process.env.BAKONG_TOKEN = 'bakong-test-token';

const { checkBakongTransaction } = require('../utils/bakong');
const { isBakongTransactionMatchingOrder } = require('../controllers/orderController');

test('treats HTTP 404 transaction lookup as an unpaid pending payment', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({ status: 404, ok: false, json: async () => ({}) });
  try {
    assert.equal(await checkBakongTransaction('pending-md5'), null);
  } finally {
    global.fetch = originalFetch;
  }
});

test('treats HTTP 204 transaction lookup as an unpaid pending payment', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({ status: 204, ok: true, json: async () => null });
  try {
    assert.equal(await checkBakongTransaction('pending-204-md5'), null);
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

test('treats Bakong temporary service unavailability as a pending payment', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    status: 503,
    ok: false,
    json: async () => ({
      responseCode: 1,
      responseMessage: 'Service is currently unavailable',
      data: null,
    }),
  });
  try {
    assert.equal(await checkBakongTransaction('pending-md5'), null);
  } finally {
    global.fetch = originalFetch;
  }
});

test('matches a $0.05 USD transaction even when account alias and account number differ', () => {
  assert.equal(isBakongTransactionMatchingOrder({
    amount: 0.05,
    currency: 'USD',
    toAccountId: '008917492',
  }, { total: 0.05 }), true);
});

test('rejects an amount or currency that does not match the order', () => {
  assert.equal(isBakongTransactionMatchingOrder({
    amount: 0.10,
    currency: 'USD',
  }, { total: 0.05 }), false);
  assert.equal(isBakongTransactionMatchingOrder({
    amount: 0.05,
    currency: 'KHR',
  }, { total: 0.05 }), false);
});
