import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Pagination } from '../src/components/ui';

test('an out-of-range customer page still offers a recovery control', () => {
  const markup = renderToStaticMarkup(
    createElement(Pagination, {
      offset: 20,
      total: 20,
      limit: 20,
      previous: 'Previous',
      next: 'Next',
      page: 'Page',
      of: 'of',
      onChange: () => {},
    }),
  );
  assert.match(markup, /Previous/);
  assert.doesNotMatch(markup, /Page 2 of 1/);
});
