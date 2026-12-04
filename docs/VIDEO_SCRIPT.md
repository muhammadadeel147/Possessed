# Video script: POSSESSED

Total length: **2:50**. Voiceover is calm and dry, with no shouting.

**Audio rule:** use only audio you made yourself or that is royalty-free with a licence that allows this use. The Void voice is the browser's own speech synthesis, recorded from the screen. Do not use trademarks, third-party music or stock clips with unclear rights. Keep a list of every audio source in the Devpost "built with" notes.

**Ethics reminder:** the barrier is the monster, never the person. Do not call any person or condition scary, cursed or broken. Say "screen reader users" and "blind people".

**Recording setup:** 1920×1080, browser zoom 100%, `prefers-reduced-motion` off for the capture. Record the web app at `https://possessed-rust.vercel.app` for the hero and the `/seance` tour. Record the extension for the 0:30 to 1:20 block if you want the side panel in frame. No flashing cuts: use dissolves of 300 ms or longer (WCAG 2.3.1).

---

## 0:00 to 0:15. The Void on the landing page

**Shot:** A black screen. Press the hero's "Enter the Void" button on the landing page (sound starts only from that press). Captions appear one line at a time as the browser speaks.

**Audio (recorded browser speech):** "Button. Button. IMG_9154.jpg, image. Link."

**On-screen caption:** "This is how a screen reader user can experience a page with no labels."

**Voiceover (starts at 0:09, after the speech ends):**
"Four things on this page. Not one of them has a name."

**Check:** the hero reading in `HeroVoid.tsx` is `button, button, IMG_9154.jpg, image, link`. Record the real hero, not a mock-up.

---

## 0:15 to 0:30. The reveal

**Shot:** The black lifts. The hero shows the candle card, then the tagline. Cut to Haunted Hollow, a warm, good-looking candle store. Hold on it for three seconds. Title card: **POSSESSED** in IM Fell English SC.

**Voiceover:**
"This is Haunted Hollow, a candle shop. It looks fine. It is full of barriers. Possessed lets you experience them, then fixes them."

**Caption:** "Your website is haunted by the barriers you built."

---

## 0:30 to 1:20. Summon the spirits

**Shot:** The `/seance` page or the extension side panel beside Haunted Hollow. Possession Level reads about 80% by the end of the block. Show each spirit card, its short note and the toggle.

| Time | Shot | Voiceover |
| --- | --- | --- |
| 0:30 to 0:42 | **The Fog.** Toggle on, drag the intensity slider up. Grey body copy and gold prices fade. | "The Fog is low vision. Blur and lost contrast. The grey text and the gold prices go first. They sit at about 2 to 1 against the background. WCAG asks for 4.5 to 1." |
| 0:42 | Fog off. | |
| 0:42 to 0:52 | **The Drain.** Switch through protanopia, deuteranopia, tritanopia, achromatopsia. Show the mode picker. | "The Drain is colour vision deficiency. Four modes. Anything the store says only with colour is lost." |
| 0:52 to 0:59 | **The Tunnel.** Overlay narrows to a small circle that follows the pointer. | "The Tunnel is tunnel vision, as with glaucoma. You see a small circle of the page at a time." |
| 0:59 to 1:07 | **The Scramble.** Zoom on one paragraph, letters shift slowly. | "The Scramble is dyslexia-like letter instability. It updates at most two and a half times a second, so it never flashes." |
| 1:07 to 1:20 | **The Tremor.** Pointer jitters. Try to click the tiny header icons and miss twice. Press Tab to show the keyboard still works. | "The Tremor is motor tremor. The pointer shakes, and small targets get missed. The Tremor doesn't live in the hand. It lives in the 12-pixel button you shipped. The keyboard is never affected." |

**Caption on each spirit card:** "This is a rough simulation. It cannot replicate lived experience."

**End of block:** show the Possession Level meter at about 80%, with the audit panel listing serious and critical violations (43 on the home page).

