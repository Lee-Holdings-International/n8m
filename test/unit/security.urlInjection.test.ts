/**
 * Security: M1 — URL parameter injection via workflow/execution IDs
 *
 * Red phase: IDs are interpolated directly into fetch URLs without encoding.
 * A crafted ID containing '?' or '#' can alter query strings or fragment.
 */
import { expect } from 'chai';
import { N8nClient } from '../../src/utils/n8nClient.js';

describe('Security – M1: URL injection via workflow/execution IDs', () => {
  let fetchedUrls: string[];
  let originalFetch: typeof global.fetch;

  beforeEach(() => {
    fetchedUrls = [];
    originalFetch = global.fetch;
    // Capture all fetch URLs without making real network calls
    global.fetch = async (input: RequestInfo | URL): Promise<Response> => {
      fetchedUrls.push(input.toString());
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: [], nextCursor: null }),
        text: async () => '{"data":[]}',
      } as unknown as Response;
    };
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  const client = () => new N8nClient({ apiUrl: 'https://n8n.example.com/api/v1', apiKey: 'key' });

  it('workflowId with ? should not inject a query parameter', async () => {
    const maliciousId = 'abc?evil=injected';
    await client().activateWorkflow(maliciousId).catch(() => {});
    const url = fetchedUrls[0] ?? '';
    // The path segment must not turn into a query string
    expect(url).to.not.include('evil=injected');
  });

  it('workflowId with # should not inject a URL fragment', async () => {
    const maliciousId = 'abc#fragment';
    await client().activateWorkflow(maliciousId).catch(() => {});
    const url = fetchedUrls[0] ?? '';
    expect(url).to.not.include('#fragment');
  });

  it('workflowId with / should not traverse path segments', async () => {
    const maliciousId = '../admin';
    await client().activateWorkflow(maliciousId).catch(() => {});
    const url = fetchedUrls[0] ?? '';
    // Must not resolve to /api/admin — id must be encoded or rejected
    expect(url).to.not.match(/\/admin(?:\/|$)/);
  });

  it('executionId with ? should not inject query parameters', async () => {
    const maliciousId = '123?includeData=false&other=evil';
    await client().getExecution(maliciousId).catch(() => {});
    const url = fetchedUrls[0] ?? '';
    expect(url).to.not.include('other=evil');
  });
});
