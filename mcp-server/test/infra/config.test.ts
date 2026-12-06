import { describe, expect, it } from 'vitest';
import { ConfigError, DEFAULT_API_URL, loadConfig, parseApiUrl } from '../../src/infra/config.js';

describe('parseApiUrl', () => {
  it('defaults to loopback 3001', () => {
    expect(parseApiUrl(undefined)).toBe(DEFAULT_API_URL);
    expect(parseApiUrl('  ')).toBe(DEFAULT_API_URL);
  });
  it.each(['http://127.0.0.1:3001', 'http://localhost:4000', 'http://[::1]:3001/'])('accepts %s', (v) => {
    expect(() => parseApiUrl(v)).not.toThrow();
  });
  it('normalizes the trailing slash', () => expect(parseApiUrl('http://localhost:4000/')).toBe('http://localhost:4000'));
  it.each([
    'https://127.0.0.1:3001',
    'http://example.com',
    'http://192.168.1.5:3001',
    'http://0.0.0.0:3001',
    'http://127.0.0.1.evil.com',
    'http://user:pw@127.0.0.1:3001',
    'http://127.0.0.1:3001/api',
    'not a url',
    'file:///etc/passwd',
  ])('rejects %s', (v) => {
    expect(() => parseApiUrl(v)).toThrow(ConfigError);
  });
  it('loadConfig reads DEVDIGEST_API_URL', () => {
    expect(loadConfig({ DEVDIGEST_API_URL: 'http://localhost:9' }).apiUrl).toBe('http://localhost:9');
  });
});
