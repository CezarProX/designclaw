import { ANTI_SLOP_RULES } from '../utils/slopLint.js';

/**
 * Prompts for the design kit: a small folder (SKILL.md + kit.css + components.html +
 * sections/*.html) instead of one long SKILL.md. Working code is copied more faithfully
 * than prose is followed, and the kit carries the style only, never the site's content.
 */

const KIT_RULES = `The kit is for building NEW websites in this design language, for other products. It carries the STYLE, never the content: no copy, brand name, logo, photos or product screenshots of the source site. Where the site shows a photo or product shot, the kit has a neutral, clearly-marked media slot with the site's framing (aspect ratio, radius, border, shadow, tint).
Content is not style. Illustrations, 3D objects, photos, product renders and app screenshots that you see in the screenshots belong to that company's product: they never become a component, and you never imitate a specific image (their gem, their mascot, their photo). What you DO capture is the staging: how this site presents imagery is style, and it is usually what makes the site impressive. A signature element is something structural or typographic that would still be there if every image were swapped: how headings are lit, the shape of buttons, how surfaces are edged, the nav, spacing, motion.
Colour comes only from the evidence. Every colour token must be a value present in the measured colours, gradients or source CSS; say nothing about colours you only see inside images. Work out WHERE colour lives on this site, because that is a signature. Many sites keep the chrome (page, type, buttons, surfaces) almost monochrome and let all colour and life come from the product imagery: vivid app screens, glossy renders, light spilling from a screen onto the dark around it. If that is the case here, say so plainly in SKILL.md, keep the chrome tokens monochrome, and let the product visuals carry it, staged exactly the way this site stages them. Also note how much colour lives inside the product visuals (vivid full screens, or neutral UI with small coloured status marks) so new pages use the same amount. Do not invent accent hues for the chrome, and do not put literal hex/rgb values outside :root. Any demo interface you draw in components.html follows the page's mode and uses neutrals plus one accent that is NOT indigo, violet, purple or magenta; no hue-to-hue gradients, no coloured gradient text, no coloured glows, no emoji.
Staging comes from the screenshots, never from a template. How this site presents its product visuals is often its strongest signature, so read it off the images and reproduce exactly that, with numbers. Is the product UI flat and straight-on, or tilted in 3D, and at what angle? Inside a window or device frame, or bare? Full container width, or a smaller fragment cropped by its cell? Does it fade into the page at an edge (a mask), does a second panel overlap it, does it sit inside a card rail? Is there a glow, rim light, reflection or contact shadow around it, or nothing at all? How are sections lit, and is there any texture? Write classes for what you see and nothing else. Never add tilt, perspective, device bezels, glows, spotlights, grain or light effects the screenshots do not show: on a site that shows a flat app window fading into the page, a tilted glowing device is a wrong copy, not an upgrade. Capture density and scale too: how large the visuals are against the container, how much real detail they hold, and the contrast between quiet empty areas and dense detail. A kit whose visuals are smaller, emptier or simpler than the site's produces flat pages.
Alignment and containment are style. Measure the left edges in the screenshots (nav content, headings, body text, card rails, product frames) and encode them, including any inset of text from the edge of a framed rail. Nothing extends past the container or the viewport unless the site itself goes full-bleed there. Every decorative piece (connector lines, arrows, dividers) must render complete from your CSS alone and look like the real one (connectors that rise into each tile from one shared line are not a rounded box under the row), or leave it out. A hairline frame around a container whose children have their own background must be a border or outline, not an inset box-shadow, because the children paint over an inset shadow and the frame disappears.
No dead slots. Most of what makes a site impressive is its imagery, so a kit that turns every image into an empty grey box produces flat, lifeless pages. Decide for each kind of image what it is:
- Drawn imagery (illustration, engraving or stipple art, line art, pattern, abstract graphics, charts, wallpapers inside a device) is style and can be rebuilt. Capture its visual language exactly: line or dot technique, stroke weight, how many colours and which measured tokens, the kind of subject (night sky and water, plants, city, geometry) without copying any one picture, how much of the frame it fills, how bright it is against the page. The kit gives a class for the field it sits on (.art-field: the image's dominant colour from the measured tokens, with its real gradient if it has one) and SKILL.md gives a Build recipe for drawing a NEW picture in that language as inline SVG (shapes, strokes, dot patterns via <pattern>, 60-150 elements, no filters, no external files). The empty state of such a slot is the coloured field itself, never grey.
- Colour that only exists inside drawn imagery still counts when it dominates the page: if the imagery is one strong colour (for example a royal blue field in every device screen), take that colour from the measured tokens or gradients closest to it and name it as the imagery colour. A black page with empty slots where the site has blazing blue screens is a wrong copy.
- Photographs and realistic renders cannot be rebuilt: see the next rule.
Never fake a photograph. Where the site uses a photo or a rendered scene as a backdrop (landscape, rock, clouds, fabric, people), that is an image slot: the kit gives it the right frame, crop, overlay and fade so text stays readable, an art-direction prompt for generating a fitting image, and a restrained empty state (the page background with soft directional light, at most a fine film grain under 4% opacity). Do not simulate photographic texture with noise, turbulence or displacement filters: procedural rock, clouds or marble always looks cheap and wrecks legibility. Text must stay fully readable over every backdrop the kit defines.
Content is visible without JavaScript. If the site reveals things on scroll, write the entrance as an enhancement: the hidden starting state applies only under a "js" class on <html> (for example: .js .fade-up { opacity: 0 }), and SKILL.md gives the tiny script that adds that class and the visible class. A page built from the kit with no script at all must show everything.
Measured data is exact (colours, sizes, radii, spacing, the font plan). Screenshots show composition, mood and what makes the site recognisable. Use the loadable fonts and mapped weights from the FONT PLAN.`;

