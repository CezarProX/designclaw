import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractHtmlDocument, prepareSampleHtml } from '../server/utils/sampleHtml.js';

test('extracts the document from fenced or chatty model output', () => {
  assert.equal(extractHtmlDocument('Here you go:\n```html\n<!doctype html><html><body>x</body></html>\n```\nDone'), '<!doctype html><html><body>x</body></html>');
  assert.equal(extractHtmlDocument('no html here'), null);
});

test('removes scripts, handlers, javascript: links and foreign embeds', () => {
  const out = prepareSampleHtml(`<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=http://evil"><base href="http://evil/"><script>alert(1)</script></head>
<body onload="x()"><a href="javascript:alert(1)" onclick='y()'>a</a><iframe src="http://evil"></iframe><script src=//evil.js></script><p>keep</p></body></html>`)!;
  assert.doesNotMatch(out, /<script|onload|onclick|javascript:|<iframe|<base|http-equiv="refresh"/i);
  assert.match(out, /<meta charset="utf-8">/);
  assert.match(out, /<p>keep<\/p>/);
});

test('pins a CSP and injects captured fonts at the top of head', () => {
  const out = prepareSampleHtml('<!doctype html><html><head><title>t</title></head><body></body></html>', '@font-face{font-family:X;src:url(data:font/woff2;base64,AA)}')!;
  assert.match(out, /<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline' https:\/\/fonts\.googleapis\.com/);
  assert.match(out, /<style>@font-face\{font-family:X/);
  const noHead = prepareSampleHtml('<html><body>x</body></html>')!;
  assert.match(noHead, /<html><head><meta http-equiv="Content-Security-Policy"/);
});

test('font CSS cannot break out of its style tag', () => {
  const out = prepareSampleHtml('<!doctype html><html><head></head><body></body></html>', 'a{}</style><script>alert(1)</script>')!;
  assert.doesNotMatch(out, /<\/style><script/i);
});
