import assert from 'node:assert/strict';
import test from 'node:test';
import { runEngineSelfTests } from './privacyTests.ts';

for (const tc of runEngineSelfTests()) {
  test(tc.name, () => {
    assert.equal(tc.passed, true, tc.detail);
  });
}
