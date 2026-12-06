import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Automated WCAG 2.2 A/AA checks with axe on the public pages of the CRM app. Automated checks
// find only part of the problems (contrast, names, labels, landmarks); keyboard and
// screen-reader behaviour still needs manual testing.
const pages = ['/login', '/register', '/register?type=developer', '/forgot-password'];

for (const path of pages) {
  test(`no automatically detectable accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const summary = results.violations.map(
      (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
    );
    expect(summary).toEqual([]);
  });
}
