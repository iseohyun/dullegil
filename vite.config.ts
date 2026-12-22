import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { BUILD_TAG } from './src/version';
import { localTrailPlugin } from './vite.local-trail.mjs';

// 빌드 표시(BUILD_TAG)를 번들 파일 이름에 넣어 배포 즉시 강제 새로고침 없이 새 번들을 받게 한다.
export default defineConfig({
  base: './',
  plugins: [react(), localTrailPlugin()],
  server: { port: 5182 },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        entryFileNames: `assets/[name]-${BUILD_TAG}-[hash].js`,
        chunkFileNames: `assets/[name]-${BUILD_TAG}-[hash].js`,
        assetFileNames: `assets/[name]-${BUILD_TAG}-[hash].[ext]`,
        manualChunks: { leaflet: ['leaflet'] },
      },
    },
  },
});
