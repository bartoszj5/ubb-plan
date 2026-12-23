import { sendUBBError } from './_lib/ubb.js';
import { getTreeIndex } from './_lib/treeIndex.js';

export default async function handler(req, res) {
  try {
    const { nodes, complete } = await getTreeIndex();
    // Building the index takes seconds, so the CDN serves the previous one for a day while it refreshes.
    res.setHeader('Cache-Control', complete
      ? 'public, s-maxage=3600, stale-while-revalidate=86400'
      : 'public, s-maxage=300');
    res.status(200).json(nodes);
  } catch (error) {
    console.error('Error building tree index:', error);
    sendUBBError(res, error, 'Failed to build tree index');
  }
}
