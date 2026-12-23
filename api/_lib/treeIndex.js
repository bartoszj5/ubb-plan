import { fetchFromUBB, parseFaculties, parseTreeNodes } from './parsers.js';

const MAX_DEPTH = 5;
const CONCURRENCY = 20;
const CACHE_TTL = 60 * 60 * 1000;
const INCOMPLETE_TTL = 5 * 60 * 1000;

let cached = null;
let cacheTimestamp = 0;
let pending = null;

function createLimiter(concurrency) {
  let active = 0;
  const queue = [];

  return function limit(fn) {
    return new Promise((resolve, reject) => {
      const run = async () => {
        active++;
        try {
          resolve(await fn());
        } catch (e) {
          reject(e);
        } finally {
          active--;
          if (queue.length > 0) queue.shift()();
        }
      };

      if (active < concurrency) {
        run();
      } else {
        queue.push(run);
      }
    });
  };
}

async function buildIndex() {
  const limit = createLimiter(CONCURRENCY);

  const facRes = await fetchFromUBB('/left_menu.php?type=1');
  const facHtml = await facRes.text();
  const faculties = parseFaculties(facHtml);

  const allNodes = [];
  let complete = faculties.length > 0;

  async function crawlNode(node, path, depth) {
    allNodes.push({
      id: node.id,
      name: node.name,
      type: node.type,
      scheduleType: node.scheduleType || null,
      hasChildren: node.hasChildren,
      path,
    });

    if (!node.hasChildren || depth >= MAX_DEPTH) return;

    try {
      const children = await limit(async () => {
        const res = await fetchFromUBB(
          `/left_menu_feed.php?type=1&branch=${node.id}&link=0&iPos=0`
        );
        const html = await res.text();
        return parseTreeNodes(html, node.id);
      });

      await Promise.all(
        children.map(child =>
          crawlNode(child, [...path, child.name], depth + 1)
        )
      );
    } catch {
      complete = false;
    }
  }

  await Promise.all(
    faculties.map(fac => crawlNode(fac, [fac.name], 1))
  );

  return { nodes: allNodes, complete };
}

/**
 * Full catalogue of faculties, branches and group plans, cached per instance for an hour.
 * When some branches could not be read, `complete` is false and the result is kept only briefly.
 */
export async function getTreeIndex() {
  const ttl = cached?.complete ? CACHE_TTL : INCOMPLETE_TTL;
  if (cached && Date.now() - cacheTimestamp <= ttl) return cached;
  // Visitors arriving during the crawl share it instead of each starting hundreds of UBB requests.
  pending ??= buildIndex().then(index => {
    cached = index;
    cacheTimestamp = Date.now();
    return index;
  }).finally(() => { pending = null; });
  return pending;
}
