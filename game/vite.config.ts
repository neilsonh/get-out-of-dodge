import { defineConfig } from 'vite'
import { desk } from './plugin.ts'

export default defineConfig({ publicDir: '../towns', cacheDir: '.vite', plugins: [desk()], build: { copyPublicDir: false }, worker: { format: 'es' } })
