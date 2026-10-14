import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // The 360 viewer's chunk is about 630 kB, nearly all of it three.js, which can't be split
    // further. It loads with the first panorama, not with the home screen.
    chunkSizeWarningLimit: 650,
  },
});
