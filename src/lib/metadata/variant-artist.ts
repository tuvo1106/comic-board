// Words that describe a variant's kind rather than who drew it. Stripped from
// the ends of a label; one left in the middle means the label isn't a name.
const DESCRIPTORS = new Set([
  "variant", "variants", "cover", "covers", "virgin", "sketch", "foil", "homage",
  "connecting", "incentive", "ratio", "retailer", "exclusive", "edition", "blank",
  "printing", "print", "second", "third", "fourth", "fifth", "facsimile", "anniversary",
  "logo", "trade", "dress", "movie", "photo", "card", "stock", "cardstock", "black",
  "white", "color", "colour", "b&w", "full", "art", "wraparound", "wrap", "around",
  "midtown", "comics", "convention", "con", "store", "spoiler", "design", "team",
  "launch", "party", "premiere", "direct", "market", "newsstand", "main", "open",
  "order", "foc", "glow", "metal", "chromium", "lenticular", "holo", "holofoil",
  "negative", "remastered", "classic", "new", "deluxe", "limited", "special", "and",
  "studio", "studios",
]);

const NAME_WORD = /^(?:\p{Lu}[\p{L}'’-]*\.?|\p{Lu}\.)$/u;

/**
 * The artist named in a variant cover label — "Alex Maleev Variant" →
 * "Alex Maleev". Deliberately conservative: anything that doesn't reduce to two
 * to four capitalised words returns null, since a wrong credit is worse than none.
 */
export function variantArtist(label: string): string | null {
  if (!/\bvariant\b/i.test(label)) return null;

  const words = label
    .replace(/\([^)]*\)/g, " ")
    // Leading "Cover B", "1:25", "Cover B 1:50" and similar letter/ratio tags.
    .replace(/^\s*(?:cover\s+[a-z]{1,2}\b)?[\s:-]*(?:\d+\s*:\s*\d+)?/i, " ")
    .split(/[\s,–—]+|\s-\s/)
    .map((w) => w.trim())
    .filter(Boolean);

  const isDescriptor = (w: string) => DESCRIPTORS.has(w.toLowerCase()) || /\d/.test(w);
  while (words.length && isDescriptor(words[0])) words.shift();
  while (words.length && isDescriptor(words[words.length - 1])) words.pop();

  if (words.length < 2 || words.length > 4) return null;
  if (!words.every((w) => NAME_WORD.test(w) && !isDescriptor(w))) return null;
  return words.join(" ");
}
