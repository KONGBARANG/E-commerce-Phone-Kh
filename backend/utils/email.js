const normalizeAccountEmail = (email) => {
  const normalizedEmail = email.trim().toLowerCase();
  const atIndex = normalizedEmail.lastIndexOf('@');
  if (atIndex < 0) return normalizedEmail;

  const localPart = normalizedEmail.slice(0, atIndex);
  const domain = normalizedEmail.slice(atIndex + 1);
  if (domain !== 'gmail.com' && domain !== 'googlemail.com') return normalizedEmail;

  const gmailMailbox = localPart.split('+', 1)[0].replace(/\./g, '');
  return `${gmailMailbox}@gmail.com`;
};

const isGmailAddress = (email) => {
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@(?:gmail\.com|googlemail\.com)$/i.test(email)) {
    return false;
  }
  return Boolean(normalizeAccountEmail(email).split('@')[0]);
};

module.exports = { isGmailAddress, normalizeAccountEmail };
