/** White space around a value is easy to paste by mistake, and the device compares exact bytes. */
export const surroundingSpaceWarnings = (label: string, text: string): string[] =>
  text === text.trim()
    ? []
    : [`The ${label} starts or ends with white space: check that it is meant.`];

export const isAscii = (text: string): boolean =>
  [...text].every(character => character.codePointAt(0)! <= 0x7f);
