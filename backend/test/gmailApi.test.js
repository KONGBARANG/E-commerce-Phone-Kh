const assert = require('node:assert/strict');
const test = require('node:test');
const { hasGmailApiSettings, isGmailApiConfigured, sendGmailApiEmail } = require('../utils/gmailApi');

const env = {
  GMAIL_OAUTH_CLIENT_ID: 'client-id',
  GMAIL_OAUTH_CLIENT_SECRET: 'client-secret',
  GMAIL_OAUTH_REFRESH_TOKEN: 'refresh-token',
  GMAIL_SENDER_EMAIL: 'sender@gmail.com',
  GMAIL_SENDER_NAME: 'PHONE KH',
};

test('Gmail API configuration requires every credential', () => {
  assert.equal(hasGmailApiSettings({ GMAIL_OAUTH_CLIENT_ID: 'client-id' }), true);
  assert.equal(isGmailApiConfigured({ GMAIL_OAUTH_CLIENT_ID: 'client-id' }), false);
  assert.equal(isGmailApiConfigured(env), true);
});

test('sends a base64url MIME email using Gmail API', async () => {
  const requests = [];
  const fetchImpl = async (url, options) => {
    requests.push({ url, options });
    return requests.length === 1
      ? { ok: true, status: 200, json: async () => ({ access_token: 'access-token' }) }
      : { ok: true, status: 200, json: async () => ({ id: 'message-id' }) };
  };

  await sendGmailApiEmail(
    { email: 'recipient@gmail.com', subject: 'Reset code', text: 'Your code is 123456.' },
    { env, fetchImpl }
  );

  assert.equal(requests[0].url, 'https://oauth2.googleapis.com/token');
  assert.equal(requests[1].url, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
  assert.equal(requests[1].options.headers.authorization, 'Bearer access-token');
  const { raw } = JSON.parse(requests[1].options.body);
  const decodedMessage = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  assert.match(decodedMessage, /From: "PHONE KH" <sender@gmail\.com>/);
  assert.match(decodedMessage, /To: recipient@gmail\.com/);
  assert.match(decodedMessage, /Subject: Reset code/);
  assert.match(decodedMessage, /Your code is 123456\./);
});

test('surfaces Google OAuth failures without attempting to send mail', async () => {
  let requestCount = 0;
  const fetchImpl = async () => {
    requestCount += 1;
    return {
      ok: false,
      status: 400,
      json: async () => ({ error: 'invalid_grant', error_description: 'Refresh token revoked.' }),
    };
  };

  await assert.rejects(
    sendGmailApiEmail(
      { email: 'recipient@gmail.com', subject: 'Reset code', text: 'Your code is 123456.' },
      { env, fetchImpl }
    ),
    /Google OAuth token request failed \(400\): Refresh token revoked\./
  );
  assert.equal(requestCount, 1);
});
