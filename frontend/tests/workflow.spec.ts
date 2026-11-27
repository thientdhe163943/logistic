import { test } from '@playwright/test';
import { runWorkflow } from './workflow.ts';

test('authenticate, create a vehicle and persist a draft assignment', async ({ page }, testInfo) => {
  await runWorkflow(page, name => testInfo.outputPath(name));
});
