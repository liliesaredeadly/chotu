import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AssistantWelcome } from '../src/features/workspace/views/assistant-welcome';
import { dictionaries } from '../src/lib/i18n';

test('the signed-out microphone is an actionable, named button for sign-in or setup', () => {
  for (const requiresSetup of [false, true]) {
    const markup = renderToStaticMarkup(
      createElement(AssistantWelcome, {
        copy: dictionaries.en,
        requiresSetup,
        loading: false,
        onGate: () => {},
      }),
    );
    assert.match(markup, /<button[^>]*class="assistant-gate-mic"/);
    assert.match(
      markup,
      requiresSetup
        ? /class="assistant-gate-mic"[^>]*aria-label="View setup"/
        : /class="assistant-gate-mic"[^>]*aria-label="Sign in"/,
    );
    assert.doesNotMatch(markup, /<span[^>]*class="assistant-gate-mic"/);
  }
});

test('the sign-in microphone waits for authentication initialization', () => {
  const markup = renderToStaticMarkup(
    createElement(AssistantWelcome, {
      copy: dictionaries.hi,
      requiresSetup: false,
      loading: true,
      onGate: () => {},
    }),
  );
  assert.match(markup, /<button[^>]*class="assistant-gate-mic"[^>]*disabled=""/);
});
