import { chromium } from 'playwright';
import { runWorkflow } from './workflow.ts';

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  timeout: 15_000,
});

try {
  const page = await browser.newPage({
    baseURL: process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173',
    locale: 'vi-VN',
  });
  page.setDefaultTimeout(15_000);
  await runWorkflow(page, name => `test-results/browser-smoke/${name}`);
  console.log('Logistics browser workflow passed');
} finally {
  await browser.close();
}
