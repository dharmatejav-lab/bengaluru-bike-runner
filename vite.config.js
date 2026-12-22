import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Local only: saves the recorded MP4 to exports/. No reload on edit, so a typed key is not lost.
export default {
  server: { hmr: false },
  plugins: [{
    name: 'save-video',
    configureServer(server) {
      server.middlewares.use('/__bench', (req, res) => {
        if (req.method !== 'POST') return res.writeHead(405).end();
        let body = '';
        req.on('data', (d) => { body += d; });
        req.on('end', () => {
          const dir = fileURLToPath(new URL('./evidence/', import.meta.url));
          mkdirSync(dir, { recursive: true });
          writeFileSync(`${dir}bench.json`, body.replace(/(mpk|msk)_[\w-]+/g, '$1_***'));
          res.end('ok');
        });
      });
      server.middlewares.use('/__video', (req, res) => {
        if (req.method !== 'POST') return res.writeHead(405).end();
        const chunks = [];
        req.on('data', (d) => chunks.push(d));
        req.on('end', () => {
          const dir = fileURLToPath(new URL('./exports/', import.meta.url));
          mkdirSync(dir, { recursive: true });
          const file = `${dir}bengaluru-bike-runner-preview.mp4`;
          writeFileSync(file, Buffer.concat(chunks));
          res.end(file);
        });
      });
    },
  }],
};
