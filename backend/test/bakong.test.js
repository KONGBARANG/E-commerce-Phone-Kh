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

test('rechecks Bakong after a pending result instead of caching it', async () => {
  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    if (calls === 1) return { status: 404, ok: false };
    return {
      status: 200,
      ok: true,
      json: async () => ({ responseCode: 0, data: { hash: 'verified-hash' } }),
    };
  };
  try {
    assert.equal(await checkBakongTransaction('pending-then-paid-md5'), null);
    assert.deepEqual(await checkBakongTransaction('pending-then-paid-md5'), { hash: 'verified-hash' });
    assert.equal(calls, 2);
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

test('surfaces Bakong temporary service unavailability as a verification error', async () => {
  const originalFetch = global.fetch;
  const originalConsoleError = console.error;
  global.fetch = async () => ({
    status: 503,
    statusText: 'Service Unavailable',
    ok: false,
    text: async () => '{"responseMessage":"Service is currently unavailable"}',
  });
  console.error = () => {};
  try {
    await assert.rejects(
      checkBakongTransaction('bakong-unavailable-md5'),
      (error) => error.status === 502
        && error.upstreamStatus === 503
        && error.message.includes('temporarily unavailable'),
    );
  } finally {
    global.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});

test('surfaces Bakong authentication failures as verification errors', async () => {
  const originalFetch = global.fetch;
  const originalConsoleError = console.error;
  global.fetch = async () => ({
    status: 401,
    statusText: 'Unauthorized',
    ok: false,
    text: async () => 'Unauthorized',
  });
  console.error = () => {};
  try {
    await assert.rejects(
      checkBakongTransaction('bakong-unauthorized-md5'),
      (error) => error.status === 502
        && error.upstreamStatus === 401
        && error.message.includes('BAKONG_TOKEN'),
    );
  } finally {
    global.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});

test('logs truncated upstream details without logging the token or MD5', async () => {
  const originalFetch = global.fetch;
  const originalConsoleError = console.error;
  const md5 = 'ab'.repeat(16);
  const responseBody = `${process.env.BAKONG_TOKEN} ${md5} ${'x'.repeat(400)}`;
  let logEntry;
  global.fetch = async () => ({
    status: 500,
    statusText: 'Upstream Error',
    ok: false,
    text: async () => responseBody,
  });
  console.error = (...args) => { logEntry = args; };
  try {
    await assert.rejects(
      checkBakongTransaction(md5),
      (error) => error.status === 502 && error.upstreamStatus === 500,
    );
    assert.equal(logEntry[1].httpStatus, 500);
    assert.equal(logEntry[1].statusText, 'Upstream Error');
    assert.ok(logEntry[1].body.length <= 300);
    assert.equal(logEntry[1].body.includes(process.env.BAKONG_TOKEN), false);
    assert.equal(logEntry[1].body.includes(md5), false);
  } finally {
    global.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});

test('explains Bakong rate limit failures', async () => {
  const originalFetch = global.fetch;
  const originalConsoleError = console.error;
  global.fetch = async () => ({
    status: 429,
    statusText: 'Too Many Requests',
    ok: false,
    text: async () => 'Rate limit exceeded',
  });
  console.error = () => {};
  try {
    await assert.rejects(
      checkBakongTransaction('bakong-rate-limit-md5'),
      (error) => error.status === 502
        && error.upstreamStatus === 429
        && error.message.includes('quota'),
    );
  } finally {
    global.fetch = originalFetch;
    console.error = originalConsoleError;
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
