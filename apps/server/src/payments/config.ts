export interface PaypalPaymentConfig {
  enabled: boolean;
  environment: 'sandbox' | 'live';
  clientId: string;
  clientSecret: string;
  webhookId: string;
  returnUrl: string;
  cancelUrl: string;
}

export interface GopayPaymentConfig {
  enabled: boolean;
  environment: 'test' | 'production';
  clientId: string;
  clientSecret: string;
  goId: string;
  returnUrl: string;
  notificationUrl: string;
}

export interface PaymentsConfig {
  paypal: PaypalPaymentConfig;
  gopay: GopayPaymentConfig;
}

export function loadPaymentsConfig(
  env: NodeJS.ProcessEnv,
  clientUrl: string,
  publicUrl: string
): PaymentsConfig {
  const paypalEnabled = env.PAYPAL_ENABLED === 'true';
  const paypalEnvironment = env.PAYPAL_ENV === 'live' ? 'live' : 'sandbox';
  const paypal: PaypalPaymentConfig = {
    enabled: paypalEnabled,
    environment: paypalEnvironment,
    clientId: env.PAYPAL_CLIENT_ID ?? '',
    clientSecret: env.PAYPAL_CLIENT_SECRET ?? '',
    webhookId: env.PAYPAL_WEBHOOK_ID ?? '',
    returnUrl: env.PAYPAL_RETURN_URL || `${clientUrl}/?payment=success`,
    cancelUrl: env.PAYPAL_CANCEL_URL || `${clientUrl}/?payment=cancelled`
  };
  const gopayEnabled = env.GOPAY_ENABLED === 'true';
  const gopayEnvironment = env.GOPAY_ENV === 'production' ? 'production' : 'test';
  const gopay: GopayPaymentConfig = {
    enabled: gopayEnabled,
    environment: gopayEnvironment,
    clientId: env.GOPAY_CLIENT_ID ?? '',
    clientSecret: env.GOPAY_CLIENT_SECRET ?? '',
    goId: env.GOPAY_GO_ID ?? '',
    returnUrl: env.GOPAY_RETURN_URL || `${clientUrl}/?payment=success`,
    notificationUrl: env.GOPAY_NOTIFY_URL || `${publicUrl}/api/payments/webhooks/gopay`
  };
  if (paypalEnabled && (!paypal.clientId || !paypal.clientSecret || !paypal.webhookId)) {
    throw new Error('PayPal client ID, client secret and webhook ID must be set when PayPal is enabled.');
  }
  if (gopayEnabled && (!gopay.clientId || !gopay.clientSecret || !gopay.goId)) {
    throw new Error('GoPay client ID, client secret and GoID must be set when GoPay is enabled.');
  }
  return { paypal, gopay };
}
