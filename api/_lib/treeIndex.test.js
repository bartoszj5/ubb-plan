import test from 'node:test';
import assert from 'node:assert/strict';
import { getTreeIndex } from './treeIndex.js';

test('concurrent visitors share one crawl, and an incomplete index is retried soon', async t => {
  let now = 1_800_000_000_000;
  t.mock.method(Date, 'now', () => now);
  let branchWorks = false;
  const fetchMock = t.mock.method(globalThis, 'fetch', async url => {
    if (String(url).includes('/left_menu.php')) return new Response("branch(1, 5, 0, 'Wydział')");
    return branchWorks
      ? new Response('<a href="plan.php?type=0&id=7">Inf/S/Ist/1sem/1gr/a</a>')
      : new Response('', { status: 500 });
  });

  const [first, second] = await Promise.all([getTreeIndex(), getTreeIndex()]);
  assert.equal(fetchMock.mock.callCount(), 2);
  assert.equal(first, second);
  assert.equal(first.complete, false);
  assert.equal(first.nodes.length, 1);

  branchWorks = true;
  now += 6 * 60 * 1000;
  const complete = await getTreeIndex();
  assert.equal(complete.complete, true);
  assert.equal(complete.nodes[1].name, 'Inf/S/Ist/1sem/1gr/a');

  now += 30 * 60 * 1000;
  await getTreeIndex();
  assert.equal(fetchMock.mock.callCount(), 4);
});
