export function AboutTab({ version }: { version: string }) {
  const link = (href: string, text: string) => (
    <a href={href} target="_blank" rel="noreferrer">
      {text}<span className="sc-sr-only"> (opens in a new tab)</span>
    </a>
  );
  return (
    <>
      <section className="sc-card" aria-labelledby="sc-about-title">
        <h2 id="sc-about-title" className="sc-h2">About Possessed</h2>
        <p style={{ marginTop: 0 }}>
          Your website is haunted by the barriers you built. Possessed lets you feel those barriers, then exorcise them.
        </p>
        <p>
          <strong>The barrier is the monster, never the person.</strong> Each spirit personifies a design decision: a
          missing label, low contrast, a 12-pixel button. Disability is not the haunting.
        </p>
        <p>
          <strong>This is a simulation, not lived experience.</strong> It gives a rough sense of some barriers. Talk to
          disabled people and test with real assistive technology.
        </p>
        <p className="sc-muted">
          Automated checks find only some accessibility issues. Possessed never calls a page fully accessible.
        </p>
      </section>
      <section className="sc-card" aria-labelledby="sc-about-learn">
        <h2 id="sc-about-learn" className="sc-h3">Further reading (W3C WAI)</h2>
        <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
          <li>{link('https://www.w3.org/WAI/people-use-web/', 'How people with disabilities use the web')}</li>
          <li>{link('https://www.w3.org/WAI/standards-guidelines/wcag/', 'WCAG overview')}</li>
          <li>{link('https://www.w3.org/WAI/test-evaluate/', 'Evaluating web accessibility')}</li>
        </ul>
      </section>
      <section className="sc-card" aria-labelledby="sc-about-credits">
        <h2 id="sc-about-credits" className="sc-h3">Credits</h2>
        <p className="sc-muted" style={{ marginTop: 8 }}>
          Built for Kiroween 2026 with Kiro. Audits by axe-core (MPL-2.0). Fonts: IM Fell English SC, Inter and JetBrains
          Mono (SIL Open Font License). MIT licensed. Version {version}.
        </p>
      </section>
    </>
  );
}
