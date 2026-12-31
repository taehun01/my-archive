/** Cloudflare 배포 설정. 비밀 값은 여기에 적지 않는다. */
import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'my-archive',
    compatibilityDate: '2026-12-17',
    // 다른 주소로 넘기는 응답을 따라가지 않아 API 키가 새지 않는다.
    compatibilityFlags: ['fetch_redirect_error'],
    entrypoint: './server/worker.ts',
    assets: { runWorkerFirst: ['/api/*'] },
    env: {
      TMDB_READ_ACCESS_TOKEN: bindings.secret(),
      YES24_API_KEY: bindings.secret(),
      KOPIS_API_KEY: bindings.secret(),
      ACCESS_KEY: bindings.secret(),
      DB: bindings.d1({ name: 'my-archive', id: '5767f06c-4ecc-462f-b521-511736d4411f' }),
    },
  },
});
