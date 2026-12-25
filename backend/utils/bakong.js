const { BakongKHQR, IndividualInfo, khqrData } = require('bakong-khqr');

const bakongApiUrl = 'https://api-bakong.nbc.gov.kh/v1/check_transaction_by_md5';
const transactionCache = new Map();
const pendingCacheLifetimeMs = 5 * 60 * 1000;
const paidCacheLifetimeMs = 5 * 60 * 1000;

const getCachedTransaction = (md5) => {
  const cached = transactionCache.get(md5);
  if (!cached) return undefined;
  if (cached.expiresAt <= Date.now()) {
    transactionCache.delete(md5);
    return undefined;
  }
  return cached.transaction;
};

const cacheTransaction = (md5, transaction, lifetimeMs) => {
  transactionCache.set(md5, {
    transaction,
    expiresAt: Date.now() + lifetimeMs,
  });
};

const getBakongConfig = () => {
  const account = process.env.BAKONG_ACCOUNT?.trim();
  const token = process.env.BAKONG_TOKEN?.trim();
  if (!account || !token) {
    throw Object.assign(new Error('Bakong payments are not configured on the server.'), { status: 503 });
  }
  return { account, token };
};

const createBakongQr = ({ amount, billNumber, expirationTimestamp }) => {
  const { account } = getBakongConfig();
  const merchantName = process.env.BAKONG_MERCHANT_NAME?.trim() || 'PHONE KH';
  const qrResponse = new BakongKHQR().generateIndividual(new IndividualInfo(
    account,
    merchantName,
    'Phnom Penh',
    {
      amount: Math.round(amount * 100) / 100,
      billNumber,
      currency: khqrData.currency.usd,
      expirationTimestamp,
    }
  ));
  if (qrResponse.status.code !== 0 || !qrResponse.data?.qr || !qrResponse.data?.md5) {
    throw new Error('Bakong could not generate a payment QR for this order.');
  }
  return qrResponse.data;
};

const checkBakongTransaction = async (md5) => {
  const cached = getCachedTransaction(md5);
  if (cached !== undefined) return cached;
  const { token } = getBakongConfig();
  let response;
  try {
    response = await fetch(bakongApiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ md5 }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    throw Object.assign(new Error('Could not connect to Bakong to verify this payment. Please try again.'), {
      status: 502,
      cause: error,
    });
  }

  if (response.status === 204) {
    cacheTransaction(md5, null, pendingCacheLifetimeMs);
    return null;
  }
  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw Object.assign(new Error('Bakong returned an invalid payment verification response.'), {
      status: 502,
      cause: error,
    });
  }
  if (response.status === 404) {
    cacheTransaction(md5, null, pendingCacheLifetimeMs);
    return null;
  }
  if (!result || typeof result !== 'object') {
    throw Object.assign(new Error('Bakong returned an invalid payment verification response.'), { status: 502 });
  }
  if (Number(result.responseCode) !== 0) {
    const verificationMessage = String(result.responseMessage || result.message || '').trim();
    const pendingTransaction = /not\s*found|no\s*(transaction|record)|not\s*exist|pending|unpaid|service\s*(is\s*)?(currently\s*)?unavailable/i.test(verificationMessage);
    if (pendingTransaction || [1, 404].includes(Number(result.responseCode))) {
      cacheTransaction(md5, null, pendingCacheLifetimeMs);
      return null;
    }
    throw Object.assign(new Error('Bakong could not verify this payment. Please try again.'), { status: 502 });
  }
  if (!response.ok) {
    throw Object.assign(new Error('Bakong could not verify this payment. Please try again.'), { status: 502 });
  }
  if (!result.data) {
    throw Object.assign(new Error('Bakong returned no transaction details for this payment.'), { status: 502 });
  }
  cacheTransaction(md5, result.data, paidCacheLifetimeMs);
  return result.data;
};

module.exports = { checkBakongTransaction, createBakongQr, getBakongConfig };
