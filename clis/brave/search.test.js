import { describe, it, expect, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { getRegistry } from '@jackwener/opencli/registry';
import './search.js';

const command = getRegistry().get('brave/search');

function createPage(html) {
  const dom = new JSDOM(html, {
    url: 'https://search.brave.com/search?q=rustlang',
    runScripts: 'outside-only',
  });
  return {
    dom,
    page: {
      goto: vi.fn(async (url) => dom.reconfigure({ url })),
      wait: vi.fn().mockResolvedValue(undefined),
      evaluate: vi.fn(async (source) => dom.window.eval(source)),
    },
  };
}

describe('brave search', () => {
  it('resolves same-origin relative result redirects', async () => {
    const { dom, page } = createPage(`
      <div class="snippet">
        <div class="search-snippet-title">Rust language</div>
        <div class="generic-snippet"><div class="content">The Rust programming language.</div></div>
        <div class="result-content"><a href="/go/v1#encoded-payload">Open result</a></div>
      </div>
    `);

    try {
      const rows = await command.func(page, { keyword: 'rustlang', limit: 3, offset: 0 });
      expect(rows).toEqual([{
        rank: 1,
        title: 'Rust language',
        url: 'https://search.brave.com/go/v1#encoded-payload',
        snippet: 'The Rust programming language.',
      }]);
    } finally {
      dom.window.close();
    }
  });

  it('does not turn protocol-relative external links into Brave redirects', async () => {
    const { dom, page } = createPage(`
      <div class="snippet">
        <div class="search-snippet-title">External result</div>
        <div class="generic-snippet"><div class="content">External content.</div></div>
        <div class="result-content"><a href="//attacker.example/path">Open result</a></div>
      </div>
    `);

    try {
      await expect(command.func(page, { keyword: 'rustlang', limit: 3, offset: 0 }))
        .rejects.toMatchObject({ code: 'EMPTY_RESULT' });
    } finally {
      dom.window.close();
    }
  });
});
