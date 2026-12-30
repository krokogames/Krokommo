export interface Config {
  nodeEnv: string;
  port: number;
  clientUrl: string;
  jwtSecret: string;
  adminPassword: string;
  adminJwtSecret: string;
  databaseUrl?: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const jwtSecret = env.JWT_SECRET ?? 'development-only-secret';
  if (nodeEnv === 'production' && jwtSecret === 'development-only-secret') {
    throw new Error('JWT_SECRET must be set in production.');
  }
  if (nodeEnv === 'production' && (!env.ADMIN_PASSWORD || !env.ADMIN_JWT_SECRET)) {
    throw new Error('ADMIN_PASSWORD and ADMIN_JWT_SECRET must be set in production.');
  }
  return {
    nodeEnv,
    port: Number(env.PORT ?? 3000),
    clientUrl: env.CLIENT_URL ?? 'http://localhost:5173',
    jwtSecret,
    adminPassword: env.ADMIN_PASSWORD || 'admin',
    adminJwtSecret: env.ADMIN_JWT_SECRET || 'development-admin-secret',
    databaseUrl: env.DATABASE_URL || undefined
  };
}
