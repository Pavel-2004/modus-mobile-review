/**
 * Markdown (GFM-oriented) helpers for the mobile notes editor — conceptually aligned with
 * desktop notes (headings, lists, tables) stored as Markdown.
 */

export function getLineBounds(text: string, cursor: number): { lineStart: number; lineEnd: number } {
  const safeCursor = Math.max(0, Math.min(cursor, text.length));
  const before = text.slice(0, safeCursor);
  const lineStart = before.lastIndexOf('\n') + 1;
  const afterCursor = text.slice(safeCursor);
  const nextNl = afterCursor.indexOf('\n');
  const lineEnd = nextNl === -1 ? text.length : safeCursor + nextNl;
  return { lineStart, lineEnd };
}

function parseHeadingPrefix(line: string): { level: number; content: string } {
  const m = line.match(/^(#{1,6})\s+(.*)$/);
  if (m) return { level: m[1].length, content: m[2] };
  return { level: 0, content: line };
}

/** Cycles current line: paragraph → # → ## → ### → paragraph (desktop-style heading ladder). */
export function cycleHeadingLine(text: string, cursor: number): { text: string; cursor: number } {
  const { lineStart, lineEnd } = getLineBounds(text, cursor);
  const line = text.slice(lineStart, lineEnd);
  const { level, content } = parseHeadingPrefix(line);
  const nextLevel = level >= 3 ? 0 : level + 1;
  const newLine = nextLevel === 0 ? content : `${'#'.repeat(nextLevel)} ${content}`;
  const newText = text.slice(0, lineStart) + newLine + text.slice(lineEnd);
  const delta = newLine.length - line.length;
  return { text: newText, cursor: cursor + delta };
}

function lineIndentAndRest(line: string): { indent: string; rest: string } {
  const indent = line.match(/^(\s*)/)?.[1] ?? '';
  return { indent, rest: line.slice(indent.length) };
}

function replaceCurrentLine(
  text: string,
  cursor: number,
  oldLine: string,
  newLine: string
): { text: string; cursor: number } {
  const { lineStart, lineEnd } = getLineBounds(text, cursor);
  const newText = text.slice(0, lineStart) + newLine + text.slice(lineEnd);
  const delta = newLine.length - oldLine.length;
  return { text: newText, cursor: cursor + delta };
}

/** Strip list / heading prefix from inner content (keep indent). Task lines before plain bullets. */
function stripMarkersForList(rest: string): string {
  let r = rest;
  r = r.replace(/^-\s*\[[ xX]\]\s+/, '');
  r = r.replace(/^\d+\.\s+/, '');
  r = r.replace(/^-\s+(?!\[)/, '');
  r = r.replace(/^#{1,6}\s+/, '');
  return r;
}

/** GFM unordered list `- ` (not task items). */
export function toggleBulletLine(text: string, cursor: number): { text: string; cursor: number } {
  const { lineStart, lineEnd } = getLineBounds(text, cursor);
  const line = text.slice(lineStart, lineEnd);
  const { indent, rest } = lineIndentAndRest(line);

  if (/^-\s+(?!\[)/.test(rest)) {
    const newLine = indent + rest.replace(/^-\s+/, '');
    return replaceCurrentLine(text, cursor, line, newLine);
  }

  const stripped = stripMarkersForList(rest);
  const newLine = `${indent}- ${stripped}`;
  return replaceCurrentLine(text, cursor, line, newLine);
}

/** GFM ordered list `1. ` */
export function toggleOrderedListLine(text: string, cursor: number): { text: string; cursor: number } {
  const { lineStart, lineEnd } = getLineBounds(text, cursor);
  const line = text.slice(lineStart, lineEnd);
  const { indent, rest } = lineIndentAndRest(line);

  if (/^\d+\.\s+/.test(rest)) {
    const newLine = indent + rest.replace(/^\d+\.\s+/, '');
    return replaceCurrentLine(text, cursor, line, newLine);
  }

  const stripped = stripMarkersForList(rest);
  const newLine = `${indent}1. ${stripped}`;
  return replaceCurrentLine(text, cursor, line, newLine);
}

/** GFM task list `- [ ] ` */
export function toggleTaskListLine(text: string, cursor: number): { text: string; cursor: number } {
  const { lineStart, lineEnd } = getLineBounds(text, cursor);
  const line = text.slice(lineStart, lineEnd);
  const { indent, rest } = lineIndentAndRest(line);

  if (/^-\s*\[[ xX]\]\s+/.test(rest)) {
    const newLine = indent + rest.replace(/^-\s*\[[ xX]\]\s+/, '');
    return replaceCurrentLine(text, cursor, line, newLine);
  }

  const stripped = stripMarkersForList(rest);
  const newLine = `${indent}- [ ] ${stripped}`;
  return replaceCurrentLine(text, cursor, line, newLine);
}

/** Set current line to markdown H1 or H2 (desktop toolbar). */
export function setLineHeadingLevel(
  text: string,
  cursor: number,
  level: 1 | 2
): { text: string; cursor: number } {
  const { lineStart, lineEnd } = getLineBounds(text, cursor);
  const line = text.slice(lineStart, lineEnd);
  const { indent, rest } = lineIndentAndRest(line);
  const stripped = stripMarkersForList(rest);
  const hashes = '#'.repeat(level);
  const newLine = `${indent}${hashes} ${stripped}`;
  return replaceCurrentLine(text, cursor, line, newLine);
}

/** Wrap selection with `**` (bold); empty selection inserts markers with caret inside). */
export function wrapBold(text: string, start: number, end: number): { text: string; cursor: number } {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  const sel = text.slice(s, e);
  if (s === e) {
    const ins = '****';
    const newText = text.slice(0, s) + ins + text.slice(e);
    return { text: newText, cursor: s + 2 };
  }
  if (sel.startsWith('**') && sel.endsWith('**') && sel.length >= 4) {
    const inner = sel.slice(2, -2);
    const newText = text.slice(0, s) + inner + text.slice(e);
    return { text: newText, cursor: s + inner.length };
  }
  const newText = text.slice(0, s) + '**' + sel + '**' + text.slice(e);
  return { text: newText, cursor: s + 2 + sel.length + 2 };
}

/** Wrap selection with `*` (italic); empty selection inserts pair with caret inside). */
export function wrapItalic(text: string, start: number, end: number): { text: string; cursor: number } {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  const sel = text.slice(s, e);
  if (s === e) {
    const ins = '**';
    const newText = text.slice(0, s) + ins + text.slice(e);
    return { text: newText, cursor: s + 1 };
  }
  if (
    sel.startsWith('*') &&
    sel.endsWith('*') &&
    sel.length >= 2 &&
    !sel.startsWith('**') &&
    !sel.endsWith('**')
  ) {
    const inner = sel.slice(1, -1);
    const newText = text.slice(0, s) + inner + text.slice(e);
    return { text: newText, cursor: s + inner.length };
  }
  const newText = text.slice(0, s) + '*' + sel + '*' + text.slice(e);
  return { text: newText, cursor: s + 1 + sel.length + 1 };
}

const GFM_TABLE_TEMPLATE = '\n|  |  |\n| --- | --- |\n|  |  |\n';

export function insertAtSelection(
  text: string,
  start: number,
  end: number,
  insert: string
): { text: string; cursor: number } {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  const newText = text.slice(0, s) + insert + text.slice(e);
  return { text: newText, cursor: s + insert.length };
}

export function insertTableAtCursor(
  text: string,
  start: number,
  end: number
): { text: string; cursor: number } {
  return insertAtSelection(text, start, end, GFM_TABLE_TEMPLATE);
}
