import type { BibEntry } from './types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;');
}

function cleanBibValue(raw: string): string {
  let text = raw.trim();
  if (
    (text.startsWith('{') && text.endsWith('}')) ||
    (text.startsWith('"') && text.endsWith('"'))
  ) {
    text = text.slice(1, -1);
  }
  return text
    .replace(/\\&/gu, '&')
    .replace(/\\%/gu, '%')
    .replace(/\\_/gu, '_')
    .replace(/--+/gu, '–')
    .replace(/\{([^{}]*)\}/gu, '$1')
    .replace(/\{([^{}]*)\}/gu, '$1')
    .replace(/\s+/gu, ' ')
    .trim();
}

function readBalancedBibEntry(
  source: string,
  openIndex: number,
): { body: string; endIndex: number } | null {
  const openChar = source[openIndex];
  const closeChar = openChar === '(' ? ')' : '}';
  let depth = 0;
  let inQuotes = false;

  for (let i = openIndex; i < source.length; i += 1) {
    const ch = source[i];
    const prev = i > 0 ? source[i - 1] : '';
    if (ch === '"' && prev !== '\\' && depth === 1) {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === '{' || (openChar === '(' && ch === '(')) {
        depth += 1;
      } else if (ch === '}' || (closeChar === ')' && ch === ')')) {
        depth -= 1;
        if (depth === 0) {
          return {
            body: source.slice(openIndex + 1, i),
            endIndex: i,
          };
        }
      }
    }
  }

  return null;
}

function parseBibFields(body: string): { key: string; fields: Record<string, string> } | null {
  const commaIdx = body.indexOf(',');
  if (commaIdx < 0) return null;
  const key = body.slice(0, commaIdx).trim();
  if (!key) return null;

  const rest = body.slice(commaIdx + 1);
  const fields: Record<string, string> = {};
  let i = 0;

  while (i < rest.length) {
    while (i < rest.length && /[\s,]/u.test(rest[i])) i += 1;
    if (i >= rest.length) break;

    const nameStart = i;
    while (i < rest.length && /[A-Za-z0-9_-]/u.test(rest[i])) i += 1;
    const fieldName = rest.slice(nameStart, i).trim().toLowerCase();
    if (!fieldName) {
      i += 1;
      continue;
    }

    while (i < rest.length && /\s/u.test(rest[i])) i += 1;
    if (rest[i] !== '=') {
      while (i < rest.length && rest[i] !== ',') i += 1;
      continue;
    }
    i += 1; // skip '='
    while (i < rest.length && /\s/u.test(rest[i])) i += 1;

    let rawValue = '';
    if (rest[i] === '{') {
      let depth = 0;
      const valStart = i;
      while (i < rest.length) {
        if (rest[i] === '{' && rest[i - 1] !== '\\') depth += 1;
        else if (rest[i] === '}' && rest[i - 1] !== '\\') {
          depth -= 1;
          if (depth === 0) {
            i += 1;
            break;
          }
        }
        i += 1;
      }
      rawValue = rest.slice(valStart, i);
    } else if (rest[i] === '"') {
      const valStart = i;
      i += 1;
      let braceDepth = 0;
      while (i < rest.length) {
        if (rest[i] === '{' && rest[i - 1] !== '\\') braceDepth += 1;
        else if (rest[i] === '}' && rest[i - 1] !== '\\') braceDepth = Math.max(0, braceDepth - 1);
        else if (rest[i] === '"' && rest[i - 1] !== '\\' && braceDepth === 0) {
          i += 1;
          break;
        }
        i += 1;
      }
      rawValue = rest.slice(valStart, i);
    } else {
      const valStart = i;
      while (i < rest.length && rest[i] !== ',' && rest[i] !== '\n' && rest[i] !== '\r') {
        i += 1;
      }
      rawValue = rest.slice(valStart, i);
    }

    fields[fieldName] = cleanBibValue(rawValue);
  }

  return { key, fields };
}

/**
 * Parses BibTeX entries (`@article`, `@inproceedings`, `@book`, `@misc`, etc.)
 * into normalized structured bibliographic records.
 */
