/** Emails are plain text, except that **double asterisks** make words bold. */

/** The text in pieces, each bold or not. */
export function boldParts(text: string): { text: string; bold: boolean }[] {
  return text
    .split('**')
    .map((part, i) => ({ text: part, bold: i % 2 === 1 }))
    .filter((p) => p.text);
}

/** The text without the asterisks. */
export const plainText = (text: string) => text.replaceAll('**', '');
