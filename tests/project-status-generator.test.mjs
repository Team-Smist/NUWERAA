import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertVerifiedGateEvidence,
  escapeMarkdownCell,
  memberTrackingStatus,
  sha256,
} from '../scripts/generate-project-status.mjs';

test('escapes markdown table cell delimiters and line breaks', () => {
  assert.equal(escapeMarkdownCell('a|b\nc<d>'), 'a\\|b c&lt;d&gt;');
});

test('does not infer implementation progress from an open issue', () => {
  assert.equal(memberTrackingStatus({ state: 'open' }), 'OPEN — progress is not inferred');
});

test('closed issue state is not itself treated as verified acceptance', () => {
  assert.equal(memberTrackingStatus({ state: 'closed' }), 'CLOSED — acceptance evidence must be checked');
});

test('verified gate requires both a merged PR and successful completed CI', () => {
  assert.doesNotThrow(() => assertVerifiedGateEvidence(
    { id: 'foundation', status: 'VERIFIED' },
    [
      { type: 'pull_request', merged: true },
      { type: 'workflow_run', status: 'completed', conclusion: 'success' },
    ],
  ));
});

test('verified gate fails closed when CI is missing or unsuccessful', () => {
  assert.throws(() => assertVerifiedGateEvidence(
    { id: 'security', status: 'VERIFIED' },
    [{ type: 'pull_request', merged: true }],
  ), /lacks a live merged-PR and successful-CI evidence pair/);
  assert.throws(() => assertVerifiedGateEvidence(
    { id: 'security', status: 'VERIFIED' },
    [
      { type: 'pull_request', merged: true },
      { type: 'workflow_run', status: 'completed', conclusion: 'failure' },
    ],
  ), /lacks a live merged-PR and successful-CI evidence pair/);
});

test('hash is deterministic for the same source payload', () => {
  assert.equal(sha256('{"source":"main"}'), sha256('{"source":"main"}'));
  assert.notEqual(sha256('{"source":"main"}'), sha256('{"source":"different"}'));
});
