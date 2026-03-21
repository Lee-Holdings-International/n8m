/**
 * Security: L2 — Sensitive data in error logs (n8n.service.ts)
 *
 * Red phase: request() logs the full API error body to console.error, which
 * may contain tokens, credentials, or PII from n8n's error responses.
 * The fix: truncate error body in logs (thrown error for user is unchanged).
 */
import { expect } from 'chai';
import { N8nService } from '../../src/services/n8n.service.js';

function resetSingleton() {
  (N8nService as any).instance = undefined;
}

describe('Security – L2: error logs must not expose full API response body', () => {
  let errorLogs: string[];
  let originalError: typeof console.error;
  let originalFetch: typeof global.fetch;

  beforeEach(() => {
    resetSingleton();
    errorLogs = [];
    originalError = console.error;
    console.error = (...args: unknown[]) => { errorLogs.push(args.join(' ')); };
    originalFetch = global.fetch;

    // Simulate n8n returning a large error response with a secret beyond position 200
    const padding = 'x'.repeat(210); // ensure secret falls after truncation point
    const sensitiveBody = JSON.stringify({
      message: 'Unauthorized',
      detail: padding,
      token: 'eyJhbGciOiJIUzI1NiJ9.secretPayload.signature',
    });
    global.fetch = async (): Promise<Response> => ({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      text: async () => sensitiveBody,
    } as unknown as Response);
  });

  afterEach(() => {
    console.error = originalError;
    global.fetch = originalFetch;
    resetSingleton();
  });

  it('should not log more than 200 characters of the error body', async () => {
    const svc = N8nService.getInstance();
    try {
      await (svc as any).request('/workflows');
    } catch {
      // expected
    }
    const errorBodyLog = errorLogs.find(l => l.includes('n8n Error Body'));
    expect(errorBodyLog, 'expected an "n8n Error Body" log line').to.exist;
    // The body portion logged must be truncated (≤ 200 chars of body + label overhead)
    expect(errorBodyLog!.length).to.be.lessThan(300);
    // The secret that falls after position 200 must not appear in the truncated log
    expect(errorBodyLog).to.not.include('eyJhbGciOiJIUzI1NiJ9.secretPayload');
  });
});
