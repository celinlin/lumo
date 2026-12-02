import { createRequire } from 'node:module';
// ESM ignores NODE_PATH; createRequire finds the provisioned Playwright.
export const { chromium } = createRequire(import.meta.url)('playwright');
