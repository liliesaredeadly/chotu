import { ChotuMascot } from '@/components/chotu-mascot';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui';
import type { Copy } from '@/lib/i18n';

export function AssistantWelcome({
  copy,
  requiresSetup,
  loading,
  onGate,
}: {
  copy: Copy;
  requiresSetup: boolean;
  loading: boolean;
  onGate: () => void;
}) {
  return (
    <section className="surface assistant-welcome" aria-labelledby="assistant-welcome-title">
      <div className="assistant-intro">
        <ChotuMascot size="medium" />
        <div>
          <span className="eyebrow">{copy.assistantName}</span>
          <h2 id="assistant-welcome-title">{copy.voicePrompt}</h2>
        </div>
      </div>
      <div className="assistant-welcome-prompt">
        <button
          className="assistant-gate-mic"
          type="button"
          aria-label={requiresSetup ? copy.setupAction : copy.signin}
          onClick={onGate}
          disabled={loading}
        >
          <Icon name="mic" size={32} />
        </button>
        <p>{requiresSetup ? copy.assistantSetup : copy.assistantPrivate}</p>
        <Button onClick={onGate} disabled={loading}>
          {requiresSetup ? copy.setupAction : copy.signin}
          <Icon name="chevron" size={17} />
        </Button>
      </div>
      <p className="assistant-languages">
        हिन्दी <span>·</span> বাংলা <span>·</span> English <span>·</span> Hinglish
      </p>
    </section>
  );
}
