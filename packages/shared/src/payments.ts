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

export function getPaymentPackage(packageId: string): PaymentPackage | undefined {
  return paymentPackages.find((item) => item.id === packageId);
}
