import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

function key(): Buffer {
  const secret = process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
  if (!secret)
    throw Object.assign(
      new Error('GitHub token encryption is not configured. Set GITHUB_TOKEN_ENCRYPTION_KEY.'),
      { statusCode: 503, expose: true }
    );
  return createHash('sha256').update(secret).digest();
}

export function encryptGithubToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url')).join('.');
}

export function decryptGithubToken(value: string): string {
  const encryptionKey = key();
  const [encodedIv, encodedTag, encodedData] = value.split('.');
  try {
    if (!encodedIv || !encodedTag || !encodedData) throw new Error();
    const decipher = createDecipheriv(
      'aes-256-gcm',
      encryptionKey,
      Buffer.from(encodedIv, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(encodedTag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(encodedData, 'base64url')),
      decipher.final()
    ]).toString('utf8');
  } catch {
    throw Object.assign(new Error('Stored GitHub authorization is invalid. Reconnect GitHub.'), {
      statusCode: 409,
      expose: true
    });
  }
}
