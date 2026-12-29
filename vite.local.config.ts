import { defineConfig, mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import base from './vite.config';

// Runs the app on your own computer, outside AppDeploy.
export default mergeConfig(base, defineConfig({
  resolve: { alias: { '@appdeploy/client': fileURLToPath(new URL('./dev/appdeploy-client.ts', import.meta.url)) } },
  server: { port: 5199, strictPort: true }
}));
