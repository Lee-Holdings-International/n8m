/**
 * Security: H1 — 'no-key' placeholder fallback in AIService.getClient()
 *
 * Red phase: currently getClient() falls back to the string 'no-key' when
 * apiKey is empty, silently sending an invalid key in every request.
 * The patched code should throw a descriptive error instead.
 */
import { expect } from 'chai';
import { AIService } from '../../src/services/ai.service.js';

function resetSingleton() {
  (AIService as any).instance = undefined;
}

describe('Security – H1: missing API key must throw, not use placeholder', () => {
  const originalEnv: NodeJS.ProcessEnv = {};

  beforeEach(() => {
    resetSingleton();
    // stash and clear all relevant env vars so no key is set
    for (const k of ['AI_API_KEY', 'GEMINI_API_KEY', 'OPENAI_API_KEY']) {
      originalEnv[k] = process.env[k];
      delete process.env[k];
    }
    // force a non-anthropic provider so getClient() path is exercised
    originalEnv['AI_PROVIDER'] = process.env['AI_PROVIDER'];
    process.env['AI_PROVIDER'] = 'openai';
  });

  afterEach(() => {
    for (const k of ['AI_API_KEY', 'GEMINI_API_KEY', 'OPENAI_API_KEY', 'AI_PROVIDER']) {
      if (originalEnv[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = originalEnv[k];
      }
    }
    resetSingleton();
  });

  it('should throw a descriptive error when no API key is configured', () => {
    const service = AIService.getInstance();
    // Force apiKey to empty to simulate missing key (bypasses config file fallback)
    (service as any).apiKey = '';
    expect(() => (service as any).getClient('openai')).to.throw(/api key/i);
  });

  it('should NOT use the string "no-key" as a fallback API key', () => {
    const service = AIService.getInstance();
    // Force apiKey to empty to simulate missing key
    (service as any).apiKey = '';
    let threwOrUsedRealKey = false;
    try {
      const client = (service as any).getClient('openai');
      // If it didn't throw, verify the apiKey is not the placeholder
      const apiKey: string = (client as any).apiKey ?? '';
      threwOrUsedRealKey = apiKey !== 'no-key';
    } catch {
      threwOrUsedRealKey = true; // throwing is the correct behavior
    }
    expect(threwOrUsedRealKey, 'getClient() must not silently use "no-key"').to.be.true;
  });
});
