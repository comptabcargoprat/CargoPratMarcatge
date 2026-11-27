import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages serveix el repo a /CargoPratMarcatge/
export default defineConfig({
  base: '/CargoPratMarcatge/',
  plugins: [react(), tailwindcss()],
})
