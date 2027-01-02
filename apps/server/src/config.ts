import { loadPaymentsConfig, type PaymentsConfig } from './payments/config.js';

export interface Config {
  nodeEnv: string;
  port: number;
  clientUrl: string;
  jwtSecret: string;
  databaseUrl?: string;
  payments?: PaymentsConfig;
}

const developmentJwtSecret = 'development-only-secret';
const insecureJwtSecrets = new Set([
  developmentJwtSecret,
  'replace-with-a-long-random-secret',
  'nahrad-dlouhym-náhodným-tajným-řetězcem'
]);

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const configuredJwtSecret = env.JWT_SECRET?.trim();
  const jwtSecret = configuredJwtSecret || developmentJwtSecret;
  if (
    nodeEnv === 'production' &&
    (!configuredJwtSecret || configuredJwtSecret.trim().length < 32 || insecureJwtSecrets.has(configuredJwtSecret))
  ) {
    throw new Error('JWT_SECRET must be a long random secret in production.');
  }
  const clientUrl = env.CLIENT_URL ?? 'http://localhost:5173';
  const publicUrl = env.PUBLIC_URL || clientUrl;
  return {
    nodeEnv,
    port: Number(env.PORT ?? 3000),
    clientUrl,
    jwtSecret,
    databaseUrl: env.DATABASE_URL || undefined,
    payments: loadPaymentsConfig(env, clientUrl, publicUrl)
  };
}
