import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dùng 127.0.0.1 thay vì localhost để tránh lỗi phân giải IPv6 (::1) trên Windows khi backend bind 0.0.0.0
const backendTarget = process.env.VITE_BACKEND_TARGET || 'http://127.0.0.1:5001';

const proxyConfig = {
  '/api': {
    target: backendTarget,
    changeOrigin: true,
  },
  '/uploads': {
    target: backendTarget,
    changeOrigin: true,
  },
  '/database/anh': {
    target: backendTarget,
    changeOrigin: true,
  },
  '/api-docs': {
    target: backendTarget,
    changeOrigin: true,
  },
};

// Mở cổng 5173 trên 0.0.0.0 để mọi thiết bị cùng mạng Wi-Fi/LAN truy cập được
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: proxyConfig,
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    proxy: proxyConfig,
  },
});
