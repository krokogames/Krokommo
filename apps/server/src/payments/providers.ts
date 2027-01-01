import { createVerify } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import type { PaymentRecord } from '@krokommo/shared';
import { HttpError } from '../errors.js';
import type { GopayPaymentConfig, PaypalPaymentConfig } from './config.js';

export interface CreatedProviderPayment {
  providerPaymentId: string;
  approvalUrl: string;
}

export interface ProviderPaymentDetails {
  referenceId: string;
  amountCzk: number;
  currency: string;
  status: string;
}

export interface PaymentProviderAdapter {
  createPayment(payment: PaymentRecord): Promise<CreatedProviderPayment>;
  getPayment(providerPaymentId: string): Promise<ProviderPaymentDetails>;
}

export interface PaypalWebhookEvent {
  event_type?: string;
  resource?: {
    supplementary_data?: {
      related_ids?: {
        order_id?: string;
      };
    };
  };
}

export interface PaypalWebhookAdapter extends PaymentProviderAdapter {
  verifyWebhook(rawBody: Buffer, headers: IncomingHttpHeaders): Promise<PaypalWebhookEvent | null>;
}

type Fetch = typeof fetch;

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
}

interface PaypalOrder {
  id?: string;
  status?: string;
  purchase_units?: Array<{
    reference_id?: string;
    amount?: {
      currency_code?: string;
      value?: string;
    };
  }>;
}

interface GopayPayment {
  id?: string | number;
  order_number?: string | number;
  amount?: string | number;
  currency?: string;
  state?: string;
  gw_url?: string;
}

function providerError(): HttpError {
  return new HttpError(502, 'paymentProviderError');
}

function validatedApprovalUrl(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') {
      throw new Error('Unsupported approval URL protocol.');
    }
    return url.toString();
  } catch {
    throw providerError();
  }
}

