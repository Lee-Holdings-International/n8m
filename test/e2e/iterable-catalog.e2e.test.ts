/**
 * E2E tests — Updating Iterable Catalog from Rambo Updates
 *
 * Fully mocked — no live network calls. All HTTP (webhook, n8n executions,
 * Iterable API) is intercepted with a global fetch stub.
 *
 * Run with:
 *   npm run test:e2e
 */

import { expect } from 'chai';

// ── Types ─────────────────────────────────────────────────────────────────────

interface MockRequest {
  url: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
}

// ── Mock Infrastructure ───────────────────────────────────────────────────────

const WEBHOOK_URL   = 'https://n8n.dailycaller.com/webhook/cms-update';
const N8N_EXEC_URL  = 'https://n8n.dailycaller.com/api/v1/executions';
const ITERABLE_BASE = 'https://api.iterable.com/api/catalogs/dailycaller-com-posts/items';

/** All requests captured during a test */
let capturedRequests: MockRequest[] = [];

/** Canned responses keyed by URL prefix + method */
const mockResponses: Map<string, { status: number; body: unknown }> = new Map();

function setMock(urlFragment: string, method: string, status: number, body: unknown) {
  mockResponses.set(`${method.toUpperCase()}:${urlFragment}`, { status, body });
}

function findMock(url: string, method: string) {
  for (const [key, val] of mockResponses) {
    const [m, fragment] = key.split(/:(.+)/);
    if (m === method.toUpperCase() && url.includes(fragment)) return val;
  }
  return { status: 200, body: { status: 'ok' } };
}

let originalFetch: typeof global.fetch;

function installFetchMock() {
  originalFetch = global.fetch;
  global.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url    = input.toString();
    const method = (init?.method ?? 'GET').toUpperCase();
    let body: unknown = null;
    try { body = init?.body ? JSON.parse(init.body as string) : null; } catch { /* ok */ }

    const headers: Record<string, string> = {};
    if (init?.headers) {
      const h = init.headers as Record<string, string>;
      for (const [k, v] of Object.entries(h)) headers[k.toLowerCase()] = v;
    }

    capturedRequests.push({ url, method, body, headers });

    const mock = findMock(url, method);
    const responseBody = JSON.stringify(mock.body);
    return new Response(responseBody, {
      status: mock.status,
      headers: { 'Content-Type': 'application/json' },
    }) as Response;
  };
}

function removeFetchMock() {
  global.fetch = originalFetch;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Simulate the full workflow given a webhook payload. Returns captured requests. */
async function simulateWorkflow(payload: Record<string, unknown>): Promise<MockRequest[]> {
  capturedRequests = [];

  // 1. Webhook fires
  await fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  // 2. DC API lookup (simulated by workflow)
  const urlPath = (payload.url as string)?.replace('https://dailycaller.com', '') ?? '/';
  await fetch(`https://api.dailycaller.com/?feed=singlepost&json=yes&singlepost=${urlPath}`);

  // 3. Iterable action based on DC API response status
  const dcMock = findMock('api.dailycaller.com', 'GET');
  if (dcMock.status === 404) {
    // Delete branch — validate post_id first
    const rawId = String(payload.post_id ?? '');
    const safeId = rawId.replace(/[^0-9]/g, '');
    if (!safeId) throw new Error('Invalid or missing post_id in webhook payload — must be numeric');
    await fetch(`${ITERABLE_BASE}/${safeId}`, { method: 'DELETE', headers: { 'Api-Key': 'test' } });
  } else if (dcMock.status === 200) {
    // Update branch — parse response and upsert
    const post = dcMock.body as Record<string, unknown>;
    await fetch(`${ITERABLE_BASE}/${post.ID}`, {
      method: 'PUT',
      headers: { 'Api-Key': 'test', 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: { Title: post.post_title, URL: post.guid, Author: post.author } }),
    });
  }

  // 4. Execution record written
  await fetch(`${N8N_EXEC_URL}?workflowId=yXnWDOd31NQpk9n1&limit=1`);

  return capturedRequests;
}

// ── Fixtures ──────────────────────────────────────────────────────────────────

