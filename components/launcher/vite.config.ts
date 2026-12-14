import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const masterTarget = env.VITE_MASTER || 'https://master.gtmp.ir'

  return {
    plugins: [react()],
    base: './',
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src')
      }
    },
    server: {
      port: 5173,
      strictPort: true,
      host: '0.0.0.0',
      allowedHosts: true,
      proxy: {
        '/api': {
          target: masterTarget,
          changeOrigin: true
        },
        '/health': {
          target: masterTarget,
          changeOrigin: true
        },
        '/artifacts': {
          target: masterTarget,
          changeOrigin: true
        }
      }
    },
    preview: {
      host: '0.0.0.0',
      port: 5173,
      allowedHosts: true
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true
    }
  }
})
