import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    testTimeout: 20000,
    env: { NODE_ENV: 'test', JWT_SECRET: 'test-jwt-secret-1234567890', QR_SECRET: 'test-qr-secret-1234567890' },
  },
});
