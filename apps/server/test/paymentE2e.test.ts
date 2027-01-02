import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import type {
  AuthResponse,
  CreatePaymentResponse,
  GameState,
  PaymentProvider,
  PaymentRecord
} from '@krokommo/shared';
import { InMemoryRepository } from '../src/game/memoryRepository.js';
import { GameService } from '../src/game/service.js';
import type { PaymentsConfig } from '../src/payments/config.js';
import {
  type PaymentProviderAdapter,
  type PaypalWebhookAdapter,
  type PaypalWebhookEvent
} from '../src/payments/providers.js';
import { PaymentService } from '../src/payments/service.js';
import { createApp } from '../src/http/app.js';

const paymentsConfig: PaymentsConfig = {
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
  const state = {
    paypalValid: true,
    paypalStatus: 'COMPLETED',
    gopayStatus: 'PAID',
    gopayAmount: null as number | null,
    rawBody: ''
  };
  const paypalPayments = new Map<string, PaymentRecord>();
  const gopayPayments = new Map<string, PaymentRecord>();
  let paypalCounter = 0;
  let gopayCounter = 0;
  const paypal: PaypalWebhookAdapter = {
    createPayment: async (payment) => {
      paypalCounter += 1;
      const providerPaymentId = `paypal-order-${paypalCounter}`;
      paypalPayments.set(providerPaymentId, payment);
      return { providerPaymentId, approvalUrl: 'https://www.sandbox.paypal.com/checkout' };
    },
    getPayment: async (providerPaymentId) => {
      const payment = paypalPayments.get(providerPaymentId);
      if (!payment) {
        throw new Error('Unknown PayPal payment.');
      }
      return {
        referenceId: payment.id,
        amountCzk: payment.amountCzk,
        currency: 'CZK',
        status: state.paypalStatus
      };
    },
    verifyWebhook: async (rawBody) => {
      state.rawBody = rawBody.toString('utf8');
      if (!state.paypalValid) {
        return null;
      }
      return JSON.parse(state.rawBody) as PaypalWebhookEvent;
    }
  };
  const gopay: PaymentProviderAdapter = {
    createPayment: async (payment) => {
      gopayCounter += 1;
      const providerPaymentId = `gopay-payment-${gopayCounter}`;
      gopayPayments.set(providerPaymentId, payment);
      return { providerPaymentId, approvalUrl: 'https://gw.sandbox.gopay.com/gw/test' };
    },
    getPayment: async (providerPaymentId) => {
      const payment = gopayPayments.get(providerPaymentId);
      if (!payment) {
        throw new Error('Unknown GoPay payment.');
      }
      return {
        referenceId: payment.id,
        amountCzk: state.gopayAmount ?? payment.amountCzk,
        currency: 'CZK',
        status: state.gopayStatus
      };
    }
  };
  const paymentService = new PaymentService(repository, paymentsConfig, {
    now: () => new Date('2026-01-01T00:00:00.000Z'),
    providers: { paypal, gopay }
  });
  const server = createServer(createApp(game, {
    nodeEnv: 'test',
    port: 0,
    clientUrl: 'http://localhost',
    jwtSecret: 'test-secret'
  }, undefined, paymentService));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const registerResponse = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'buyer', password: 'password123', locale: 'en' })
  });
  expect(registerResponse.status).toBe(201);
  const registered = await registerResponse.json() as AuthResponse;
  return {
    baseUrl,
    token: registered.token,
    userId: registered.user.id,
    initialState: registered.state,
    repository,
    state,
    close: () => new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    })
  };
}

