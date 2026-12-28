import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// Reading scanned PDF pages (Tesseract, on the device) needs its worker, its WebAssembly core and the English data
// from this site: served from node_modules while developing and copied into dist/ocr/ by a build.
const OCR_FILES: Record<string, string> = {
  'worker.min.js': 'node_modules/tesseract.js/dist/worker.min.js',
  'tesseract-core-relaxedsimd-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
  'eng.traineddata.gz': 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
}
const ocrFiles = () => ({
  name: 'ocr-files',
  configureServer(server: {
    middlewares: {
      use: (
        handler: (
          req: { url?: string },
          res: NodeJS.WritableStream & { setHeader: (k: string, v: string) => void },
          next: () => void,
        ) => void,
      ) => void
    }
  }) {
    server.middlewares.use((req, res, next) => {
      const name = req.url?.match(/^\/ocr\/([^?]+)/)?.[1]
      const file = name && OCR_FILES[name]
      if (!file) return next()
      res.setHeader('content-type', name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
      createReadStream(file).pipe(res)
    })
  },
  closeBundle() {
    if (!existsSync('dist')) return
    mkdirSync('dist/ocr', { recursive: true })
    for (const [name, file] of Object.entries(OCR_FILES)) copyFileSync(file, `dist/ocr/${name}`)
  },
})

// The store apps open the built pages from inside the app, where no server adds headers (public/_headers), so the rule
// that matters most is in the page as well. Left out while developing: Vite's own page script is inline.
const scriptRule = () => ({
  name: 'script-rule',
  apply: 'build' as const,
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'self'",
      },
      injectTo: 'head-prepend' as const,
    },
  ],
})

// Workers Builds runs the same build command on main and branch previews. Keep the
// preview browser bundle away from config.ts's production Supabase fallback and OAuth clients.
const isolatedPreview = Boolean(process.env.WORKERS_CI_BRANCH && process.env.WORKERS_CI_BRANCH !== 'main')
if (isolatedPreview) {
  process.env.VITE_SUPABASE_URL = 'https://noesis-preview.invalid'
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'local-preview-only'
  process.env.VITE_GOOGLE_DRIVE_CLIENT_ID = ''
  process.env.VITE_ONEDRIVE_CLIENT_ID = ''
  process.env.VITE_DROPBOX_APP_KEY = ''
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), ocrFiles(), scriptRule()],
  // Two pages: Noesis, and Noesis Notes at /notes/.
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        notes: fileURLToPath(new URL('./notes/index.html', import.meta.url)),
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
})