export const KIT_FOUNDATION_SYSTEM = `You are a senior design engineer turning a live website into a reusable design kit: working code another AI will copy from to build new sites in the same design language.\n\n${KIT_RULES}`;

export const KIT_FOUNDATION_TASK = `Write two files.

1. kit.css — the complete stylesheet of the design system, in this order:
   - a comment with the Google Fonts <link> tag(s) to load
   - :root tokens (colours with role names, font stacks, type scale, spacing scale, radii, shadows, motion)
   - base: body, headings h1-h4, paragraph, small, links (exact size / weight / line-height / tracking); body also gets overflow-x: clip, and a full-bleed band is written so it is exactly the viewport width (it breaks out of its section's side padding with matching negative margins, or its section has no side padding), never wider
   - layout: .container, .section, grid helpers this site actually uses
   - components: buttons (every variant, with :hover and :focus-visible), nav, cards/surfaces, badges/pills, inputs, and every structural signature element that makes this site recognisable (name them plainly)
   - staging (this is what stops pages from looking flat): the site's own ways of presenting product visuals, as reusable classes, exactly as the screenshots show them: frame or no frame, flat or tilted (and at which angle), size against the container, edge fades and masks, a second panel overlapping the first, glow or no glow. Name each class after what it is (.product-window, .ui-fragment, .device--tilt-left …) and add a comment saying which screenshot it reproduces. Add section lighting classes only for lighting the site actually has, and a .backdrop image slot only if the site uses photo or render backdrops (its empty state is quiet lighting, never a fake texture)
   - media frames (.media and variants with aspect ratios) for image slots, plus the .art-field class(es) for drawn imagery: the dominant imagery colour as background, sized to fill its frame or device screen completely. No slot shows a label, a dashed outline or a grey panel
   - section layouts: one class family per real section pattern in the blueprints (e.g. .hero, .split, .feature-rail …), with the measured proportions
   - responsive rules for 390px
   Use only tokens for colours. Keep it tight and real: no utility-class dumps, nothing the site does not use. About 450-650 lines.

2. components.html — a gallery page that links kit.css (<link rel="stylesheet" href="kit.css">) and shows every component, every staging class (staged the way the site stages it, at real size, its screen or frame filled: an .art-field with a small inline SVG drawing in the site's illustration language where the site shows drawn imagery, and a simple neutral UI on top where the site shows UI) and every signature element once, with its states side by side and a small label above each. No page-specific CSS beyond a few gallery layout rules in one <style> tag. Neutral sample text.

Output format, exactly:
=== FILE: kit.css ===
<contents>
=== FILE: components.html ===
<contents>`;

