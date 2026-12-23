import express from 'express';
import cors from 'cors';

import faculties from '../api/faculties.js';
import tree from '../api/tree.js';
import treeIndex from '../api/tree-index.js';
import notices from '../api/notices.js';
import sitemap from '../api/sitemap.js';
import search from '../api/search.js';
import schedule from '../api/schedule/[type]/[id].js';
import groupInfo from '../api/group-info/[type]/[id].js';
import scheduleHtml from '../api/schedule-html/[type]/[id].js';

const app = express();
// Hosting panels pass the port as SERVER_PORT, or it is kept in .env next to this file.
try { process.loadEnvFile(new URL('./.env', import.meta.url)); } catch { /* no .env or older Node */ }
const PORT = process.env.PORT || process.env.SERVER_PORT || process.env.DEFAULT_PORT || 3001;

app.use(cors({ exposedHeaders: ['X-UBB-Fetched-At'] }));

function vercel(handler) {
    return (req, res) => {
        Object.defineProperty(req, 'query', {
            value: { ...req.query, ...req.params },
            writable: true,
            configurable: true,
        });
        return handler(req, res);
    };
}

app.get('/api/faculties', vercel(faculties));
app.get('/api/tree', vercel(tree));
app.get('/api/tree-index', vercel(treeIndex));
app.get('/api/notices', vercel(notices));
app.get('/api/sitemap', vercel(sitemap));
app.get('/api/search', vercel(search));
app.get('/api/schedule/:type/:id', vercel(schedule));
app.get('/api/group-info/:type/:id', vercel(groupInfo));
app.get('/api/schedule-html/:type/:id', vercel(scheduleHtml));

app.listen(PORT, () => {
    console.log(`🚀 UBB Plan Proxy Server running on http://localhost:${PORT}`);
});
