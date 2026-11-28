import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  // Trên CI thêm reporter github: kịch bản hỏng hiện thành annotation ngay trên commit/PR.
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: /responsive\.spec\.js/,
    },
    {
      name: 'mobile-viewport', // bề rộng 390 px, dùng Chromium
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
      testMatch: /responsive\.spec\.js/,
    },
  ],
  webServer: {
    command: 'npm run start:demo --prefix ..',
    url: 'http://127.0.0.1:3000/api/health',
    reuseExistingServer: !process.env.CI,
    // Cả bộ E2E đăng nhập hơn 30 lần/phút từ 127.0.0.1; trên CI chạy nhanh nên chạm giới hạn 30 lần/phút.
    env: { LOGIN_RATE_LIMIT: '1000' },
    timeout: 120_000,
  },
});