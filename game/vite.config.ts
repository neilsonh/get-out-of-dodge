import { defineConfig } from 'vite'
import { desk } from './desk.ts'

export default defineConfig({ publicDir: '../towns', plugins: [desk()], worker: { format: 'es' } })
