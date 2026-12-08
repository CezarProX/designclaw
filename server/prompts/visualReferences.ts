/**
 * Builds the image blocks sent to the vision model.
 *
 * Why not just send the full-page PNG: the model downsizes any image whose long
 * edge exceeds ~1568px, and the Messages API rejects images over 8000px. A
 * 1440x10000 capture therefore arrives ~225px wide (or not at all). Live
 * extractions send the hero plus JPEG bands of the page instead; stored
 * extractions (narrative / history) fall back to the full PNG only when it is
 * small enough to be useful.
 */

export interface VisualScreenshots {
  readonly desktopHero: string;
  readonly desktop: string;
  readonly mobile?: string;
  readonly desktopTiles?: readonly string[];
  /** Crops of the blueprint sections; `number` matches "Section N" in SECTION BLUEPRINTS. */
  readonly sectionCrops?: ReadonlyArray<{ readonly number: number; readonly data: string }>;
  readonly mobileTop?: string;
}

export type ContentBlock = { type: string; [key: string]: unknown };

export interface VisualReferenceOptions {
  readonly includeMobile?: boolean;
}

const API_MAX_DIMENSION = 8000;
/** Above this height a 1440px-wide page is downscaled to under ~430px wide. */
const MAX_USEFUL_FULL_PAGE_HEIGHT = 5000;

/** A 390px-wide capture taller than this is downscaled below ~140px wide. */
const MAX_USEFUL_MOBILE_HEIGHT = 3200;

type MediaType = 'image/png' | 'image/jpeg';

/** Read pixel dimensions from a base64 PNG or JPEG header. Exported for tests. */
export function imageDimensions(base64: string): { width: number; height: number; mediaType: MediaType } | null {
  try {
    const head = Buffer.from(base64.slice(0, 120_000), 'base64');
    if (head.length > 24 && head.readUInt32BE(0) === 0x89504e47) {
      return { width: head.readUInt32BE(16), height: head.readUInt32BE(20), mediaType: 'image/png' };
    }
    if (head[0] === 0xff && head[1] === 0xd8) {
      let i = 2;
      while (i + 9 < head.length) {
        if (head[i] !== 0xff) { i++; continue; }
        const marker = head[i + 1];
        const len = head.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: head.readUInt16BE(i + 5), width: head.readUInt16BE(i + 7), mediaType: 'image/jpeg' };
        }
        i += 2 + len;
      }
    }
  } catch {
    // fall through
  }
  return null;
}

function mediaTypeOf(base64: string): MediaType {
  return imageDimensions(base64)?.mediaType ?? 'image/png';
}

function image(data: string): ContentBlock {
  return { type: 'image', source: { type: 'base64', media_type: mediaTypeOf(data), data } };
}

function label(text: string): ContentBlock {
  return { type: 'text', text };
}

function usableFullPage(data: string | undefined, maxHeight: number): boolean {
  if (!data) return false;
  const dims = imageDimensions(data);
  if (!dims) return false;
  return dims.height <= Math.min(maxHeight, API_MAX_DIMENSION) && dims.width <= API_MAX_DIMENSION;
}

/**
 * Label + image pairs, each label directly above the image it describes.
 */
export function buildVisualReferences(shots: VisualScreenshots, options: VisualReferenceOptions = {}): ContentBlock[] {
  const blocks: ContentBlock[] = [
    label('Visual Reference 1 — Desktop hero viewport, 1440x900, before any scrolling (pristine colors, fonts and first impression):'),
    image(shots.desktopHero),
  ];

  const tiles = shots.desktopTiles ?? [];
  const crops = shots.sectionCrops ?? [];
  if (crops.length >= 2) {
    crops.forEach((crop, i) => {
      blocks.push(
        label(`Visual Reference ${i + 2} — Real section of the desktop page, 1440px wide. This is "Section ${crop.number}" in SECTION BLUEPRINTS (study its composition: proportions, alignment, how media is framed):`),
        image(crop.data),
      );
    });
  } else if (tiles.length > 0) {
    tiles.forEach((tile, i) => {
      blocks.push(
        label(`Visual Reference ${i + 2} — Desktop page sample ${i + 1} of ${tiles.length}, 1440x1800, ordered top to bottom; on long pages the samples are spread out and may skip parts (layout, spacing, components, section rhythm):`),
        image(tile),
      );
    });
  } else if (usableFullPage(shots.desktop, MAX_USEFUL_FULL_PAGE_HEIGHT)) {
    blocks.push(label('Visual Reference 2 — Full scrolled desktop page (layout, spacing, component flow):'), image(shots.desktop));
  }

  if (options.includeMobile) {
    const mobile = shots.mobileTop ?? (usableFullPage(shots.mobile, MAX_USEFUL_MOBILE_HEIGHT) ? shots.mobile : undefined);
    if (mobile) {
      const n = blocks.filter((b) => b.type === 'image').length + 1;
      blocks.push(label(`Visual Reference ${n} — Mobile viewport, 390px wide, top of page (responsive collapse, mobile nav, type scaling):`), image(mobile));
    }
  }

  return blocks;
}
