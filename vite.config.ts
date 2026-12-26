import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** The portal sends /api to the BuildSphere API, so the browser sees one address and sign-in cookies stay private to it. */
const proxy = { '/api': { target: process.env.API_URL ?? 'http://localhost:4000', xfwd: true } };

export default defineConfig({ plugins: [react()], server: { port: 5174, proxy }, preview: { port: 5174, proxy } });
