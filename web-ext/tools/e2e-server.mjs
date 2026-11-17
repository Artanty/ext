/**
 * Throwaway e2e endpoint for the sample remote's HTTP submit action.
 * Logs every request to stdout; POST /notes answers {ok:true}.
 */
import { createServer } from 'node:http';

createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
        const body = Buffer.concat(chunks).toString();
        console.log(JSON.stringify({ t: new Date().toISOString(), method: req.method, url: req.url, body }));
        res.setHeader('content-type', 'application/json');
        res.setHeader('access-control-allow-origin', '*');
        if (req.method === 'POST') {
            res.end(JSON.stringify({ ok: true, received: body }));
        } else {
            res.end(JSON.stringify({ hello: 'web-ext e2e' }));
        }
    });
}).listen(8787, '127.0.0.1', () => console.log('e2e server on http://127.0.0.1:8787'));
