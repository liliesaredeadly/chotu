import type { Readiness } from '@chotu/contracts';
import { Icon } from '@/components/icon';
import { ChotuMascot } from '@/components/chotu-mascot';
import { Button } from '@/components/ui';
import type { Copy } from '@/lib/i18n';

interface SettingsViewProps {
  copy: Copy;
  health: Readiness | null;
  healthBusy: boolean;
  authConfigured: boolean;
  signedIn: boolean;
  accountLabel?: string;
  signoutBusy: boolean;
  onRefresh: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function SettingsView({
  copy,
  health,
  healthBusy,
  authConfigured,
  signedIn,
  accountLabel,
  signoutBusy,
  onRefresh,
  onSignIn,
  onSignOut,
}: SettingsViewProps) {
  return (
    <div className="settings-grid">
      <section className="surface settings-card">
        <div className="section-heading">
          <h2>{copy.services}</h2>
          <Button
            variant="ghost"
            className="icon-button"
            aria-label={copy.refresh}
            onClick={onRefresh}
            busy={healthBusy}
          >
            <Icon name="refresh" />
          </Button>
        </div>
        <ul className="connection-list">
          <li>
            <span>
              <Icon name="book" />
              {copy.serviceApi}
            </span>
            <strong>{healthBusy ? copy.checking : health ? copy.ready : copy.unavailable}</strong>
          </li>
          <li>
            <span>
              <Icon name="settings" />
              {copy.serviceDb}
            </span>
            <strong>
              {health?.checks.database === 'ok'
                ? copy.ready
                : health?.checks.database === 'not_configured'
                  ? copy.unconfigured
                  : copy.unavailable}
            </strong>
          </li>
          <li>
            <span>
              <Icon name="shield" />
              {copy.serviceAuth}
            </span>
            <strong>
              {authConfigured && health?.checks.auth === 'configured'
                ? copy.authConfigured
                : copy.unconfigured}
            </strong>
          </li>
        </ul>
        <div className="setup-instructions">
          <h3>
            {health?.status === 'ready' && authConfigured ? copy.bookSafe : copy.setupStepsTitle}
          </h3>
          <p>
            {health?.status === 'ready' && authConfigured ? copy.bookSafeHint : copy.setupSteps}
          </p>
        </div>
        {authConfigured && !signedIn && <Button onClick={onSignIn}>{copy.signin}</Button>}
        {signedIn && (
          <div className="account-bar">
            <span>{accountLabel || copy.shop}</span>
            <Button variant="secondary" busy={signoutBusy} onClick={onSignOut}>
              <Icon name="logout" size={18} />
              {copy.signout}
            </Button>
          </div>
        )}
      </section>
      <section className="quick-card future-card">
        <ChotuMascot size="large" />
        <h2>{copy.futureTitle}</h2>
        <p>{copy.futureHint}</p>
        <div className="privacy-note">
          <Icon name="shield" size={16} />
          <span>{copy.privateHint}</span>
        </div>
      </section>
    </div>
  );
}
