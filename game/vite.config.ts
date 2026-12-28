import { defineConfig } from 'vite'
import { desk } from './desk.ts'

export default defineConfig({ publicDir: '../towns', cacheDir: '.vite', plugins: [desk()], worker: { format: 'es' } })
