export default {
  root: import.meta.dirname,
  publicDir: false,
  build: { ssr: 'main.ts', target: 'node24', emptyOutDir: true, rolldownOptions: { external: ['electron'], output: { entryFileNames: 'main.js' } } },
}
