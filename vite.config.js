import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base '/' : le site répond sur /equipe et /client (Netlify renvoie tout vers index.html).
// BASE=./ npm run build donne une version à chemins relatifs (aperçu hors Netlify).
export default defineConfig({ plugins: [react()], base: process.env.BASE || '/', build: { chunkSizeWarningLimit: 800 } });
