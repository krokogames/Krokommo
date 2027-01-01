import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import type { PaymentRecord } from '@krokommo/shared';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';
import type { PaymentsConfig } from '../src/payments/config.js';
import { GopayProvider, PaypalProvider, type PaypalWebhookAdapter, type PaymentProviderAdapter } from '../src/payments/providers.js';
import { PaymentService } from '../src/payments/service.js';
import { createApp } from '../src/http/app.js';

const config: PaymentsConfig = {
  paypal: {
    enabled: true,
    environment: 'sandbox',
    clientId: 'test-client',
    clientSecret: 'test-secret',
    webhookId: 'test-webhook',
    returnUrl: 'https://game.example/return',
    cancelUrl: 'https://game.example/cancel'
  },
  gopay: {
    enabled: true,
    environment: 'test',
    clientId: 'test-client',
    clientSecret: 'test-secret',
    goId: '12345',
    returnUrl: 'https://game.example/return',
    notificationUrl: 'https://game.example/api/payments/webhooks/gopay'
  }
};

async function setup() {
  const repository = new InMemoryRepository();
  const game = new GameService(repository, 'test-secret');
  const registered = await game.register({ username: 'buyer', password: 'password123', locale: 'en' });
  const state = {
    paypalStatus: 'COMPLETED',
    gopayStatus: 'PAID',
    gopayAmount: 100,
    gopayProviderPaymentId: '',
    paypalValid: true,
    rawBodyLength: 0
  };
  let paypalPayment: PaymentRecord | null = null;
  let gopayPayment: PaymentRecord | null = null;
  let gopayCounter = 0;
  const paypal: PaypalWebhookAdapter = {
    createPayment: async (payment) => {
      paypalPayment = payment;
      return { providerPaymentId: 'paypal-order', approvalUrl: 'https://www.sandbox.paypal.com/checkout' };
    },
    getPayment: async () => ({
      referenceId: paypalPayment?.id ?? '',
      amountCzk: paypalPayment?.amountCzk ?? 0,
      currency: 'CZK',
      status: state.paypalStatus
    }),
    verifyWebhook: async (rawBody) => {
      state.rawBodyLength = rawBody.length;
      return state.paypalValid ? {
        event_type: 'PAYMENT.CAPTURE.COMPLETED',
        resource: { supplementary_data: { related_ids: { order_id: 'paypal-order' } } }
      } : null;
    }
  };
  const gopay: PaymentProviderAdapter = {
    createPayment: async (payment) => {
      gopayPayment = payment;
      gopayCounter += 1;
      state.gopayProviderPaymentId = `gopay-payment-${gopayCounter}`;
      return { providerPaymentId: state.gopayProviderPaymentId, approvalUrl: 'https://gw.sandbox.gopay.com/gw/test' };
    },
    getPayment: async () => ({
      referenceId: gopayPayment?.id ?? '',
      amountCzk: state.gopayAmount,
      currency: 'CZK',
      status: state.gopayStatus
    })
  };
  const service = new PaymentService(repository, config, {
    now: () => new Date('2026-01-01T00:00:00.000Z'),
    providers: { paypal, gopay }
  });
  return { repository, service, game, token: registered.token, userId: registered.user.id, state };
}

