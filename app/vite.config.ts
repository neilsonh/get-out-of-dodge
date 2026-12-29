const entry = process.env.DODGE_ENTRY === 'boot' ? ['boot.ts', 'boot.js'] : ['main.ts', 'main.mjs']

export default {
  root: import.meta.dirname,
  publicDir: false,
  build: { ssr: entry[0], target: 'node24', emptyOutDir: true, rolldownOptions: { external: ['electron'], output: { entryFileNames: entry[1] } } },
}
