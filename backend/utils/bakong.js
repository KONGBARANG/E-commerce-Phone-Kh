const { BakongKHQR, IndividualInfo, khqrData } = require('bakong-khqr');

const bakongApiUrl = 'https://api-bakong.nbc.gov.kh/v1/check_transaction_by_md5';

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

  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw Object.assign(new Error('Bakong returned an invalid payment verification response.'), {
      status: 502,
      cause: error,
    });
  }
  if (response.status === 404) return null;
  if (!response.ok) {
    throw Object.assign(new Error('Bakong could not verify this payment. Please try again.'), { status: 502 });
  }
  if (!result || typeof result !== 'object') {
    throw Object.assign(new Error('Bakong returned an invalid payment verification response.'), { status: 502 });
  }
  if (Number(result.responseCode) !== 0) {
    const verificationMessage = String(result.responseMessage || result.message || '').trim();
    const pendingTransaction = /not\s*found|no\s*(transaction|record)|not\s*exist|pending|unpaid/i.test(verificationMessage);
    if (pendingTransaction || [1, 404].includes(Number(result.responseCode))) return null;
    throw Object.assign(new Error('Bakong could not verify this payment. Please try again.'), { status: 502 });
  }
  if (!result.data) {
    throw Object.assign(new Error('Bakong returned no transaction details for this payment.'), { status: 502 });
  }
  return result.data;
};

module.exports = { checkBakongTransaction, createBakongQr, getBakongConfig };
