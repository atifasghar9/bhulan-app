import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' keeps asset paths relative, so the same build works on
// app.bhulanerp.com and inside a preview page.
export default defineConfig({
  base: './',
  plugins: [react()],
})
