/**
 * The demo video, scene by scene. Each scene has optional screen-reader lines
 * (a second, faster voice, each held for `readerGapMs`) and narration split
 * into sentences, so record.ts can time on-screen actions to the sentence that
 * describes them. Pipeline: export-scenes → voice.ps1 → record.ts → assemble.ps1.
 */
export interface Scene {
  id: string;
  reader?: string[];
  readerGapMs?: number;
  /** Silence after the reader lines (or the scene start) before narration. */
  leadMs: number;
  narration: string[];
}

/** Silence between narration sentences, in ms. Shared by record.ts and assemble.ps1. */
export const SENTENCE_GAP_MS = 220;
/** Extra hold at the end of each scene, in ms. */
export const TAIL_MS = 700;

export const SCENES: Scene[] = [
  {
    id: '01-cold-open',
    reader: ['Button.', 'Button.', 'I M G 9 1 5 4 dot j p g, image.', 'Link.'],
    readerGapMs: 1700,
    leadMs: 900,
    narration: [
      'This is how a screen reader user can experience a product card with no labels.',
      'Every barrier on this page was built by someone. Usually by accident.',
    ],
  },
  {
    id: '02-title',
    leadMs: 300,
    narration: [
      'This is Possessed.',
      'Your website is haunted by the barriers you built.',
      'Possessed lets developers feel those barriers, then exorcise them.',
      'Six spirits each personify a design decision. Never a person.',
    ],
  },
  {
    id: '03-spirits',
    leadMs: 500,
    narration: [
      'Here is Haunted Hollow, a demo store we broke on purpose, live in the browser.',
      'The Fog simulates low vision. Faint grey copy and gold prices vanish first.',
      'The Drain shows colour vision deficiency. Badges that speak only in colour lose their meaning.',
      'The Tunnel narrows the view to a small circle.',
      'The Scramble makes letters swap, slowly, and never flashes.',
      'The Tremor does not live in the hand. It lives in the tiny buttons the store shipped. Watch the clicks miss.',
    ],
  },
  {
    id: '04-void',
    leadMs: 300,
    narration: [
      'And the Void.',
      'The screen goes black, and Possessed reads the page the way a screen reader would.',
      'Button. Button. Link. That is all there is.',
    ],
  },
  {
    id: '05-exorcism',
    leadMs: 300,
    narration: [
      'Now, the exorcism.',
      'Axe core audits the page against WCAG two point two, and rule fixers repair contrast, labels, language and target size.',
      'AI writes alt text and button names: on-device Gemini Nano first, then a free Groq fallback, then honest heuristics.',
      'Every fix is cleansed in place, flagged when a human should check it, and can be undone.',
      'The possession level falls from ninety-nine percent to zero, and the spirits are banished.',
    ],
  },
  {
    id: '06-after',
    leadMs: 300,
    narration: ['Back in the Void, the page finally has something to say.'],
  },
  {
    id: '07-grimoire',
    leadMs: 300,
    narration: [
      'The Grimoire records every fix: the markup before and after, where it came from, and whether a person should review it.',
      'Zero percent means automated checks found nothing more. Possessed never claims a page is fully accessible.',
    ],
  },
  {
    id: '08-kiro',
    leadMs: 300,
    narration: [
      'Built with Kiro.',
      'Seven steering files kept the stack, the design and the ethics consistent.',
      'Property based tests found three real bugs, each with a shrunk counterexample.',
      "Agent hooks rerun the tests and Possessed's own accessibility audit on every save.",
    ],
  },
  {
    id: '09-end',
    leadMs: 300,
    narration: ['Possessed. Feel the barriers. Then exorcise them.', 'Free, at possessed rust dot vercel dot app.'],
  },
];
