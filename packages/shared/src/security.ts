import type { ApiKeyScope } from './apiKeys.js';
import type { PaymentProvider } from './payments.js';

export interface AdminSecurityOverview {
  jwtAlgorithm: 'HS256';
  passwordHashAlgorithm: 'scrypt';
  adminAuthorization: 'database';
  webSocketAuthentication: 'jwt';
  apiKeys: {
    enabled: boolean;
    hashAlgorithm: 'sha256';
    scopes: ApiKeyScope[];
  };
  rateLimits: {
    windowSeconds: number;
    general: number;
    auth: number;
    apiKey: number;
    webSocket: number;
    storage: 'memory';
  };
  securityHeaders: string[];
  paymentWebhooks: Record<PaymentProvider, boolean>;
}
