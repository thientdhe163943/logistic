import { test } from '@playwright/test';
import { runWorkflow } from './workflow.ts';

test('complete the logistics workflow and check responsive interactions', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await runWorkflow(page, name => testInfo.outputPath(name));
});