describe('payments', () => {
  it('creates a pending PayPal payment and credits gold only once', async () => {
    const { repository, service, userId } = await setup();
    const created = await service.createPayment(userId, { provider: 'paypal', packageId: 'starter' });
    expect(created.payment.status).toBe('pending');
    expect(created.approvalUrl).toContain('sandbox.paypal.com');
    await service.handlePaypalWebhook(Buffer.from('{}'), {});
    await service.handlePaypalWebhook(Buffer.from('{}'), {});
    const player = await repository.getPlayerByUserId(userId);
    expect(player?.gold).toBe(200);
    expect((await repository.findPaymentById(created.payment.id))?.status).toBe('paid');
  });

  it('rejects an unverified PayPal webhook', async () => {
    const { repository, service, userId, state } = await setup();
    state.paypalValid = false;
    await service.createPayment(userId, { provider: 'paypal', packageId: 'starter' });
    await expect(service.handlePaypalWebhook(Buffer.from('{}'), {})).rejects.toMatchObject({
      status: 400,
      code: 'invalidWebhook'
    });
    expect((await repository.getPlayerByUserId(userId))?.gold).toBe(100);
  });

  it('verifies GoPay through inquiry and handles cancellation', async () => {
    const { repository, service, userId, state } = await setup();
    const created = await service.createPayment(userId, { provider: 'gopay', packageId: 'warrior' });
    state.gopayAmount = 250;
    await service.handleGopayNotification(state.gopayProviderPaymentId);
    expect((await repository.getPlayerByUserId(userId))?.gold).toBe(375);
    expect((await repository.findPaymentById(created.payment.id))?.status).toBe('paid');

    const second = await service.createPayment(userId, { provider: 'gopay', packageId: 'starter' });
    state.gopayAmount = 100;
    state.gopayStatus = 'CANCELED';
    await service.handleGopayNotification(state.gopayProviderPaymentId);
    expect((await repository.findPaymentById(second.payment.id))?.status).toBe('cancelled');
  });

  it('does not credit a provider response with a different amount', async () => {
    const { repository, service, userId, state } = await setup();
    await service.createPayment(userId, { provider: 'gopay', packageId: 'starter' });
    state.gopayAmount = 101;
    await service.handleGopayNotification(state.gopayProviderPaymentId);
    expect((await repository.getPlayerByUserId(userId))?.gold).toBe(100);
  });

  it('validates fixed packages and disabled providers', async () => {
    const { service, userId } = await setup();
    await expect(service.createPayment(userId, { provider: 'paypal', packageId: 'unknown' })).rejects.toMatchObject({
      status: 400,
      code: 'invalidInput'
    });
    const disabled = new PaymentService(new InMemoryRepository(), {
      ...config,
      paypal: { ...config.paypal, enabled: false }
    });
    await expect(disabled.createPayment(userId, { provider: 'paypal', packageId: 'starter' })).rejects.toMatchObject({
      status: 503,
      code: 'paymentsUnavailable'
    });
  });

  it('creates PayPal orders with the expected amount and approval URL validation', async () => {
    const payment: PaymentRecord = {
      id: 'payment-id',
      userId: 'user-id',
      provider: 'paypal',
      packageId: 'starter',
      amountCzk: 100,
      currency: 'CZK',
      goldReward: 100,
      status: 'pending',
      providerPaymentId: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      paidAt: null
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'token', expires_in: 300 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: 'order-id',
        links: [{ rel: 'payer-action', href: 'https://www.sandbox.paypal.com/checkout' }]
      }), { status: 201 }));
    const provider = new PaypalProvider(config.paypal, fetchMock as typeof fetch, () => 0);
    const result = await provider.createPayment(payment);
    expect(result.providerPaymentId).toBe('order-id');
    expect(fetchMock.mock.calls[1][0]).toBe('https://api-m.sandbox.paypal.com/v2/checkout/orders');
    const body = JSON.parse(String(fetchMock.mock.calls[1][1]?.body)) as {
      purchase_units: Array<{ amount: { value: string } }>;
    };
    expect(body.purchase_units[0].amount.value).toBe('100.00');
  });

  it('uses GoPay sandbox OAuth and minor-unit amounts', async () => {
    const payment: PaymentRecord = {
      id: 'payment-id',
      userId: 'user-id',
      provider: 'gopay',
      packageId: 'starter',
      amountCzk: 100,
      currency: 'CZK',
      goldReward: 100,
      status: 'pending',
      providerPaymentId: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      paidAt: null
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'token', expires_in: 300 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 123, gw_url: 'https://gw.sandbox.gopay.com/gw/test' }), { status: 200 }));
    const provider = new GopayProvider(config.gopay, fetchMock as typeof fetch, () => 0);
    const result = await provider.createPayment(payment);
    expect(result.providerPaymentId).toBe('123');
    expect(fetchMock.mock.calls[0][0]).toBe('https://gw.sandbox.gopay.com/api/oauth2/token');
    expect(fetchMock.mock.calls[1][0]).toBe('https://gw.sandbox.gopay.com/api/payments/payment');
    const body = JSON.parse(String(fetchMock.mock.calls[1][1]?.body)) as { amount: number; order_number: string };
    expect(body.amount).toBe(10000);
    expect(body.order_number).toBe('payment-id');
  });

  it('protects payment options and preserves the raw PayPal webhook body', async () => {
    const { game, service, token, state } = await setup();
    const server = createServer(createApp(game, {
      nodeEnv: 'test',
      port: 0,
      clientUrl: 'http://localhost',
      jwtSecret: 'test-secret'
    }, undefined, service));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;
    try {
      const unauthorized = await fetch(`${baseUrl}/api/payments/options`);
      expect(unauthorized.status).toBe(401);
      const authorized = await fetch(`${baseUrl}/api/payments/options`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      expect(authorized.status).toBe(200);
      expect((await authorized.json() as { providers: string[] }).providers).toHaveLength(2);
      const webhook = await fetch(`${baseUrl}/api/payments/webhooks/paypal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_type: 'PAYMENT.CAPTURE.COMPLETED' })
      });
      expect(webhook.status).toBe(200);
      expect(state.rawBodyLength).toBeGreaterThan(0);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
  });
});