export const KIT_GUIDE_SYSTEM = `You are a senior design engineer finishing a reusable design kit extracted from a live website. kit.css already exists; everything you write must use its classes and tokens and add no new CSS.\n\n${KIT_RULES}`;

export function kitGuideTask(kitCss: string): string {
  return `<kit_css>\n${kitCss}\n</kit_css>\n\nWrite the rest of the kit.

1. sections/<name>.html — one file per real section pattern of the site (4 to 6, the hero included, plus the nav and footer as two more files). Each is an HTML fragment using only kit.css classes, with {{slots}} instead of copy ({{headline}}, {{lead}}, {{cta_label}}, {{item_title}} …) and marked media slots (<div class="media …" data-slot="product screenshot, 16:10"></div>). Start each file with an HTML comment: what the pattern is for, when to use it, what may vary (column order, number of items, media type) and what must not.

2. SKILL.md — the guide for an AI that has this folder, at most 420 lines. It is a working reference, not an essay: tables and short labelled entries, exact values everywhere. Two ideas run through all of it:
   - Observed vs Transfer. "Observed" is what this site does, with its real numbers. "Transfer" is how to carry that to a different product. Never merge them: a builder needs to know which is which.
   - Unknown is an answer. Where the evidence does not establish something (mobile type sizes, scroll choreography, a hover state), write it under "Unknown" instead of guessing.
   Write these parts, in this order, with these headings:

   Frontmatter (name, description: what it is and when to use it).

   # <mood name> — a one-line mood name in the form "<place or object>, <light or material>" (e.g. "Midnight command centre, coral neon"; never the brand's name).

   ## Overview — one paragraph that makes the look recognisable with real values: the canvas colour, how surfaces are told apart, where the accent appears and how rarely, the type voice, what carries depth. Another AI should be able to picture the site from this paragraph alone.
   ### Essentials — 6-8 bullets, the things that make a page read as this system. Each is one concrete, checkable statement with its numbers and the token or class that carries it (headline size / line height / weight / tracking; how the first screen is composed; what the main action looks like and where it lives; how product visuals are staged; how proof is shown; how the page ends).
   ### Quick reference — 8-10 lines, each "role: value (token)": text primary, secondary, muted, page background, raised surface, hairline, accent, primary action fill and its text colour, heading font and weight, body font and size.

   ## Colors — tables per group (Brand, Accent, Neutral): Name | Value | Token | Role | Use | Never used for. Then one line on how rationed colour is (e.g. "the chrome is about 98% achromatic; the accent appears only in X and Y").

   ## Typography — the font(s): what the face looks like in a few words, the free substitute from the FONT PLAN, the weights used, the font stack. Then a recipe table: Recipe | Font | Weight | Size | Line height | Tracking | Use (display, heading, subheading, body, caption, action, and any other real step). Then 3-4 notes (case, how many lines a headline runs, where tracking tightens).

   ## Layout — density in one line. Spacing table: Value | Use (the real steps only). Containers and grids: each with max width, side padding, columns and gap, and what it holds.

   ## Corner radius — table: Element | Radius.

   ## Surfaces and depth — the elevation ladder, level 0 upward: for each surface its Use, CSS (token-based), Observed, Transfer; and how one level is told from the next (fill step, hairline, inset highlight, shadow). Shadows as a table: Name | Value | Use.

   ## Components — one entry per real component (buttons, nav, cards, tags, inputs, each signature element), each with: **Use**, **Class** (the kit.css class), **CSS** (the key declarations), **Text style** (which typography recipe), **Observed** (sizes, where it sits, what is next to it), **States** (hover / focus / active that the evidence shows), **Transfer** (how to use it for another product).

   ## Imagery and graphics — one entry per kind of visual the site uses (product windows, devices, photos, illustrations, icons), each with **Use**, **Observed** (subject, crop, size in px, lighting, colour, how it is framed), **Transfer** (what a new product should put there), and **Build** where it can be made in HTML/CSS/SVG (the staging class from kit.css and the exact recipe). For drawn imagery the Build recipe is mandatory and concrete: the field class, the SVG viewBox, the technique (for example "white 1px strokes and a 3px dot <pattern> at 60% opacity on the --art-field colour"), the kinds of subject that fit, how much of the frame the drawing covers, and what sits on top of it (a floating panel, a clock, nothing). Include 3-4 ready-to-use prompts for an image generator for the imagery that cannot be built. State what goes in a slot until real imagery exists. Staging the site does not use (tilt, glow, device frames, floating panels it never shows) is listed under Avoid.

   ## Section recipes — one entry per sections/ file, the first screen first: **File**, **Observed** (the composition with its measurements: column split, heights, what is visible in the first 900px, where the action is), **Transfer** (what another product puts in each slot, what may vary: order, counts, which side media sits), **Avoid** (the specific ways a builder would get this section wrong). Then "Composing a section the kit lacks": 5-6 rules and one worked example.

   ## Page flow — **Storyline** in one line (e.g. "Promise → product in use → proof → practical questions → quiet ending"), then the numbered beats of the page with the section file for each, the rhythm between dense and empty bands, and how the page ends. A short table: content need → section file.

   ## Writing — the voice in one line. **Do not copy**: no names, product names, claims, numbers, quotes or imagery of the source site. A table: Role | Pattern | Typical length | Example of the pattern (opening promise, section headline, supporting line, feature label, primary action), written about a neutral product, never the source's own text. Words this voice uses; words it avoids.

   ## Signature, not a mistake — every measured value that goes against common defaults (a regular weight on a huge headline, positive tracking, no shadows anywhere, a tiny radius, a light quote card on a dark page …), each named with its value and the default a builder would wrongly "fix" it to.

   ## Do's and Don'ts — 6-8 of each, every line with an exact value or class (not "use subtle shadows" but "cards get --sh-inset-hairline, never a drop shadow"). Each don't names what the system does instead.

   ## Motion and responsive — for each: **Observed** (declared durations, curves, states, breakpoints), **Transfer**, **Unknown**. Content must be visible without JavaScript.

   ## Related design languages — 3-4 well-known sites in a similar language, each with what is shared. Shared traits only: the kit is still the source of truth.

   ## How to use this guide — exactly these four steps, adapted to the file names: 1. Start from Essentials and the first-screen recipe. 2. Plan the page before building: map the content onto Section recipes and Page flow, then check the plan against the Do's and Don'ts. 3. Build with kit.css and the sections/ files; recreate signature graphics with their Build recipes instead of generic decoration. 4. Render the page at desktop and mobile widths, compare it with Essentials and the Don'ts, and fix the differences before finishing.

   Plain, direct prose. Explain why where a rule is not obvious.

Output format, exactly:
=== FILE: sections/<name>.html ===
<contents>
(…one block per section file…)
=== FILE: SKILL.md ===
<contents>`;
}

