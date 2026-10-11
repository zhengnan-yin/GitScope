import test from 'node:test';
import assert from 'node:assert/strict';
import { getGeminiClientOptions } from '../src/utils/gemini-config';

test('passes GEMINI_BASE_URL to the SDK http options', () => {
  process.env.GEMINI_BASE_URL = 'https://gemini.example.test/v1';

  assert.deepEqual(getGeminiClientOptions('test-key'), {
    apiKey: 'test-key',
    httpOptions: {
      baseUrl: 'https://gemini.example.test/v1',
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
});

test('leaves the SDK default base URL when GEMINI_BASE_URL is blank', () => {
  process.env.GEMINI_BASE_URL = '  ';

  assert.deepEqual(getGeminiClientOptions('test-key'), {
    apiKey: 'test-key',
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
});
