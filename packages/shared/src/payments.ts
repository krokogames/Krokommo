export type PaymentProvider = 'paypal' | 'gopay';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled';

export interface PaymentPackage {
  id: string;
  amountCzk: number;
  goldReward: number;
}

export const paymentPackages: PaymentPackage[] = [
  { id: 'starter', amountCzk: 100, goldReward: 100 },
  { id: 'warrior', amountCzk: 250, goldReward: 275 },
  { id: 'champion', amountCzk: 500, goldReward: 600 }
];

export interface PaymentRecord {
  id: string;
  userId: string;
  provider: PaymentProvider;
  packageId: string;
  amountCzk: number;
  currency: 'CZK';
  goldReward: number;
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

export interface PaymentSettings {
  providers: Record<PaymentProvider, boolean>;
  packages: PaymentPackage[];
}

export interface AdminPaymentSettings {
  settings: PaymentSettings;
  configuredProviders: PaymentProvider[];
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