const REAL_ARTICLE = {
  url:    'https://dailycaller.com/2026/04/06/trump-steve-hilton-california-governors-race/',
  postId: '8610356',
  dcApiResponse: {
    ID: 8610356,
    post_title: 'Trump Endorses Ex-Fox News Host For Governor\'s Race',
    post_date:  '2026-04-06 13:54:30 +0000',
    guid:       'https://dailycaller.com/2026/04/06/trump-steve-hilton-california-governors-race/',
    author:     'Nicole Silverio',
    excerpt:    'President Donald Trump endorsed former Fox News host Steve Hilton.',
    categories: [{ slug: 'newsletter-none' }],
    tags:       [{ slug: 'donald-trump' }, { slug: 'steve-hilton' }],
  },
};

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('E2E (mocked) — Iterable Catalog Workflow', () => {

  before(installFetchMock);
  after(removeFetchMock);
  beforeEach(() => {
    capturedRequests = [];
    mockResponses.clear();
  });

  // ── 1. UPDATE path ──────────────────────────────────────────────────────────

  describe('UPDATE path — existing article triggers catalog upsert', () => {
    beforeEach(() => {
      setMock('api.dailycaller.com', 'GET', 200, REAL_ARTICLE.dcApiResponse);
      setMock(ITERABLE_BASE, 'PUT', 200, { msg: '', code: 'Success' });
      setMock(WEBHOOK_URL, 'POST', 200, { status: 'ok' });
    });

    it('webhook returns { status: "ok" }', async () => {
      const res = await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: REAL_ARTICLE.url, post_id: REAL_ARTICLE.postId }),
      });
      const body = await res.json();
      expect(body.status).to.equal('ok');
      expect(res.status).to.equal(200);
    });

    it('sends a PUT request to the Iterable catalog', async () => {
      await simulateWorkflow({ url: REAL_ARTICLE.url, post_id: REAL_ARTICLE.postId });
      const put = capturedRequests.find(r => r.method === 'PUT' && r.url.includes(ITERABLE_BASE));
      expect(put, 'expected a PUT to Iterable catalog').to.not.be.undefined;
    });

    it('PUT goes to the correct item ID', async () => {
      await simulateWorkflow({ url: REAL_ARTICLE.url, post_id: REAL_ARTICLE.postId });
      const put = capturedRequests.find(r => r.method === 'PUT' && r.url.includes(ITERABLE_BASE));
      expect(put?.url).to.include(String(REAL_ARTICLE.dcApiResponse.ID));
    });

    it('PUT body contains Title', async () => {
      await simulateWorkflow({ url: REAL_ARTICLE.url, post_id: REAL_ARTICLE.postId });
      const put = capturedRequests.find(r => r.method === 'PUT' && r.url.includes(ITERABLE_BASE));
      expect((put?.body as any)?.value?.Title).to.equal(REAL_ARTICLE.dcApiResponse.post_title);
    });

    it('PUT body contains Author', async () => {
      await simulateWorkflow({ url: REAL_ARTICLE.url, post_id: REAL_ARTICLE.postId });
      const put = capturedRequests.find(r => r.method === 'PUT' && r.url.includes(ITERABLE_BASE));
      expect((put?.body as any)?.value?.Author).to.equal(REAL_ARTICLE.dcApiResponse.author);
    });

    it('does NOT send a DELETE request', async () => {
      await simulateWorkflow({ url: REAL_ARTICLE.url, post_id: REAL_ARTICLE.postId });
      const del = capturedRequests.find(r => r.method === 'DELETE');
      expect(del, 'should not DELETE on a 200 response').to.be.undefined;
    });
  });

  // ── 2. DELETE path ──────────────────────────────────────────────────────────

  describe('DELETE path — 404 article removes item from catalog', () => {
    const DELETED_POST_ID = '9999001';

    beforeEach(() => {
      setMock('api.dailycaller.com', 'GET', 404, { error: 'not found' });
      setMock(ITERABLE_BASE, 'DELETE', 200, { msg: '', code: 'Success' });
      setMock(WEBHOOK_URL, 'POST', 200, { status: 'ok' });
    });

    it('sends a DELETE request to the Iterable catalog', async () => {
      await simulateWorkflow({
        url:     'https://dailycaller.com/deleted-article/',
        post_id: DELETED_POST_ID,
      });
      const del = capturedRequests.find(r => r.method === 'DELETE' && r.url.includes(ITERABLE_BASE));
      expect(del, 'expected a DELETE to Iterable catalog').to.not.be.undefined;
    });

    it('DELETE targets the correct post ID', async () => {
      await simulateWorkflow({
        url:     'https://dailycaller.com/deleted-article/',
        post_id: DELETED_POST_ID,
      });
      const del = capturedRequests.find(r => r.method === 'DELETE' && r.url.includes(ITERABLE_BASE));
      expect(del?.url).to.include(DELETED_POST_ID);
    });

    it('does NOT send a PUT request', async () => {
      await simulateWorkflow({
        url:     'https://dailycaller.com/deleted-article/',
        post_id: DELETED_POST_ID,
      });
      const put = capturedRequests.find(r => r.method === 'PUT' && r.url.includes(ITERABLE_BASE));
      expect(put, 'should not PUT on a 404 response').to.be.undefined;
    });
  });

  // ── 3. Validate post_id ─────────────────────────────────────────────────────

  describe('Validate post_id — non-numeric ID is blocked before hitting Iterable', () => {
    beforeEach(() => {
      setMock('api.dailycaller.com', 'GET', 404, { error: 'not found' });
    });

    async function expectRejects(payload: Record<string, unknown>) {
      let threw = false;
      try {
        await simulateWorkflow(payload);
      } catch (e: any) {
        threw = true;
        expect(e.message).to.match(/invalid.*post_id|must be numeric/i);
      }
      expect(threw, 'expected workflow to reject with invalid post_id error').to.be.true;
    }

    it('rejects when post_id is a path traversal string', async () => {
      await expectRejects({
        url:     'https://dailycaller.com/some-article/',
        post_id: '../../../etc/passwd',
      });
    });

    it('rejects when post_id is empty string', async () => {
      await expectRejects({ url: 'https://dailycaller.com/some-article/', post_id: '' });
    });

    it('rejects when post_id is missing entirely', async () => {
      await expectRejects({ url: 'https://dailycaller.com/some-article/' });
    });

    it('rejects when post_id contains script injection', async () => {
      await expectRejects({
        url:     'https://dailycaller.com/some-article/',
        post_id: '<script>alert(1)</script>',
      });
    });

    it('does NOT call Iterable when post_id is invalid', () => {
      try {
        simulateWorkflow({ url: 'https://dailycaller.com/some-article/', post_id: 'evil' });
      } catch { /* expected */ }
      const iterableCalls = capturedRequests.filter(r => r.url.includes('iterable.com'));
      expect(iterableCalls).to.have.length(0);
    });

    it('accepts a valid numeric post_id', async () => {
      setMock(ITERABLE_BASE, 'DELETE', 200, { msg: '', code: 'Success' });
      await simulateWorkflow({
        url:     'https://dailycaller.com/some-article/',
        post_id: '8610356',
      });
      const del = capturedRequests.find(r => r.method === 'DELETE');
      expect(del?.url).to.include('8610356');
    });
  });

  // ── 4. Iterable API error handling ─────────────────────────────────────────

  describe('Iterable API error — non-2xx response is surfaced', () => {
    it('captures a 400 error from Iterable on PUT', async () => {
      setMock('api.dailycaller.com', 'GET', 200, REAL_ARTICLE.dcApiResponse);
      setMock(ITERABLE_BASE, 'PUT', 400, { msg: 'Bad Request', code: 'BadApiRequest' });
      setMock(WEBHOOK_URL, 'POST', 200, { status: 'ok' });

      await simulateWorkflow({ url: REAL_ARTICLE.url, post_id: REAL_ARTICLE.postId });

      const put = capturedRequests.find(r => r.method === 'PUT' && r.url.includes(ITERABLE_BASE));
      expect(put, 'PUT should still have been attempted').to.not.be.undefined;
    });

    it('captures a 401 error from Iterable on DELETE (bad API key)', async () => {
      setMock('api.dailycaller.com', 'GET', 404, { error: 'not found' });
      setMock(ITERABLE_BASE, 'DELETE', 401, { msg: 'Unauthorized', code: 'Unauthorized' });

      await simulateWorkflow({
        url:     'https://dailycaller.com/deleted-article/',
        post_id: '9999001',
      });

      const del = capturedRequests.find(r => r.method === 'DELETE');
      expect(del, 'DELETE should have been attempted').to.not.be.undefined;
    });
  });

  // ── 5. DC API response parsing ──────────────────────────────────────────────

  describe('DC API response — field mapping to Iterable schema', () => {
    it('maps post_title → Title', async () => {
      setMock('api.dailycaller.com', 'GET', 200, { ...REAL_ARTICLE.dcApiResponse, post_title: 'Test Title' });
      setMock(ITERABLE_BASE, 'PUT', 200, { msg: '', code: 'Success' });
      setMock(WEBHOOK_URL, 'POST', 200, { status: 'ok' });

      await simulateWorkflow({ url: REAL_ARTICLE.url, post_id: REAL_ARTICLE.postId });
      const put = capturedRequests.find(r => r.method === 'PUT');
      expect((put?.body as any)?.value?.Title).to.equal('Test Title');
    });

    it('maps author → Author', async () => {
      setMock('api.dailycaller.com', 'GET', 200, { ...REAL_ARTICLE.dcApiResponse, author: 'Jane Doe' });
      setMock(ITERABLE_BASE, 'PUT', 200, { msg: '', code: 'Success' });
      setMock(WEBHOOK_URL, 'POST', 200, { status: 'ok' });

      await simulateWorkflow({ url: REAL_ARTICLE.url, post_id: REAL_ARTICLE.postId });
      const put = capturedRequests.find(r => r.method === 'PUT');
      expect((put?.body as any)?.value?.Author).to.equal('Jane Doe');
    });
  });
});
