import { useCallback, useEffect, useState } from 'react';
import {
  getPaymentReward,
  type PaymentOptions,
  PaymentProvider,
  PaymentStatus,
  TranslationKey
} from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

const statusKeys: Record<PaymentStatus, TranslationKey> = {
  pending: 'paymentStatusPending',
  paid: 'paymentStatusPaid',
  failed: 'paymentStatusFailed',
  cancelled: 'paymentStatusCancelled'
};

function getErrorKey(cause: unknown): TranslationKey {
  if (cause instanceof ApiError) {
    if (cause.code === 'invalidInput' || cause.code === 'paymentsUnavailable' || cause.code === 'paymentProviderError') {
      return cause.code;
    }
  }
  return 'errorGeneric';
}

export function PaymentPanel({ hidden = false }: { hidden?: boolean }) {
  const { t } = useI18n();
  const [options, setOptions] = useState<PaymentOptions | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [approvalUrl, setApprovalUrl] = useState<string | null>(null);
  const [created, setCreated] = useState(false);

  const load = useCallback(async () => {
    const result = await api.getPaymentOptions();
    setOptions(result);
    setError(null);
  }, []);

  useEffect(() => {
    if (!hidden) {
      void load().catch((cause) => setError(getErrorKey(cause)));
    }
  }, [hidden, load]);

  const createPayment = async (provider: PaymentProvider, packageId: string) => {
    setBusy(true);
    setError(null);
    setCreated(false);
    setApprovalUrl(null);
    try {
      const result = await api.createPayment({ provider, packageId });
      setOptions((current) => current ? {
        ...current,
        payments: [result.payment, ...current.payments.filter((payment) => payment.id !== result.payment.id)]
      } : current);
      setApprovalUrl(result.approvalUrl);
      setCreated(true);
    } catch (cause) {
      setError(getErrorKey(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel" hidden={hidden}>
      <h2>{t('payments')}</h2>
      <p className="muted">{t('paymentDescription')}</p>
      {!options ? (
        <p className="muted">{t('connecting')}</p>
      ) : options.providers.length === 0 ? (
        <p className="muted">{t('paymentsUnavailable')}</p>
      ) : (
        <div className="stack">
          {options.providers.map((provider) => (
            <div key={provider}>
              <h3>{t(provider)}</h3>
              <div className="button-row">
                {options.packages.map((paymentPackage) => {
                  const reward = getPaymentReward(paymentPackage);
                  return (
                    <button
                      key={paymentPackage.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void createPayment(provider, paymentPackage.id)}
                    >
                      {reward.currency === 'rubies'
                        ? t('buyRubyPackage', { amount: paymentPackage.amountCzk, rubies: reward.amount })
                        : t('buyPackage', { amount: paymentPackage.amountCzk, gold: reward.amount })}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      {created && approvalUrl && (
        <p className="notice">
          {t('paymentCreated')}{' '}
          <a href={approvalUrl}>{t('continuePayment')}</a>
        </p>
      )}
      {error && <p className="error">{t(error)}</p>}
      <div className="button-row">
        <button type="button" onClick={() => void load().catch((cause) => setError(getErrorKey(cause)))} disabled={busy}>
          {t('refreshPayments')}
        </button>
      </div>
      {options && options.payments.length > 0 && (
        <ul className="battle-list">
          {options.payments.slice(0, 10).map((payment) => {
            const reward = getPaymentReward(payment);
            return (
              <li key={payment.id}>
                <strong>{t(payment.provider)}</strong>
                <span>{payment.amountCzk} CZK · +{reward.amount} {t(reward.currency === 'rubies' ? 'rubies' : 'gold')}</span>
                <small>{t(statusKeys[payment.status])}</small>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
