import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSafeResearchUrl,
  parseDuckDuckGoResults,
  researchMarkdown,
  stripTags,
} from '../lib/research.mjs';

const HTML = `
<tr><td><a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Ffleet&rut=x" class='result-link'>Fleet <b>telemetry</b></a></td></tr>
<tr><td class='result-snippet'>Publiczny <b>opis</b> telemetrii.</td></tr>
<tr><td><a rel="nofollow" href="https://second.example/page" class='result-link'>Second</a></td></tr>
<tr><td class='result-snippet'>Drugi snippet.</td></tr>
`;

test('parser DuckDuckGo Lite zwraca tytuł, URL i snippet', () => {
  const results = parseDuckDuckGoResults(HTML);
  assert.equal(results.length, 2);
  assert.equal(results[0].url, 'https://example.com/fleet');
  assert.equal(results[0].title, 'Fleet telemetry');
  assert.equal(results[0].snippet, 'Publiczny opis telemetrii.');
  assert.equal(results[1].url, 'https://second.example/page');
});

test('stripTags usuwa HTML i encje', () => {
  assert.equal(stripTags('<p>A &amp; B <b>C</b></p>'), 'A & B C');
});

test('research blokuje localhost i sieci prywatne', () => {
  assert.equal(isSafeResearchUrl('https://example.com'), true);
  assert.equal(isSafeResearchUrl('http://127.0.0.1:8080'), false);
  assert.equal(isSafeResearchUrl('http://192.168.1.10'), false);
  assert.equal(isSafeResearchUrl('http://10.0.0.5'), false);
  assert.equal(isSafeResearchUrl('http://169.254.169.254'), false);
  assert.equal(isSafeResearchUrl('file:///etc/passwd'), false);
});

test('markdown researchu zawiera źródła i zastrzeżenie', () => {
  const md = researchMarkdown(
    {
      provider: 'duckduckgo-lite',
      queries: ['q'],
      fetchedAt: '2026-01-01T00:00:00Z',
      results: [{ title: 'A', url: 'https://example.com', snippet: 'S' }],
    },
    { summary: 'S', patterns: ['P'], gaps: [], recommendations: ['R'] },
  );
  assert.match(md, /https:\/\/example\.com/);
  assert.match(md, /nie audyt rynku/i);
});
