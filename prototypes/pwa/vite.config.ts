import { cwd } from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import { movieApiPlugin } from './server/movieApi.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, cwd(), '');
  return {
    base: './',
    plugins: [
      movieApiPlugin({
        tmdbToken: env.TMDB_READ_ACCESS_TOKEN?.trim(),
        kakaoRestApiKey: env.KAKAO_REST_API_KEY?.trim(),
      }),
    ],
  };
});
