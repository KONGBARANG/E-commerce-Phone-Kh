const gmailApiEnvironmentKeys = [
  'GMAIL_OAUTH_CLIENT_ID',
  'GMAIL_OAUTH_CLIENT_SECRET',
  'GMAIL_OAUTH_REFRESH_TOKEN',
  'GMAIL_SENDER_EMAIL',
];

const hasGmailApiSettings = (env = process.env) =>
  gmailApiEnvironmentKeys.some((key) => Boolean(env[key]));

const isGmailApiConfigured = (env = process.env) =>
  gmailApiEnvironmentKeys.every((key) => Boolean(env[key]));

const sendGmailApiEmail = async ({ email, subject, text }, { env = process.env, fetchImpl = global.fetch } = {}) => {
  if (!isGmailApiConfigured(env)) {
    throw new Error('Gmail API requires OAuth client credentials, a refresh token, and a sender email.');
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('The Gmail API requires a Node.js runtime with fetch support.');
  }

  const tokenResponse = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GMAIL_OAUTH_CLIENT_ID,
      client_secret: env.GMAIL_OAUTH_CLIENT_SECRET,
      refresh_token: env.GMAIL_OAUTH_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error(
      `Google OAuth token request failed (${tokenResponse.status}): ${tokenData.error_description || tokenData.error || 'No access token returned.'}`
    );
  }

  const senderName = (env.GMAIL_SENDER_NAME || 'PHONE KH').replace(/[\r\n"]/g, '');
  const rawMessage = [
    `From: "${senderName}" <${env.GMAIL_SENDER_EMAIL}>`,
    `To: ${email}`,
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 7bit',
    '',
    text,
  ].join('\r\n');
  const raw = Buffer.from(rawMessage, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const sendResponse = await fetchImpl('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${tokenData.access_token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(10_000),
  });
  const sendData = await sendResponse.json();
  if (!sendResponse.ok) {
    throw new Error(
      `Gmail API send failed (${sendResponse.status}): ${sendData.error?.message || 'Unknown Gmail API error.'}`
    );
  }
};

module.exports = { hasGmailApiSettings, isGmailApiConfigured, sendGmailApiEmail };
