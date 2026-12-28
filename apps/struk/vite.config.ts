import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const license = fs.readFileSync(path.resolve(here, '../../LICENSE'), 'utf8').trim();

/** Menyatukan JS dan CSS ke index.html supaya aplikasi cukup satu berkas. */
function satuBerkas(): Plugin {
  return {
    name: 'satu-berkas',
    enforce: 'post',
    generateBundle(_opts, bundle) {
      const html = bundle['index.html'];
      if (!html || html.type !== 'asset') return;
      let out = String(html.source);
      for (const [name, f] of Object.entries(bundle)) {
        if (f.type === 'chunk') {
          const code = f.code.replace(/<\/script/gi, '<\\/script');
          out = out.replace(/<script type="module"[^>]*><\/script>/, '');
          out = out.replace('</body>', () => `<script type="module">${code}</script>\n</body>`);
          delete bundle[name];
        } else if (name.endsWith('.css')) {
          out = out.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${String(f.source)}</style>`);
          delete bundle[name];
        }
      }
      html.source = out.replace(
        '<head>',
        () => `<head>\n<!--\nMesin struk: Thermal Studio, https://github.com/Faizpi/thermalstudio\n${license}\n-->`,
      );
    },
  };
}

/** Waktu build (WITA), ditampilkan di halaman supaya versi yang terbuka bisa dicek. */
const versi = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');

export default defineConfig({
  define: { __VERSI__: JSON.stringify(versi) },
  base: './',
  plugins: [satuBerkas()],
  resolve: { alias: { '@thermal-studio/core': path.resolve(here, '../../packages/core/src/index.ts') } },
});
