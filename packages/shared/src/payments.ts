export type PaymentProvider = 'paypal' | 'gopay';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled';

export type PaymentRewardCurrency = 'gold' | 'rubies';

export interface PaymentReward {
  goldReward: number;
  rubyReward?: number;
  rewardCurrency?: PaymentRewardCurrency;
}

export interface PaymentPackage extends PaymentReward {
  id: string;
  amountCzk: number;
}

export const paymentPackages: PaymentPackage[] = [
  { id: 'starter', amountCzk: 100, goldReward: 100 },
  { id: 'warrior', amountCzk: 250, goldReward: 275 },
  { id: 'champion', amountCzk: 500, goldReward: 600 },
  { id: 'ruby-starter', amountCzk: 100, goldReward: 0, rubyReward: 10, rewardCurrency: 'rubies' },
  { id: 'ruby-warrior', amountCzk: 250, goldReward: 0, rubyReward: 30, rewardCurrency: 'rubies' },
  { id: 'ruby-champion', amountCzk: 500, goldReward: 0, rubyReward: 70, rewardCurrency: 'rubies' }
];

export interface PaymentRecord extends PaymentReward {
  id: string;
  userId: string;
  provider: PaymentProvider;
  packageId: string;
  amountCzk: number;
  currency: 'CZK';
  status: PaymentStatus;
  providerPaymentId: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
}

export interface CreatePaymentInput {
  provider: PaymentProvider;
  packageId: string;
}

export interface CreatePaymentResponse {
  payment: PaymentRecord;
  approvalUrl: string;
}

export interface PaymentOptions {
  packages: PaymentPackage[];
  providers: PaymentProvider[];
  payments: PaymentRecord[];
}

export interface PaypalPaymentSettings {
  environment: 'sandbox' | 'live';
  returnUrl: string;
  cancelUrl: string;
}

export interface GopayPaymentSettings {
  environment: 'test' | 'production';
  returnUrl: string;
  notificationUrl: string;
}

export interface PaymentProviderSettings {
  paypal: PaypalPaymentSettings;
  gopay: GopayPaymentSettings;
}

export interface PaymentSettings {
  providers: Record<PaymentProvider, boolean>;
  packages: PaymentPackage[];
  providerSettings?: PaymentProviderSettings;
}

export interface AdminPaymentSettings {
  settings: PaymentSettings & { providerSettings: PaymentProviderSettings };
  configuredProviders: PaymentProvider[];
}

export interface PaymentRewardValue {
  currency: PaymentRewardCurrency;
  amount: number;
}

export function createDefaultPaymentSettings(): PaymentSettings {
  return {
    providers: { paypal: false, gopay: false },
    packages: paymentPackages.map((item) => ({ ...item }))
  };
}

export function getPaymentPackage(
  packageId: string,
  packages: PaymentPackage[] = paymentPackages
): PaymentPackage | undefined {
  return packages.find((item) => item.id === packageId);
}

export function getPaymentReward(reward: PaymentReward): PaymentRewardValue {
  const currency = reward.rewardCurrency ?? ((reward.rubyReward ?? 0) > 0 ? 'rubies' : 'gold');
  return {
    currency,
    amount: currency === 'rubies' ? reward.rubyReward ?? 0 : reward.goldReward
  };
}
