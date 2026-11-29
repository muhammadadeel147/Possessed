/**
 * AI layer types. Providers never touch the DOM: fixers build plain request
 * objects, so providers are easy to fake in tests.
 */

/** Tiers that can produce an answer. "cache" is not a source; cached answers keep their original source. */
export type AiSource = 'prebaked' | 'on-device' | 'cloud' | 'heuristic';

export interface PreparedImage {
  /** JPEG bytes, longest side ≤ 512 px. */
  blob: Blob;
  /** Base64 of the JPEG, without the data: prefix. */
  base64: string;
  /** sha256 hex of the JPEG bytes. */
  hash: string;
  width: number;
  height: number;
}

export interface ImageRequest {
  src: string;
  hhId?: string;
  title?: string;
  /** Rendered size in CSS px, when known. */
  width?: number;
  height?: number;
  inLinkOrButton: boolean;
  figcaption?: string;
  nearestHeading?: string;
  /** First short piece of text in the image's container (e.g. a product name). */
  nearbyText?: string;
  /** Combined context string, ≤ 600 chars. */
  context: string;
  /** Lazily fetch and downscale the image. Memoised; may resolve to null (CORS, size). */
  getImage: () => Promise<PreparedImage | null>;
}

export interface ElementRequest {
  role: 'button' | 'link' | 'control';
  /** outerHTML, ≤ 1500 chars. */
  html: string;
  hhId?: string;
  text: string;
  title?: string;
  describedBy?: string;
  href?: string;
  /** Values of data-* attributes on the element. */
  dataHints: string[];
  /** Class names on the element and its descendants. */
  classHints: string[];
  /** <title> text inside an inline SVG, or `use` hrefs, or material-icons text. */
  iconHints: string[];
  context: string;
}

export interface AiAnswer {
  text: string;
  decorative?: boolean;
  source: AiSource;
}

export interface AiProvider {
  readonly id: AiSource;
  available(): Promise<boolean>;
  describeImage(req: ImageRequest): Promise<AiAnswer | null>;
  nameElement(req: ElementRequest): Promise<AiAnswer | null>;
}
