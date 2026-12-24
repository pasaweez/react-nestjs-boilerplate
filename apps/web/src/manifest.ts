/** What the examples plug into web. Core reads only this shape. */
export interface WebExamples {
  readonly nav: readonly { href: string; label: string }[];
}

export const noExamples: WebExamples = { nav: [] };
