/**
 * Security: M2 — Unvalidated download_url from GitHub API response (SSRF)
 *
 * Red phase: fetchRaw() accepted any URL; a compromised GitHub API response
 * could redirect fetches to arbitrary hosts.
 * Green phase: isAllowedDownloadUrl() allowlists trusted GitHub domains.
 */
import { expect } from 'chai';
import { isAllowedDownloadUrl } from '../../src/commands/learn.js';

describe('Security – M2: GitHub download_url SSRF protection', () => {
  it('should reject a URL from an arbitrary external host', () => {
    expect(isAllowedDownloadUrl('https://evil.attacker.com/steal')).to.be.false;
  });

  it('should reject http:// even from a trusted hostname', () => {
    expect(isAllowedDownloadUrl('http://raw.githubusercontent.com/owner/repo/main/f.json')).to.be.false;
  });

  it('should reject a data: URL', () => {
    expect(isAllowedDownloadUrl('data:text/plain,evil')).to.be.false;
  });

  it('should reject an empty string', () => {
    expect(isAllowedDownloadUrl('')).to.be.false;
  });

  it('should reject a subdomain of a trusted host (e.g. evil.raw.githubusercontent.com)', () => {
    expect(isAllowedDownloadUrl('https://evil.raw.githubusercontent.com/file')).to.be.false;
  });

  it('should accept a valid raw.githubusercontent.com URL', () => {
    expect(isAllowedDownloadUrl('https://raw.githubusercontent.com/owner/repo/main/file.json')).to.be.true;
  });

  it('should accept a valid api.github.com URL', () => {
    expect(isAllowedDownloadUrl('https://api.github.com/repos/owner/repo/contents/file')).to.be.true;
  });
});
