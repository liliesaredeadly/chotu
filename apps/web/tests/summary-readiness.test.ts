import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SummaryCards } from '../src/features/workspace/views/summary-cards';
import { ReportsView } from '../src/features/workspace/views/reports-view';
import { OverviewView } from '../src/features/workspace/views/overview-view';
import { dictionaries } from '../src/lib/i18n';

test('signed-in missing figures ask for book recovery instead of asking the owner to sign in again', () => {
  for (const [locale, copy] of Object.entries(dictionaries)) {
    const props = { overview: null, copy, locale: locale as 'en' | 'hi', signedIn: true };
    for (const html of [
      renderToStaticMarkup(createElement(SummaryCards, props)),
      renderToStaticMarkup(createElement(ReportsView, { ...props, onOpenLedger() {} })),
      renderToStaticMarkup(
        createElement(OverviewView, {
          ...props,
          busy: false,
          canWrite: false,
          assistant: null,
          onAction() {},
          onNavigate() {},
        }),
      ),
    ]) {
      assert.ok(html.includes(copy.figuresUnavailable));
      assert.equal(html.includes(copy.privateNote), false);
      assert.equal(html.includes(copy.noEntriesHint), false);
      assert.equal((html.match(/summary-number">—/g) || []).length, 4);
    }
  }
});

test('signed-out missing figures retain the sign-in guidance', () => {
  const copy = dictionaries.en;
  const html = renderToStaticMarkup(
    createElement(SummaryCards, {
      overview: null,
      copy,
      locale: 'en',
      signedIn: false,
    }),
  );
  assert.ok(html.includes(copy.privateNote));
  assert.equal(html.includes(copy.figuresUnavailable), false);
});

test('a connected empty ledger displays genuine zero totals rather than unavailable figures', () => {
  const copy = dictionaries.en;
  const html = renderToStaticMarkup(
    createElement(SummaryCards, {
      overview: {
        summary: {
          outstandingPaise: 0,
          todayUdhaarPaise: 0,
          receivedThisMonthPaise: 0,
          customerCount: 0,
        },
        recentEntries: [],
      },
      copy,
      locale: 'en',
      signedIn: true,
    }),
  );
  assert.ok(html.includes('₹0'));
  assert.equal(html.includes(copy.figuresUnavailable), false);
  assert.equal((html.match(/summary-number">—/g) || []).length, 0);
  const overviewHtml = renderToStaticMarkup(
    createElement(OverviewView, {
      overview: {
        summary: {
          outstandingPaise: 0,
          todayUdhaarPaise: 0,
          receivedThisMonthPaise: 0,
          customerCount: 0,
        },
        recentEntries: [],
      },
      copy,
      locale: 'en',
      signedIn: true,
      busy: false,
      canWrite: true,
      assistant: null,
      onAction() {},
      onNavigate() {},
    }),
  );
  assert.ok(overviewHtml.includes(copy.noEntriesHint));
  assert.equal(overviewHtml.includes(copy.figuresUnavailable), false);
});
