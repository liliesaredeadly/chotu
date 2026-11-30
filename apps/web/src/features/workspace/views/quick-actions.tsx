import { Icon, type IconName } from '@/components/icon';
import type { Copy } from '@/lib/i18n';

export type QuickAction = 'udhaar' | 'payment' | 'balance' | 'customers' | 'share' | 'reports';
export function QuickActions({
  copy,
  onAction,
  disabled = false,
}: {
  copy: Copy;
  onAction: (action: QuickAction) => void;
  disabled?: boolean;
}) {
  const actions: { action: QuickAction; label: string; hint: string; icon: IconName }[] = [
    { action: 'udhaar', label: copy.addUdhaar, hint: copy.addUdhaarHint, icon: 'plus' },
    { action: 'payment', label: copy.recordPayment, hint: copy.recordPaymentHint, icon: 'wallet' },
    { action: 'balance', label: copy.checkBalance, hint: copy.checkBalanceHint, icon: 'search' },
    {
      action: 'customers',
      label: copy.viewCustomers,
      hint: copy.viewCustomersHint,
      icon: 'customers',
    },
    { action: 'share', label: copy.shareLedger, hint: copy.shareLedgerHint, icon: 'whatsapp' },
    {
      action: 'reports',
      label: copy.businessReports,
      hint: copy.businessReportsHint,
      icon: 'reports',
    },
  ];
  return (
    <section className="quick-actions-panel" aria-labelledby="quick-actions-title">
      <div className="section-heading">
        <div>
          <h2 id="quick-actions-title">{copy.quickActions}</h2>
          <p>{copy.quickActionsHint}</p>
        </div>
      </div>
      <div className="quick-actions-grid">
        {actions.map((item) => (
          <button
            type="button"
            key={item.action}
            className={`quick-action quick-${item.action}`}
            onClick={() => onAction(item.action)}
            disabled={disabled && (item.action === 'udhaar' || item.action === 'payment')}
          >
            <span className="quick-action-icon">
              <Icon name={item.icon} size={23} />
            </span>
            <span className="quick-action-label">{item.label}</span>
            <span className="quick-action-hint">{item.hint}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
