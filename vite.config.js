import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Writes the list of built files (and a version) into dist/sw.js, so the service
// worker can save the whole app on the phone: it opens fast and works offline.
function swAssets() {
  let files = []
  let outDir = 'dist'
  return {
    name: 'gavvy-sw-assets',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    generateBundle(_, bundle) { files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'index.html').map((f) => `/${f}`) },
    closeBundle() {
      const path = join(outDir, 'sw.js')
      const html = readFileSync(join(outDir, 'index.html'), 'utf8')
      const version = createHash('sha256').update(html + files.join()).digest('hex').slice(0, 10)
      const sw = readFileSync(path, 'utf8')
        .replace("const VERSION = 'dev'", `const VERSION = '${version}'`)
        .replace('const ASSETS = []', `const ASSETS = ${JSON.stringify(files)}`)
      writeFileSync(path, sw)
    },
  }
}

export default defineConfig({
  plugins: [react(), swAssets()],
  build: {
    rolldownOptions: {
      output: {
        // Libraries in files of their own: those keep their name when only the app changes, so an update
        // doesn't download them again (public/sw.js)
        codeSplitting: {
          groups: [
            { name: 'mediabunny', test: /node_modules\/mediabunny\// },
            { name: 'leaflet', test: /node_modules\/leaflet\/.*\.js$/ },
            { name: 'libs', test: /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|cookie|set-cookie-parser|@supabase|iceberg-js|tslib)\// },
          ],
        },
      },
    },
  },
})
