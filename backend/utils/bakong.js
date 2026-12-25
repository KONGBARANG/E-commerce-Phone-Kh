const { BakongKHQR, IndividualInfo, khqrData } = require('bakong-khqr');

const bakongApiUrl = 'https://api-bakong.nbc.gov.kh/v1/check_transaction_by_md5';
const transactionCache = new Map();
const paidCacheLifetimeMs = 5 * 60 * 1000;

const sanitizeLogText = (value, token, md5) => {
  let text = String(value || '');
  if (token) text = text.split(token).join('[REDACTED]');
  if (md5) text = text.replace(new RegExp(md5, 'gi'), '[REDACTED]');
  return text.slice(0, 300);
};

const getUpstreamErrorMessage = (status) => {
  if (status === 401 || status === 403) {
    return `Bakong rejected the server API token (HTTP ${status}). Check BAKONG_TOKEN on the backend.`;
  }
  if (status === 429) {
    return 'Bakong rate limit or quota reached (HTTP 429). Wait before checking this payment again.';
  }
  if (status >= 500) {
    return `Bakong is temporarily unavailable (HTTP ${status}). Try checking this payment again later.`;
  }
  return `Bakong returned HTTP ${status} while checking this payment. Check the backend logs.`;
};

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
    return null;
  }
  if (response.status === 404) return null;
  if (!response.ok) {
    let responseBody;
    try {
      responseBody = await response.text();
    } catch (error) {
      responseBody = `Unable to read response body: ${error.message}`;
    }
    console.error('[Bakong] check_transaction_by_md5 failed', {
      httpStatus: response.status,
      statusText: sanitizeLogText(response.statusText, token, md5),
      body: sanitizeLogText(responseBody, token, md5),
    });
    throw Object.assign(new Error(getUpstreamErrorMessage(response.status)), {
      status: 502,
      upstreamStatus: response.status,
    });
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
  if (!result || typeof result !== 'object') {
    throw Object.assign(new Error('Bakong returned an invalid payment verification response.'), { status: 502 });
  }
  if (Number(result.responseCode) !== 0) {
    const verificationMessage = String(result.responseMessage || result.message || '').trim();
    const pendingTransaction = /not\s*found|no\s*(transaction|record)|not\s*exist|pending|unpaid/i.test(verificationMessage);
    if (pendingTransaction || Number(result.responseCode) === 404) return null;
    throw Object.assign(new Error('Bakong could not verify this payment. Please try again.'), { status: 502 });
  }
  if (!result.data) {
    throw Object.assign(new Error('Bakong returned no transaction details for this payment.'), { status: 502 });
  }
  cacheTransaction(md5, result.data, paidCacheLifetimeMs);
  return result.data;
};

module.exports = { checkBakongTransaction, createBakongQr, getBakongConfig };
