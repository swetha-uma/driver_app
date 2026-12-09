const HONORIFICS = new Set(['mr', 'mrs', 'ms', 'miss', 'mx', 'dr', 'prof']);

/**
 * First letter for a round avatar — skips a leading honorific ("Mr", "Dr", …)
 * since that's a greeting, not part of the name.
 */
export function getNameInitial(name, fallback = '?') {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  let first = words[0];
  if (words.length > 1 && first && HONORIFICS.has(first.replace(/\.+$/, '').toLowerCase())) {
    first = words[1];
  }
  return (first || fallback).charAt(0).toUpperCase();
}
