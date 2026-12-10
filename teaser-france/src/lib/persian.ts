const FA = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/** Latin (0-9) and Arabic-Indic (٠-٩) digits -> Persian digits (۰-۹). */
export const toPersianDigits = (s: string): string =>
  s.replace(/[0-9]/g, (d) => FA[Number(d)]).replace(/[٠-٩]/g, (d) => FA[d.charCodeAt(0) - 0x0660]);

/** True while the opening date is still the bracketed placeholder. */
export const hasPlaceholder = (s: string) => /\[[^\]]*\]/.test(s);

/**
 * Splits a long line into two balanced lines, preferring a break right after
 * "..." / "،" / "؛" near the middle. The text itself is never altered
 * (one space is turned into a line break).
 */
export const splitForDisplay = (text: string, maxChars: number): string[] => {
  if (text.length <= maxChars) return [text];
  const mid = text.length / 2;
  const spaces: number[] = [];
  for (let i = 0; i < text.length; i++) if (text[i] === ' ') spaces.push(i);
  if (!spaces.length) return [text];
  const score = (i: number) => {
    const prev = text.slice(Math.max(0, i - 3), i);
    const punct = prev.endsWith('...') || prev.endsWith('،') || prev.endsWith('؛') ? 0.15 : 1;
    return (Math.abs(i - mid) / text.length) * punct + (punct < 1 ? 0 : 0.05);
  };
  const best = spaces.reduce((a, b) => (score(b) < score(a) ? b : a));
  return [text.slice(0, best), text.slice(best + 1)];
};
