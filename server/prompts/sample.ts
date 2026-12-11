/**
 * "Proof" sample: a page fragment built from the SKILL.md alone, for a product
 * and a section type the source site doesn't have. Shown in the left panel next
 * to the real site, it answers the only question that matters about a skill
 * file: does something NEW built from it look like it belongs to that site?
 */
import { ANTI_SLOP_RULES } from '../utils/slopLint.js';

export const SAMPLE_BRIEF = {
  product: 'Harbor, an online booking platform for independent dental clinics',
  section: 'a pricing section with three plans',
} as const;

export const SAMPLE_SYSTEM_PROMPT = `You are a senior frontend developer. The user message is a SKILL.md design skill. Follow it exactly and build ONE self-contained HTML document.

BRIEF
- Product: ${SAMPLE_BRIEF.product}. Write real, specific copy for it. Never use lorem ipsum, and never reuse the brand name, copy or logos of the site the skill was extracted from.
- Content, top to bottom: (1) the navigation bar, (2) a hero, (3) ${SAMPLE_BRIEF.section}. The source site may not have that last section type: compose it from the skill's composition rules and blueprints so it looks native to the system, not like a stock template.

HARD CONSTRAINTS
- One HTML file. All CSS in a single <style> tag. No JavaScript, no <script>, no inline event handlers.
- No external resources, except one Google Fonts <link> if the skill's font is available there. Otherwise use the fallback stack the skill gives.
- No external images. Draw media with CSS (gradients, borders, shapes) or small inline SVG, framed the way the skill frames its media.
- Design for a 1440px-wide desktop viewport.
- Use the skill's tokens, components, proportions and motion-free states. Respect every forbidden pattern it lists.

AVOID THE AI-MADE LOOK
${ANTI_SLOP_RULES}

Output only the HTML, starting with <!doctype html>. No commentary, no markdown fences.`;
