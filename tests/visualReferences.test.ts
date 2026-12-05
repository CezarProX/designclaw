import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { buildVisualReferences, imageDimensions } from '../server/prompts/visualReferences.js';
import { planTileOffsets } from '../server/services/crawler.js';

function fakePng(width: number, height: number): string {
  const ihdr = Buffer.alloc(25);
  ihdr.writeUInt32BE(13, 0);
  ihdr.write('IHDR', 4);
  ihdr.writeUInt32BE(width, 8);
  ihdr.writeUInt32BE(height, 12);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, ihdr, deflateSync(Buffer.alloc(10))]).toString('base64');
}

function fakeJpeg(width: number, height: number): string {
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255, 3]);
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]), sof, Buffer.alloc(20)]).toString('base64');
}

test('reads PNG and JPEG dimensions', () => {
  assert.deepEqual(imageDimensions(fakePng(1440, 10000)), { width: 1440, height: 10000, mediaType: 'image/png' });
  assert.deepEqual(imageDimensions(fakeJpeg(1440, 1800)), { width: 1440, height: 1800, mediaType: 'image/jpeg' });
});

test('each label sits directly above its own image, mobile last', () => {
  const blocks = buildVisualReferences({
    desktopHero: fakePng(1440, 900),
    desktop: fakePng(1440, 9000),
    mobile: fakePng(390, 9000),
    desktopTiles: [fakeJpeg(1440, 1800), fakeJpeg(1440, 1800)],
    mobileTop: fakeJpeg(390, 1688),
  }, { includeMobile: true });
  assert.deepEqual(blocks.map((b) => b.type), ['text', 'image', 'text', 'image', 'text', 'image', 'text', 'image']);
  assert.match(String(blocks[0].text), /hero/i);
  assert.match(String(blocks[6].text), /Mobile/);
  const mobileImg = blocks[7] as { source: { media_type: string } };
  assert.equal(mobileImg.source.media_type, 'image/jpeg');
});

test('without tiles, a too-tall full page is left out instead of sent unreadable', () => {
  const tall = buildVisualReferences({ desktopHero: fakePng(1440, 900), desktop: fakePng(1440, 10000) });
  assert.equal(tall.filter((b) => b.type === 'image').length, 1);
  const short = buildVisualReferences({ desktopHero: fakePng(1440, 900), desktop: fakePng(1440, 3000) });
  assert.equal(short.filter((b) => b.type === 'image').length, 2);
});

test('tile plan covers the page below the hero, at most 4 bands, ending at the bottom', () => {
  assert.deepEqual(planTileOffsets(800), []);
  assert.deepEqual(planTileOffsets(2000), [900]);
  const long = planTileOffsets(10000);
  assert.equal(long.length, 4);
  assert.equal(long[0], 900);
  assert.equal(long[3], 10000 - 1800);
});
