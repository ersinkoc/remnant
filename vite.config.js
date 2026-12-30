import { defineConfig } from 'vite'
import { startWorld } from './world-service.mjs'
function attach(server) {
  const service = startWorld()
  server.httpServer?.once('close', () => service.close())
}
export default defineConfig({
  server: { strictPort: true },
  preview: { strictPort: true },
  plugins: [{ name: 'remnant-local-world', configureServer: attach, configurePreviewServer: attach }],
})