---

## 1:20 to 2:10. The Exorcism

**Shot:** Press **Begin the exorcism**. The button label counts up ("Exorcising... 7/38"). Wisps rise from each fixed element and a 2px ectoplasm outline flashes once per element (never more than 3 per second). The spirits' intensity sliders fall. The Possession Level falls from about 80% to about 15% at 2:05. Under reduced motion, show the outline only.

| Time | Shot | Voiceover |
| --- | --- | --- |
| 1:20 to 1:35 | Click Begin. Wisps rise from missing alt text, then from low-contrast text. | "The audit runs axe-core against WCAG 2.2 A and AA. Fixers repair what they can. Contrast, form labels, the page language, target size. Alt text and button names come from a tiered AI layer." |
| 1:35 to 1:50 | Toast: "Cleansed: 'Add to cart' now has a name." Live count in the console. | "After each batch, Possessed audits again. The Possession Level falls as the fixes land." |
| 1:50 to 2:10 | Enter the Void again. Speech and captions: "Add to cart, button." then "Black Amber Pillar Candle, image." | "Now the Void has something to say. Add to cart, button." |

**Caption:** "Serious and critical violations on Haunted Hollow: 43 to 0. 38 fixes."

**Say plainly (voiceover, 2:05):** "Automated checks catch only part of the problems. Possessed never says a page is fully accessible."

---

## 2:10 to 2:30. The Grimoire

**Shot:** Open `/grimoire/demo`. Scroll the fix rows. Open one row to show the before/after diff. Zoom on the source badges: rule, prebaked, on-device (lock icon), cloud, heuristic. Zoom on a "needs review" flag. Click Export Markdown, then Export JSON.

**Voiceover:**
"The Grimoire records every fix with a before and after diff and where the fix came from. AI answers are labelled and flagged for human review. Export it as Markdown or JSON. Every fix can be undone."

**Caption:** "Free to run: cache, prebaked, heuristics, Gemini Nano on device, then a free cloud fallback. Cloud AI is off by default in the extension."

---

## 2:30 to 2:45. Built with Kiro

**Shot:** A fast montage, each clip 2 to 3 seconds, dissolves only.
1. `.kiro/steering/` in the file tree: seven files (product, tech, structure, accessibility-ethics, design-system, spirits, ai-layer).
2. `.kiro/specs/` with the four spec folders.
3. A hook firing in the Kiro panel (property-guard or self-exorcism).
4. A fast-check failure with a shrunk counterexample, then the green run: `pnpm guard:props`.
5. The self-exorcism Playwright test passing.

**Voiceover:**
"Built with Kiro. Seven steering files kept the ethics and the design consistent. Property tests with fast-check found real bugs, and showed the smallest input that broke each one. The extension's own UI passes its own audit with no serious or critical violations."

**Be honest on screen:** do not imply specs or hooks drove the whole build. If a caption is needed: "Steering from day one. Specs and hooks added late."

---

## 2:45 to 2:50. Tagline and URL

**Shot:** The black screen. Tagline fades in, then the URL.

**Voiceover (one beat each):** "Possessed."

**Caption:**
"Your website is haunted by the barriers you built. Feel them. Then exorcise them."
`https://possessed-rust.vercel.app` and github.com/muhammadadeel147/Possessed

---

## Shot checklist

- [ ] Hero Void audio and captions captured from the real page.
- [ ] Possession Level shown near 80% before the exorcism and near 15% at 2:05.
- [ ] All four Drain modes shown.
- [ ] Tremor miss shown on a tiny header icon, then Tab works.
- [ ] Source badges and a "needs review" flag visible in the Grimoire.
- [ ] No cut or effect flashes more than 3 times per second.
- [ ] Captions on the whole video; transcript uploaded with it.
- [ ] Audio sources listed; no third-party music.
- [ ] Final length is 2:50 or under.