export function parseBibTex(source: string): BibEntry[] {
  const entries: BibEntry[] = [];
  const seenKeys = new Set<string>();
  const entryHeaderRegex = /@([A-Za-z]+)\s*([{(])/gu;

  let match: RegExpExecArray | null;
  while ((match = entryHeaderRegex.exec(source)) !== null) {
    const entryType = (match[1] ?? '').toLowerCase();
    const openIndex = match.index + match[0].length - 1;
    const balanced = readBalancedBibEntry(source, openIndex);
    if (!balanced) continue;

    entryHeaderRegex.lastIndex = balanced.endIndex + 1;

    if (entryType === 'comment' || entryType === 'preamble' || entryType === 'string') {
      continue;
    }

    const parsed = parseBibFields(balanced.body);
    if (!parsed || seenKeys.has(parsed.key)) continue;
    seenKeys.add(parsed.key);

    const f = parsed.fields;
    const venue =
      f.journal ||
      f.booktitle ||
      f.publisher ||
      f.institution ||
      f.school ||
      f.howpublished ||
      '';

    entries.push({
      key: parsed.key,
      type: entryType,
      title: f.title || parsed.key,
      author: f.author || f.editor || 'Anonymous',
      year: f.year || 'n.d.',
      venue,
      volume: f.volume || '',
      pages: f.pages || '',
      doi: f.doi || '',
      url: f.url || '',
      raw: source.slice(match.index, balanced.endIndex + 1).trim(),
    });
  }

  return entries;
}

export function formatBibAuthorList(rawAuthor: string): string {
  const authors = rawAuthor
    .split(/\s+and\s+/iu)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      if (part.includes(',')) {
        const [last, first] = part.split(',').map((s) => s.trim());
        return first ? `${first} ${last}` : last;
      }
      return part;
    });

  if (authors.length === 0) return 'Anonymous';
  if (authors.length === 1) return authors[0];
  if (authors.length === 2) return `${authors[0]} and ${authors[1]}`;
  return `${authors.slice(0, -1).join(', ')}, and ${authors[authors.length - 1]}`;
}

export function formatBibEntryHtml(entry: BibEntry, citationNumber: number): string {
  const authors = escapeHtml(formatBibAuthorList(entry.author));
  const title = escapeHtml(entry.title);
  const venue = entry.venue ? `<em>${escapeHtml(entry.venue)}</em>` : '';
  const volume = entry.volume ? `, vol. ${escapeHtml(entry.volume)}` : '';
  const pages = entry.pages ? `, pp. ${escapeHtml(entry.pages)}` : '';
  const year = entry.year ? `, ${escapeHtml(entry.year)}` : '';
  const doi = entry.doi ? ` <span class="tex-bib-doi">doi:${escapeHtml(entry.doi)}</span>` : '';

  const details = [venue ? `${venue}${volume}${pages}${year}` : year.replace(/^,\s*/u, '')]
    .filter(Boolean)
    .join('');

  return (
    `<li id="bib-${escapeHtml(entry.key)}" class="tex-bib-item" data-bib-key="${escapeHtml(entry.key)}">` +
    `<span class="tex-bib-num">[${citationNumber}]</span>` +
    `<span class="tex-bib-text">${authors}, &ldquo;${title},&rdquo; ${details}.${doi}</span>` +
    `</li>`
  );
}

/**
 * Merges a generated BibTeX entry into an existing `.bib` file without duplicating keys.
 */
export function mergeBibEntryIntoSource(
  existingBib: string,
  candidateBib: string,
): { readonly updated: string; readonly addedKey: string | null } {
  const trimmedCandidate = candidateBib.trim();
  if (!trimmedCandidate) {
    return { updated: existingBib, addedKey: null };
  }
  const candidateEntries = parseBibTex(trimmedCandidate);
  if (candidateEntries.length === 0) {
    return { updated: existingBib, addedKey: null };
  }

  const existingEntries = parseBibTex(existingBib);
  const existingKeys = new Set(existingEntries.map((e) => e.key));
  const toAdd = candidateEntries.filter((e) => !existingKeys.has(e.key));
  if (toAdd.length === 0) {
    return { updated: existingBib, addedKey: null };
  }

  const addition = toAdd.map((e) => e.raw).join('\n\n');
  const separator = existingBib.trim().length > 0 ? '\n\n' : '';
  return {
    updated: `${existingBib.trimEnd()}${separator}${addition}\n`,
    addedKey: toAdd[0].key,
  };
}
