export interface HighlightSegment {
  text: string;
  match: boolean;
}

const norm = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const extractSearchTerms = (query: string): string[] => {
  if (!query.trim()) return [];
  const terms: string[] = [];
  const regex = /(\w+):("([^"]+)"|\S+)|"([^"]+)"|(\S+)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(query)) !== null) {
    const val = match[3] ?? match[2] ?? match[4] ?? match[5];
    if (val && norm(val).length >= 2) {
      terms.push(norm(val));
    }
  }

  return Array.from(new Set(terms));
};

export const splitHighlight = (
  text: string | number | null | undefined,
  terms: string[],
): HighlightSegment[] => {
  const str = text === null || text === undefined ? '' : String(text);
  if (!str || terms.length === 0) {
    return [{ text: str, match: false }];
  }

  const normalized = norm(str);
  const ranges: Array<[number, number]> = [];

  for (const term of terms) {
    let idx = normalized.indexOf(term);
    while (idx !== -1) {
      ranges.push([idx, idx + term.length]);
      idx = normalized.indexOf(term, idx + term.length);
    }
  }

  if (ranges.length === 0) {
    return [{ text: str, match: false }];
  }

  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = ranges[i];
    if (curr[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], curr[1]);
    } else {
      merged.push(curr);
    }
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: str.slice(cursor, start), match: false });
    }
    segments.push({ text: str.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < str.length) {
    segments.push({ text: str.slice(cursor), match: false });
  }

  return segments;
};
