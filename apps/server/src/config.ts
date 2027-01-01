import { loadPaymentsConfig, type PaymentsConfig } from './payments/config.js';

export interface Config {
  nodeEnv: string;
  port: number;
  clientUrl: string;
  jwtSecret: string;
  databaseUrl?: string;
  payments?: PaymentsConfig;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const jwtSecret = env.JWT_SECRET ?? 'development-only-secret';
  if (nodeEnv === 'production' && jwtSecret === 'development-only-secret') {
    throw new Error('JWT_SECRET must be set in production.');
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
