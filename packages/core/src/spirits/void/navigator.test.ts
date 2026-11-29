import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { VoidNavigator } from './navigator';
import { buildReadingOrder } from './a11y-tree';
import { FakeSpeech } from '../../host/speech-port';

function makeDoc(html: string): Document {
  document.body.innerHTML = html;
  return document;
}

describe('VoidNavigator', () => {
  let nav: VoidNavigator;
  let speech: FakeSpeech;
  let ac: AbortController;

  beforeEach(() => {
    nav = new VoidNavigator();
    speech = new FakeSpeech();
    ac = new AbortController();
  });

  afterEach(() => {
    ac.abort();
    document.body.innerHTML = '';
  });

  it('↓ sequence moves through nodes and speaks them', () => {
    const doc = makeDoc('<h1>Title</h1><button>Click me</button><a href="#">Link</a>');
    const nodes = buildReadingOrder(doc);
    nav.attach(doc, nodes, speech, ac.signal);

    nav.moveTo(0);
    expect(nav.index).toBe(0);
    expect(speech.utterances.length).toBeGreaterThan(0);

    nav.moveTo(1);
    expect(nav.index).toBe(1);
  });

  it('H key jumps to next heading', () => {
    const doc = makeDoc('<p>Some text</p><h2>Section</h2><button>Btn</button>');
    const nodes = buildReadingOrder(doc);
    nav.attach(doc, nodes, speech, ac.signal);

    // Dispatch H key
    const keyH = new KeyboardEvent('keydown', { key: 'H', bubbles: true, cancelable: true });
    doc.dispatchEvent(keyH);

    const current = nav.currentNode;
    expect(current?.kind).toBe('heading');
    expect(current?.name).toBe('Section');
  });

  it('Esc emits exit event', () => {
    const doc = makeDoc('<button>Btn</button>');
    const nodes = buildReadingOrder(doc);
    nav.attach(doc, nodes, speech, ac.signal);

    let exited = false;
    nav.on('exit', () => { exited = true; });

    const keyEsc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    doc.dispatchEvent(keyEsc);

    expect(exited).toBe(true);
  });

  it('Enter activates a button', () => {
    const doc = makeDoc('<button id="btn">Click me</button>');
    const nodes = buildReadingOrder(doc);
    nav.attach(doc, nodes, speech, ac.signal);

    let clicked = false;
    doc.getElementById('btn')!.addEventListener('click', () => { clicked = true; });

    nav.moveTo(0);

    const keyEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    doc.dispatchEvent(keyEnter);

    expect(clicked).toBe(true);
  });

  it('FakeSpeech records spoken utterances', () => {
    const doc = makeDoc('<h1>Hello</h1><button>Go</button>');
    const nodes = buildReadingOrder(doc);
    nav.attach(doc, nodes, speech, ac.signal);

    nav.moveTo(0);
    nav.moveTo(1);

    expect(speech.utterances.length).toBeGreaterThanOrEqual(2);
  });
});
