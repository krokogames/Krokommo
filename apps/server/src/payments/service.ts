import { randomUUID } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import {
  getPaymentPackage,
  paymentPackages,
  type CreatePaymentInput,
  type CreatePaymentResponse,
  type PaymentOptions,
  type PaymentProvider,
  type PaymentRecord
} from '@krokommo/shared';
import { HttpError } from '../errors.js';
import type { GameRepository } from '../game/repository.js';
import type { PaymentsConfig } from './config.js';
import {
  GopayProvider,
  PaypalProvider,
  type CreatedProviderPayment,
  type PaymentProviderAdapter,
  type PaypalWebhookAdapter,
  type ProviderPaymentDetails
} from './providers.js';

type Fetch = typeof fetch;

export interface PaymentProviders {
  paypal: PaypalWebhookAdapter;
  gopay: PaymentProviderAdapter;
}

export interface PaymentServiceOptions {
  fetch?: Fetch;
  now?: () => Date;
  providers?: PaymentProviders;
}

export class PaymentService {
  private readonly providers: PaymentProviders;
  private readonly now: () => Date;

  constructor(
    private readonly repository: GameRepository,
    private readonly config: PaymentsConfig,
    options: PaymentServiceOptions = {}
  ) {
    const fetchImpl = options.fetch ?? fetch;
    this.now = options.now ?? (() => new Date());
    this.providers = options.providers ?? {
      paypal: new PaypalProvider(config.paypal, fetchImpl, () => this.now().getTime()),
      gopay: new GopayProvider(config.gopay, fetchImpl, () => this.now().getTime())
    };
  }

  async getOptions(userId: string): Promise<PaymentOptions> {
    const payments = await this.repository.listPaymentsByUserId(userId);
    return { packages: paymentPackages, providers: this.availableProviders(), payments };
  }

  async listPayments(userId: string): Promise<PaymentRecord[]> {
    return this.repository.listPaymentsByUserId(userId);
  }

  async listAllPayments(): Promise<PaymentRecord[]> {
    return this.repository.listPayments();
  }

  async createPayment(userId: string, input: CreatePaymentInput): Promise<CreatePaymentResponse> {
    if (!input || (input.provider !== 'paypal' && input.provider !== 'gopay')) {
      throw new HttpError(400, 'invalidInput');
    }
    const paymentPackage = getPaymentPackage(typeof input.packageId === 'string' ? input.packageId : '');
    if (!paymentPackage) {
      throw new HttpError(400, 'invalidInput');
    }
    if (!this.isConfigured(input.provider)) {
      throw new HttpError(503, 'paymentsUnavailable');
    }
    const timestamp = this.now().toISOString();
    const payment: PaymentRecord = {
      id: randomUUID(),
      userId,
      provider: input.provider,
      packageId: paymentPackage.id,
      amountCzk: paymentPackage.amountCzk,
      currency: 'CZK',
      goldReward: paymentPackage.goldReward,
      status: 'pending',
      providerPaymentId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      paidAt: null
    };
    await this.repository.createPayment(payment);
    let created: CreatedProviderPayment;
    try {
      created = await this.providers[input.provider].createPayment(payment);
    } catch (error) {
      await this.repository.savePayment({ ...payment, status: 'failed', updatedAt: this.now().toISOString() });
      if (error instanceof HttpError) {
        throw error;
      }
      throw new HttpError(502, 'paymentProviderError');
    }
    const updated: PaymentRecord = {
      ...payment,
      providerPaymentId: created.providerPaymentId,
      updatedAt: this.now().toISOString()
    };
    await this.repository.savePayment(updated);
    return { payment: updated, approvalUrl: created.approvalUrl };
  }

  async handlePaypalWebhook(rawBody: Buffer, headers: IncomingHttpHeaders): Promise<void> {
    const event = await this.providers.paypal.verifyWebhook(rawBody, headers);
    if (!event) {
      throw new HttpError(400, 'invalidWebhook');
    }
    if (event.event_type !== 'PAYMENT.CAPTURE.COMPLETED') {
      return;
    }
    const orderId = event.resource?.supplementary_data?.related_ids?.order_id;
    if (!orderId) {
      return;
    }
    const payment = await this.repository.findPaymentByProviderPaymentId('paypal', orderId);
    if (!payment || payment.status !== 'pending') {
      return;
    }
    const details = await this.providers.paypal.getPayment(orderId);
    if (!this.matchesPayment(payment, details)) {
      return;
    }
    if (details.status === 'COMPLETED') {
      await this.repository.completePayment(payment.id, orderId);
    }
  }

  async handleGopayNotification(providerPaymentId: string): Promise<void> {
    if (!providerPaymentId) {
      throw new HttpError(400, 'invalidInput');
    }
    const payment = await this.repository.findPaymentByProviderPaymentId('gopay', providerPaymentId);
    if (!payment || payment.status !== 'pending') {
      return;
    }
    const details = await this.providers.gopay.getPayment(providerPaymentId);
    if (!this.matchesPayment(payment, details)) {
      return;
    }
    if (details.status === 'PAID') {
      await this.repository.completePayment(payment.id, providerPaymentId);
      return;
    }
    if (details.status === 'CANCELED' || details.status === 'TIMEOUTED') {
      await this.repository.updatePaymentStatus(payment.id, providerPaymentId, 'cancelled');
    }
  }

  private availableProviders(): PaymentProvider[] {
    return (['paypal', 'gopay'] as const).filter((provider) => this.isConfigured(provider));
  }

  private isConfigured(provider: PaymentProvider): boolean {
    if (provider === 'paypal') {
      const config = this.config.paypal;
      return Boolean(config.enabled && config.clientId && config.clientSecret && config.webhookId);
    }
    const config = this.config.gopay;
    return Boolean(config.enabled && config.clientId && config.clientSecret && config.goId);
  }

  private matchesPayment(payment: PaymentRecord, details: ProviderPaymentDetails): boolean {
    return details.referenceId === payment.id &&
      details.amountCzk === payment.amountCzk &&
      details.currency === payment.currency;
  }
}
