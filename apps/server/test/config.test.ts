import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const validJwtSecret = randomUUID().repeat(2);
const productionEnv = {
  NODE_ENV: 'production',
  JWT_SECRET: validJwtSecret,
  DATABASE_URL: 'test-database'
};

describe('production configuration', () => {
  it('rejects missing, weak and placeholder JWT secrets', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'test-database' })).toThrow('JWT_SECRET');
    expect(() => loadConfig({ ...productionEnv, JWT_SECRET: 'short' })).toThrow('JWT_SECRET');
    expect(() => loadConfig({ ...productionEnv, JWT_SECRET: 'replace-with-a-long-random-secret' })).toThrow('JWT_SECRET');
    expect(() => loadConfig({ ...productionEnv, JWT_SECRET: ' replace-with-a-long-random-secret ' })).toThrow('JWT_SECRET');
  });

  it('accepts a strong secret', () => {
    const config = loadConfig(productionEnv);
    expect(config.jwtSecret).toBe(validJwtSecret);
    expect(config.databaseUrl).toBe('test-database');
  });

  it('keeps the development fallback', () => {
    expect(loadConfig({ NODE_ENV: 'development' }).jwtSecret).toBeTruthy();
    expect(loadConfig({ NODE_ENV: 'development', JWT_SECRET: '' }).jwtSecret).toBeTruthy();
  });
});
