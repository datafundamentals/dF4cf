import {readFileSync} from 'node:fs';
import {defineConfig} from 'vite';

const {ports} = JSON.parse(
  readFileSync(new URL('../../companion.config.json', import.meta.url), 'utf8')
);
const server = {host: '127.0.0.1', port: ports.app, strictPort: true};

export default defineConfig({
  server: {
    ...server,
    proxy: {
      '/api': `http://127.0.0.1:${ports.api}`,
      '/cf-auth': `http://127.0.0.1:${ports.auth}`,
      '/cdn-cgi': `http://127.0.0.1:${ports.auth}`,
    },
  },
  preview: server,
});
