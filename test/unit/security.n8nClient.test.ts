/**
 * Security: C2 — Insecure HTTP URL warning
 *
 * Red phase: N8nClient currently does NOT warn when a remote http:// URL is
 * supplied.  These tests MUST FAIL until the patch is applied.
 */
import { expect } from 'chai';
import { N8nClient } from '../../src/utils/n8nClient.js';

describe('Security – C2: insecure HTTP URL warning', () => {
  let warnings: string[];
  let originalWarn: typeof console.warn;

  beforeEach(() => {
    warnings = [];
    originalWarn = console.warn;
    console.warn = (...args: unknown[]) => { warnings.push(args.join(' ')); };
  });

  afterEach(() => {
    console.warn = originalWarn;
  });

  it('should warn when a remote http:// URL is used (MITM risk)', () => {
    new N8nClient({ apiUrl: 'http://n8n.example.com/api/v1', apiKey: 'key' });
    const warned = warnings.some(w => /insecure/i.test(w) && /http:\/\//i.test(w));
    expect(warned, 'expected a console.warn about insecure http://').to.be.true;
  });

  it('should NOT warn for https:// remote URL', () => {
    new N8nClient({ apiUrl: 'https://n8n.example.com/api/v1', apiKey: 'key' });
    const warned = warnings.some(w => /insecure/i.test(w) && /http:\/\//i.test(w));
    expect(warned, 'should not warn for https://').to.be.false;
  });

  it('should NOT warn for http://localhost (local dev is safe)', () => {
    new N8nClient({ apiUrl: 'http://localhost:5678/api/v1', apiKey: 'key' });
    const warned = warnings.some(w => /insecure/i.test(w) && /http:\/\//i.test(w));
    expect(warned, 'localhost http:// should not trigger warning').to.be.false;
  });

  it('should NOT warn for http://127.0.0.1 (loopback is safe)', () => {
    new N8nClient({ apiUrl: 'http://127.0.0.1:5678/api/v1', apiKey: 'key' });
    const warned = warnings.some(w => /insecure/i.test(w) && /http:\/\//i.test(w));
    expect(warned, '127.0.0.1 http:// should not trigger warning').to.be.false;
  });
});
