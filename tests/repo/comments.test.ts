import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { codeIn, lineAt, nodesOf, parsed } from './tree.ts';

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

test('no file in src, tests or tools carries a comment', () => {
  assert.deepEqual(codeIn('src', 'tests', 'tools').flatMap(commentsIn), []);
});
