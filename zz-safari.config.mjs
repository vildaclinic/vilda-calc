import { devices } from '@playwright/test';
import base from './playwright.config.mjs';
export default { ...base, projects: [{ name: 'safari', use: { ...devices['Desktop Safari'], browserName: 'webkit' } }] };
