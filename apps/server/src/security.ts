import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';

const scrypt = promisify(scryptCallback);

export interface TokenPayload {
  userId: string;
  username: string;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(':');
  if (!salt || !key) {
    return false;
  }
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(key, 'hex');
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

export function signToken(payload: TokenPayload, secret: string): string {
  return jwt.sign(payload, secret, { expiresIn: 60 * 60 * 24 * 7 });
}

export function signAdminToken(secret: string): string {
  return jwt.sign({ admin: true }, secret, { expiresIn: 60 * 60 });
}

export function verifyAdminToken(token: string, secret: string): boolean {
  const decoded = jwt.verify(token, secret);
  return typeof decoded !== 'string' && decoded.admin === true;
}

export function verifyToken(token: string, secret: string): TokenPayload {
  const decoded = jwt.verify(token, secret);
  if (typeof decoded === 'string' || typeof decoded.userId !== 'string' || typeof decoded.username !== 'string') {
    throw new Error('Invalid token.');
  }
  return { userId: decoded.userId, username: decoded.username };
}
