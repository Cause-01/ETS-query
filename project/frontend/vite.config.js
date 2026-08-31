// vite.config.js
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: [
      '9706e7d.r36.cpolar.top',//frontend 地址
      '9706e7d.r36.cpolar.top',//一致
      'localhost'
    ],
    hmr: {
      host: '9706e7d.r36.cpolar.top',//正确的hrm 一致host
      protocol: 'wss',
      clientPort: 443
    },
    proxy: {
      '/api': {
        target: 'http://localhost:8000',//固定80端
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path
      }
    }
  }
})