async function createPayment(
  baseUrl: string,
  token: string,
  provider: PaymentProvider,
  packageId: string
): Promise<CreatePaymentResponse> {
  const response = await fetch(`${baseUrl}/api/payments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, packageId })
  });
  expect(response.status).toBe(201);
  return await response.json() as CreatePaymentResponse;
}

async function getGameState(baseUrl: string, token: string): Promise<GameState> {
  const response = await fetch(`${baseUrl}/api/game/state`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  expect(response.status).toBe(200);
  return await response.json() as GameState;
}

async function getPayments(baseUrl: string, token: string): Promise<PaymentRecord[]> {
  const response = await fetch(`${baseUrl}/api/payments`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  expect(response.status).toBe(200);
  return (await response.json() as { payments: PaymentRecord[] }).payments;
}

function paypalEvent(orderId: string) {
  return JSON.stringify({
    event_type: 'PAYMENT.CAPTURE.COMPLETED',
    resource: { supplementary_data: { related_ids: { order_id: orderId } } }
  });
}

describe('payment mock E2E', () => {
  it('credits PayPal gold once through the HTTP webhook flow', async () => {
    const context = await setup();
    try {
      const created = await createPayment(context.baseUrl, context.token, 'paypal', 'starter');
      expect(created.payment.status).toBe('pending');
      const orderId = created.payment.providerPaymentId;
      expect(orderId).toBe('paypal-order-1');
      const body = paypalEvent(orderId ?? '');
      const webhook = await fetch(`${context.baseUrl}/api/payments/webhooks/paypal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body
      });
      expect(webhook.status).toBe(200);
      expect(context.state.rawBody).toBe(body);
      const state = await getGameState(context.baseUrl, context.token);
      expect(state.player.gold).toBe(context.initialState.player.gold + 100);
      expect(state.player.rubies).toBe(context.initialState.player.rubies);
      const payments = await getPayments(context.baseUrl, context.token);
      expect(payments.find((payment) => payment.id === created.payment.id)?.status).toBe('paid');

      const duplicate = await fetch(`${context.baseUrl}/api/payments/webhooks/paypal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body
      });
      expect(duplicate.status).toBe(200);
      const afterDuplicate = await getGameState(context.baseUrl, context.token);
      expect(afterDuplicate.player.gold).toBe(state.player.gold);
      expect(afterDuplicate.player.rubies).toBe(state.player.rubies);
    } finally {
      await context.close();
    }
  });

  it('rejects an unverified PayPal webhook without crediting rewards', async () => {
    const context = await setup();
    try {
      const created = await createPayment(context.baseUrl, context.token, 'paypal', 'starter');
      context.state.paypalValid = false;
      const response = await fetch(`${context.baseUrl}/api/payments/webhooks/paypal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: paypalEvent(created.payment.providerPaymentId ?? '')
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'invalidWebhook' });
      const state = await getGameState(context.baseUrl, context.token);
      expect(state.player.gold).toBe(context.initialState.player.gold);
      const payments = await getPayments(context.baseUrl, context.token);
      expect(payments.find((payment) => payment.id === created.payment.id)?.status).toBe('pending');
    } finally {
      await context.close();
    }
  });

  it('credits GoPay rubies once through the HTTP notification flow', async () => {
    const context = await setup();
    try {
      const created = await createPayment(context.baseUrl, context.token, 'gopay', 'ruby-starter');
      expect(created.payment.rewardCurrency).toBe('rubies');
      expect(created.payment.rubyReward).toBe(10);
      const notify = () => fetch(`${context.baseUrl}/api/payments/webhooks/gopay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId: created.payment.providerPaymentId })
      });
      const notification = await notify();
      expect(notification.status).toBe(200);
      const state = await getGameState(context.baseUrl, context.token);
      expect(state.player.rubies).toBe(context.initialState.player.rubies + 10);
      expect(state.player.gold).toBe(context.initialState.player.gold);
      const payments = await getPayments(context.baseUrl, context.token);
      expect(payments.find((payment) => payment.id === created.payment.id)?.status).toBe('paid');

      expect((await notify()).status).toBe(200);
      const afterDuplicate = await getGameState(context.baseUrl, context.token);
      expect(afterDuplicate.player.rubies).toBe(state.player.rubies);
      expect(afterDuplicate.player.gold).toBe(state.player.gold);
    } finally {
      await context.close();
    }
  });

  it('does not credit GoPay when the provider amount differs', async () => {
    const context = await setup();
    try {
      const created = await createPayment(context.baseUrl, context.token, 'gopay', 'starter');
      context.state.gopayAmount = created.payment.amountCzk + 1;
      const response = await fetch(`${context.baseUrl}/api/payments/webhooks/gopay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId: created.payment.providerPaymentId })
      });
      expect(response.status).toBe(200);
      const state = await getGameState(context.baseUrl, context.token);
      expect(state.player.gold).toBe(context.initialState.player.gold);
      expect(state.player.rubies).toBe(context.initialState.player.rubies);
      const payments = await getPayments(context.baseUrl, context.token);
      expect(payments.find((payment) => payment.id === created.payment.id)?.status).toBe('pending');
    } finally {
      await context.close();
    }
  });
});
