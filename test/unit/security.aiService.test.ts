/**
 * Security: H1 — 'no-key' placeholder fallback in AIService.getClient()
 * Security: H2 — malformed config.json is silently swallowed with no warning
 */
import { expect } from 'chai';
import fs from 'fs';
import os from 'os';
import path from 'path';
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

describe('Security – M1: AI_BASE_URL must be validated to prevent SSRF', () => {
  function resetSingleton() { (AIService as any).instance = undefined; }

  beforeEach(() => {
    resetSingleton();
    process.env.AI_API_KEY = 'test-key';
  });

  afterEach(() => {
    delete process.env.AI_API_KEY;
    delete process.env.AI_BASE_URL;
    delete process.env.AI_PROVIDER;
    resetSingleton();
  });

  it('warns when AI_BASE_URL is a non-HTTPS URL (SSRF / MITM risk)', () => {
    const warns: string[] = [];
    const orig = console.warn;
    console.warn = (...a: unknown[]) => warns.push(a.join(' '));
    process.env.AI_BASE_URL = 'http://evil-attacker.com/v1';
    AIService.getInstance();
    console.warn = orig;
    expect(warns.some(w => /insecure|http:\/\//i.test(w)), 'should warn about insecure baseURL').to.be.true;
  });

  it('does not warn when AI_BASE_URL is HTTPS', () => {
    const warns: string[] = [];
    const orig = console.warn;
    console.warn = (...a: unknown[]) => warns.push(a.join(' '));
    process.env.AI_BASE_URL = 'https://my-proxy.example.com/v1';
    AIService.getInstance();
    console.warn = orig;
    const ssrfWarns = warns.filter(w => /insecure|http:\/\//i.test(w));
    expect(ssrfWarns).to.have.length(0);
  });

  it('does not warn when AI_BASE_URL is localhost http (loopback is safe)', () => {
    const warns: string[] = [];
    const orig = console.warn;
    console.warn = (...a: unknown[]) => warns.push(a.join(' '));
    process.env.AI_BASE_URL = 'http://localhost:11434/v1';
    AIService.getInstance();
    console.warn = orig;
    const ssrfWarns = warns.filter(w => /insecure|http:\/\//i.test(w));
    expect(ssrfWarns).to.have.length(0);
  });
});

describe('Security – H2: malformed config.json must warn, not silently fail', () => {
  const configFile = path.join(os.homedir(), '.n8m', 'config.json');
  let originalContent: string | null = null;
  let warnMessages: string[] = [];
  let originalWarn: typeof console.warn;

  function resetSingleton() {
    (AIService as any).instance = undefined;
  }

  before(() => {
    // Back up real config if present
    try { originalContent = fs.readFileSync(configFile, 'utf-8'); } catch { originalContent = null; }
    fs.mkdirSync(path.dirname(configFile), { recursive: true });
  });

  beforeEach(() => {
    resetSingleton();
    warnMessages = [];
    originalWarn = console.warn;
    console.warn = (...args: unknown[]) => { warnMessages.push(args.join(' ')); };
    process.env.AI_API_KEY = 'test-key';
  });

  afterEach(() => {
    console.warn = originalWarn;
    delete process.env.AI_API_KEY;
    resetSingleton();
    // Restore config
    if (originalContent !== null) {
      fs.writeFileSync(configFile, originalContent);
    } else {
      try { fs.unlinkSync(configFile); } catch { /* ok */ }
    }
  });

  it('does NOT warn when config file is missing (ENOENT is expected)', () => {
    try { fs.unlinkSync(configFile); } catch { /* ok */ }
    AIService.getInstance();
    const configWarns = warnMessages.filter(m => m.includes('config.json'));
    expect(configWarns).to.have.length(0);
  });

  it('warns when config.json exists but contains invalid JSON', () => {
    fs.writeFileSync(configFile, 'this is not json {{{{');
    AIService.getInstance();
    const configWarns = warnMessages.filter(m => m.toLowerCase().includes('config.json') || m.toLowerCase().includes('malformed'));
    expect(configWarns, 'should warn about malformed config').to.have.length.greaterThan(0);
  });

  it('does not crash when config.json is malformed — falls back to env vars', () => {
    fs.writeFileSync(configFile, '{ broken json');
    const service = AIService.getInstance();
    expect(service).to.be.instanceOf(AIService);
  });
});
