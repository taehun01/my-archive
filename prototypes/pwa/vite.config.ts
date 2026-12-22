import { cwd } from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import { movieApiPlugin } from './server/movieApi.ts';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [movieApiPlugin(loadEnv(mode, cwd(), 'TMDB_').TMDB_READ_ACCESS_TOKEN?.trim())],
}));
