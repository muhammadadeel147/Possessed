# Social posts

## Short post (X / Bluesky / Mastodon)

Under 280 characters. Attach the 2:50 video or a GIF of the Void. Replace `https://possessed-rust.vercel.app` before posting.

```
#KiroweenHackathon26 My favourite thing about @kirodotdev: its property tests found 3 real bugs in Possessed and shrank each to a tiny input, like one <p title="old">. Try the haunted demo: https://possessed-rust.vercel.app
```

Check the character count after you swap in the real URL. Links count as about 23 characters on X. If it runs over, drop "real".

Tag note: confirm the handle for Kiro before posting. If you are unsure, use "Kiro" with no @.

## LinkedIn variant

```
#KiroweenHackathon26

I built Possessed for the Kiroween Hackathon 2026. It is a Chrome extension and web app that lets developers experience accessibility barriers on a page, then fixes them.

Six "spirits" simulate low vision, colour vision deficiency, tunnel vision, dyslexia-like letter instability, motor tremor and screen reader use. The spirits personify inaccessible design. The barrier is the monster, never the person.

My favourite thing about Kiro: the property-based tests. Kiro wrote them with fast-check and kept going when they failed. They found three real bugs and shrank each to a small counterexample:
- Possessing the Drain twice meant exorcise never restored the page.
- The contrast fixer returned a failing colour for black text on rgb(0, 58, 252) at 7:1.
- Undo moved an attribute on a single <p title="old">.

I would not have written those inputs by hand.

On the demo store, the exorcism takes serious and critical violations from 43 to 0, with 38 fixes, all reversible. Possessed never claims a page is "fully accessible". Automated checks catch only part of WCAG, and every AI-written fix is flagged for human review. AI runs on a free tier, so it costs $0.

Honest limits: I have not tested on-device AI on real Gemini Nano hardware, and I did not finish hardening on ten real sites.

Try it in about a minute, no install: https://possessed-rust.vercel.app/seance
Code and extension: https://github.com/muhammadadeel147/Possessed

#Accessibility #WCAG #a11y #Kiro
```

## Notes for the author

- **Social Blitz** is for Student/Startup entries "if eligible". Decide whether you qualify under the official rules before you enter. If not, post anyway; it still helps the Blog and Devpost links.
- Post the short version first, then the LinkedIn version. Add both URLs to the Devpost form.
- Do not post audio or clips that include third-party music.
