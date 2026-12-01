import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { codeIn, filesIn, lineAt, nodesOf, parsed, textOf } from './tree.ts';

function commentsIn(file: string): string[] {
  const source = parsed(file),
    text = source.getFullText(),
    seen = new Set<number>();
  const at = (ranges: ts.CommentRange[] | undefined) => {
    for (const r of ranges ?? []) seen.add(r.pos);
  };
  for (const node of nodesOf(source)) {
    at(ts.getLeadingCommentRanges(text, node.pos));
    at(ts.getTrailingCommentRanges(text, node.end));
  }
  return [...seen]
    .sort((a, b) => a - b)
    .map((pos) => `${file}:${lineAt(source, pos)}`);
}

const EXPLAINED: Record<string, string> = {
  'tests/sim/bot/hand-worked.test.ts':
    'its expected answers are worked by hand from the stat table, and the working is shown beside each case',
};

test('no file in src, tests or tools carries a comment, but the one whose comments show hand-worked answers', () => {
  assert.deepEqual(
    codeIn('src', 'tests', 'tools')
      .filter((file) => !(file in EXPLAINED))
      .flatMap(commentsIn),
    []
  );
  for (const [file, why] of Object.entries(EXPLAINED)) {
    assert.ok(why.length > 0, file);
    assert.ok(commentsIn(file).length > 0, `${file} no longer needs its leave`);
  }
});

const MARKS: Record<string, readonly RegExp[]> = {
  css: [/\/\*/],
  html: [/<!--/, /\/\*/],
};

function marksIn(file: string, text: string): string[] {
  const ending = file.slice(file.lastIndexOf('.') + 1);
  if (ending === 'json') {
    try {
      JSON.parse(text);
      return [];
    } catch {
      return [`${file}: not plain JSON`];
    }
  }
  return (MARKS[ending] ?? []).flatMap((mark) =>
    text
      .split('\n')
      .flatMap((line, i) => (mark.test(line) ? [`${file}:${i + 1}`] : []))
  );
}

const SOURCES = ['index.html', ...['src', 'tests', 'tools'].flatMap(filesIn)];

test('no stylesheet, page or data file in src, tests, tools or the page itself carries a comment', () => {
  const others = SOURCES.filter((f) => !/\.(ts|js|mjs)$/.test(f));
  assert.ok(others.includes('src/app/page.css'));
  assert.ok(others.includes('tools/app/debug.html'));
  assert.deepEqual(
    others.flatMap((f) => marksIn(f, textOf(f))),
    []
  );
});

test('a comment in a stylesheet, a page or a data file is found', () => {
  assert.deepEqual(marksIn('a.css', 'b {}\n/* c */'), ['a.css:2']);
  assert.deepEqual(marksIn('a.html', '<!-- b -->'), ['a.html:1']);
  assert.deepEqual(marksIn('a.json', '{ // b\n}'), ['a.json: not plain JSON']);
});