async function responseJson(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function headerValue(headers: IncomingHttpHeaders, name: string): string | undefined {
  const value = headers[name];
  return Array.isArray(value) ? value[0] : value;
}

export class PaypalProvider implements PaypalWebhookAdapter {
  private readonly baseUrl: string;
  private readonly certificateHost: string;
  private token: { value: string; expiresAt: number } | null = null;
  private readonly certificates = new Map<string, string>();

  constructor(
    private readonly config: PaypalPaymentConfig,
    private readonly fetchImpl: Fetch = fetch,
    private readonly now: () => number = Date.now
  ) {
    this.baseUrl = config.environment === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
    this.certificateHost = config.environment === 'live' ? 'api.paypal.com' : 'api.sandbox.paypal.com';
  }

  async createPayment(payment: PaymentRecord): Promise<CreatedProviderPayment> {
    const token = await this.accessToken();
    const response = await this.fetchImpl(`${this.baseUrl}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: payment.id,
          amount: { currency_code: 'CZK', value: payment.amountCzk.toFixed(2) },
          description: `Krokommo ${payment.packageId}`
        }],
        payment_source: {
          paypal: {
            experience_context: {
              return_url: this.config.returnUrl,
              cancel_url: this.config.cancelUrl,
              user_action: 'PAY_NOW'
            }
          }
        }
      })
    });
    const data = await responseJson(response) as { id?: string; links?: Array<{ rel?: string; href?: string }> } | null;
    const approvalUrl = data?.links?.find((link) => link.rel === 'payer-action' || link.rel === 'approve')?.href;
    if (!response.ok || !data?.id || !approvalUrl) {
      throw providerError();
    }
    return { providerPaymentId: data.id, approvalUrl: validatedApprovalUrl(approvalUrl) };
  }

  async getPayment(providerPaymentId: string): Promise<ProviderPaymentDetails> {
    const token = await this.accessToken();
    const response = await this.fetchImpl(`${this.baseUrl}/v2/checkout/orders/${encodeURIComponent(providerPaymentId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await responseJson(response) as PaypalOrder | null;
    const unit = data?.purchase_units?.[0];
    if (!response.ok || !data?.id || data.id !== providerPaymentId || !unit?.reference_id || !unit.amount?.value || !unit.amount.currency_code) {
      throw providerError();
    }
    const amountCzk = Number(unit.amount.value);
    if (!Number.isFinite(amountCzk)) {
      throw providerError();
    }
    return {
      referenceId: unit.reference_id,
      amountCzk,
      currency: unit.amount.currency_code,
      status: data.status ?? ''
    };
  }

  async verifyWebhook(rawBody: Buffer, headers: IncomingHttpHeaders): Promise<PaypalWebhookEvent | null> {
    const transmissionId = headerValue(headers, 'paypal-transmission-id');
    const transmissionTime = headerValue(headers, 'paypal-transmission-time');
    const certUrl = headerValue(headers, 'paypal-cert-url');
    const signature = headerValue(headers, 'paypal-transmission-sig');
    const authAlgorithm = headerValue(headers, 'paypal-auth-algo');
    if (!transmissionId || !transmissionTime || !certUrl || !signature || !this.config.webhookId) {
      return null;
    }
    if (authAlgorithm && authAlgorithm !== 'SHA256withRSA') {
      return null;
    }
    let certificateUrl: URL;
    try {
      certificateUrl = new URL(certUrl);
    } catch {
      return null;
    }
    if (
      certificateUrl.protocol !== 'https:' ||
      certificateUrl.hostname !== this.certificateHost ||
      !certificateUrl.pathname.startsWith('/v1/notifications/certs/') ||
      Boolean(certificateUrl.search || certificateUrl.hash)
    ) {
      return null;
    }
    try {
      let certificate = this.certificates.get(certUrl);
      if (!certificate) {
        const response = await this.fetchImpl(certUrl);
        if (!response.ok) {
          return null;
        }
        certificate = await response.text();
        if (this.certificates.size >= 20) {
          const oldest = this.certificates.keys().next().value;
          if (oldest) {
            this.certificates.delete(oldest);
          }
        }
        this.certificates.set(certUrl, certificate);
      }
      const message = `${transmissionId}|${transmissionTime}|${this.config.webhookId}|${crc32(rawBody)}`;
      const verifier = createVerify('RSA-SHA256');
      verifier.update(message);
      const valid = verifier.verify(certificate, Buffer.from(signature, 'base64'));
      if (!valid) {
        return null;
      }
      return JSON.parse(rawBody.toString('utf8')) as PaypalWebhookEvent;
    } catch {
      return null;
    }
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > this.now()) {
      return this.token.value;
    }
    const response = await this.fetchImpl(`${this.baseUrl}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: 'grant_type=client_credentials'
    });
    const data = await responseJson(response) as TokenResponse | null;
    if (!response.ok || !data?.access_token) {
      throw providerError();
    }
    this.token = {
      value: data.access_token,
      expiresAt: this.now() + Math.max(0, (data.expires_in ?? 300) - 60) * 1000
    };
    return data.access_token;
  }
}

export class GopayProvider implements PaymentProviderAdapter {
  private readonly baseUrl: string;
  private token: { value: string; expiresAt: number } | null = null;

  constructor(
    private readonly config: GopayPaymentConfig,
    private readonly fetchImpl: Fetch = fetch,
    private readonly now: () => number = Date.now
  ) {
    this.baseUrl = config.environment === 'production' ? 'https://gate.gopay.cz/api' : 'https://gw.sandbox.gopay.com/api';
  }

  async createPayment(payment: PaymentRecord): Promise<CreatedProviderPayment> {
    const token = await this.accessToken();
    const response = await this.fetchImpl(`${this.baseUrl}/payments/payment`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        target: { type: 'ACCOUNT', goid: this.config.goId },
        amount: payment.amountCzk * 100,
        currency: 'CZK',
        order_number: payment.id,
        order_description: `Krokommo ${payment.packageId}`,
        callback: {
          return_url: this.config.returnUrl,
          notification_url: this.config.notificationUrl
        },
        lang: 'en'
      })
    });
    const data = await responseJson(response) as GopayPayment | null;
    if (!response.ok || data?.id === undefined || !data.gw_url) {
      throw providerError();
    }
    return { providerPaymentId: String(data.id), approvalUrl: validatedApprovalUrl(data.gw_url) };
  }

  async getPayment(providerPaymentId: string): Promise<ProviderPaymentDetails> {
    const token = await this.accessToken();
    const response = await this.fetchImpl(`${this.baseUrl}/payments/payment/${encodeURIComponent(providerPaymentId)}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
    });
    const data = await responseJson(response) as GopayPayment | null;
    const amount = Number(data?.amount);
    if (
      !response.ok ||
      data?.id === undefined ||
      String(data.id) !== providerPaymentId ||
      data.order_number === undefined ||
      !Number.isFinite(amount) ||
      !data.currency ||
      !data.state
    ) {
      throw providerError();
    }
    return {
      referenceId: String(data.order_number),
      amountCzk: amount / 100,
      currency: data.currency,
      status: data.state
    };
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > this.now()) {
      return this.token.value;
    }
    const response = await this.fetchImpl(`${this.baseUrl}/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString('base64')}`,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'payment-all' }).toString()
    });
    const data = await responseJson(response) as TokenResponse | null;
    if (!response.ok || !data?.access_token) {
      throw providerError();
    }
    this.token = {
      value: data.access_token,
      expiresAt: this.now() + Math.max(0, (data.expires_in ?? 300) - 60) * 1000
    };
    return data.access_token;
  }
}
