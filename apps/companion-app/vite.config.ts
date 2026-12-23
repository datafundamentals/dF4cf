import {readFileSync} from 'node:fs';
import {defineConfig} from 'vite';

const {name, ports} = JSON.parse(
  readFileSync(new URL('../../companion.config.json', import.meta.url), 'utf8')
);
// SAitL prefixes the resources of its instances; people know them by the rest.
const appName = name.replace(/^saitl-/, '');
const server = {host: '127.0.0.1', port: ports.app, strictPort: true};

export default defineConfig({
  define: {'import.meta.env.VITE_COMPANION_APP_NAME': JSON.stringify(appName)},
  // Tells the browser tabs of several instances apart.
  plugins: [{
    name: 'companion-app-title',
    transformIndexHtml: (html) =>
      html.replace('<title>Companion App</title>', `<title>${appName}</title>`),
  }],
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