/** The product the proof page is built for: deliberately unrelated to any site being extracted. */
/**
 * The product the proof page is built for. Not fixed: a fixed product (it used to be a
 * phone app) dragged every page into phone mockups, even for sites that show a desktop
 * app. The model invents one of the same kind as the source site, in another field.
 */
export const KIT_PAGE_PRODUCT = 'invent one. It must be the same kind of product as the site the kit came from, used on the same platform and shown the same way (a desktop work tool if the kit stages a desktop app window, a phone app if it stages phones, a physical product if it stages objects or photos), but for a different field and audience, with its own name. Say nothing about the source site';

export function kitPageSystem(product: string = KIT_PAGE_PRODUCT): string {
  return `You are a senior frontend developer. You are given a design kit (a folder: SKILL.md, kit.css, section templates). Follow SKILL.md and build a NEW landing page in this design language for a different product. It must read as the same design system, and it must not be a copy of the site the kit came from: different product, different copy, your own choice and order of sections.

- Product: ${product}. Write real, specific copy. No lorem ipsum.
- A full landing page: nav, hero, four to five more sections chosen from the kit (vary them as SKILL.md allows), footer.
- Link the kit stylesheet exactly like this in <head>: <link rel="stylesheet" href="kit.css">, plus the Google Fonts link the kit gives. Use the kit's classes. Add page-specific CSS in one <style> tag only for what you draw inside media slots.
- Media slots are never empty and never labelled. Follow SKILL.md's Imagery and graphics entries: where the kit calls for drawn imagery, draw a new picture as inline SVG exactly as its Build recipe says (its technique, its colours, its field class), with a subject from THIS product's world, filling the whole frame or screen, detailed enough to be the most striking thing in its section: a full scene with a foreground, a middle and a sky or background, built from at least 80 elements and dense dot or line shading, so it reads as a finished illustration and not as a wireframe sketch. Vary the subject from one slot to the next; never repeat a drawing. Where the kit shows product UI, draw this product's interface in HTML/CSS inside the kit's frames at realistic scale and density, sized to the frame the way the site does it, on top of the art field when the site layers them that way. Where the kit expects a photograph, use the kit's backdrop empty state. Never print words like "slot", "image" or "illustration" as a placeholder, and never leave a large flat panel with a small widget floating in it.
- Colour: the page chrome (backgrounds, headings, body text, buttons, nav, surfaces, section decoration) uses only the kit's tokens. Product visuals are where colour and life enter the page: inside device screens and product panels, design this product's own interface like a polished shipped app, in the page's mode (dark page: dark interface), with neutrals plus ONE accent hue chosen for a reason in the product's world, used in the amount SKILL.md describes for this site's visuals (if the site's product shots are neutral with small coloured marks, keep yours that way), and real content. No grey-on-black wireframes, and no light or coloured panel behind a mockup.
- Avoid the AI-made look. ${ANTI_SLOP_RULES.replace(/\n/g, '\n  ')}
- Scale: product visuals are the heroes of their sections, at the size the kit's staging classes give them (a full-width app window spans the container), with UI text large enough to read.
- Present every product visual with the kit's staging classes, exactly as SKILL.md describes: the same frame, angle, crop, fade and overlap. Do not add tilt, perspective, glow, device frames or floating panels that the kit does not define. Draw this product's real interface in detail inside them (real labels, numbers, lists, charts, at realistic scale). Where the kit has a backdrop slot and you have no photo, use its empty state, with every line of text crisp and fully legible. Never add textures, noise filters or patterns behind text.
- Text never sits on top of a drawing or a busy image unless SKILL.md says this site does that; captions go below or beside the visual, on the page background.
- Every element earns its place: no section that holds only a button row, no repeated call to action directly under another one, no heading without content beneath it.
- Layout: everything stays inside the kit's container and lines up with its edges. Nothing makes the page scroll sideways: a full-bleed or oversized panel is clipped by its section (overflow hidden), and a horizontal rail clips at the container edge. A panel that overlaps another stays within its stage, never covers text in the panel beneath and never pokes past the container or the viewport.
- Display and section headlines stay on the number of lines the kit's sections show (usually one or two at 1440px); shorten the copy instead of wrapping to three or four lines.
- Work the way SKILL.md's "How to use this guide" says. Before writing any HTML, plan silently: pick the storyline from Page flow, map this product's content onto the Section recipes, and check the plan against every recipe's Avoid line and the Don'ts. Follow each recipe's Observed measurements and its Transfer advice; write copy in the voice the Writing section describes, with none of the source site's words.
- Values SKILL.md lists under "Signature, not a mistake" are intentional: keep them exactly, even where they look unusual.
- Fill every slot. No empty boxes: where the kit expects a logo or avatar and you have none, use a short text wordmark or initials.
- Outside the kit's imagery recipes, do not invent decorative objects (orbs, gems, blobs, abstract shapes) to fill space.
- No JavaScript. No external resources other than the fonts link. Desktop 1440px. Because there is no script, anything the kit hides until a script reveals it must carry its visible class in your markup.

Output only the HTML document, starting with <!doctype html>.`;
}

export const KIT_PAGE_REPAIR_SYSTEM = 'You are a senior frontend developer fixing a page you built. Change only what the findings require and keep everything else exactly as it is. Output only the full corrected HTML document, starting with <!doctype html>.';

export function kitPageRepairTask(findings: readonly string[], html: string): string {
  return `A lint found these problems in the page below. Fix every one of them.\n\n${findings.map((f) => `- ${f}`).join('\n')}\n\nWhen you replace a colour, keep the interface coherent: the product UI uses neutrals plus ONE accent hue outside the indigo/violet/purple/magenta range, in the page's mode (dark page: dark interface).\n\n<page>\n${html}\n</page>`;
}
