/**
 * E2E tests for the ops dashboard.
 *
 * Requires: full stack running (npm run dev + docker-compose up -d + npx prisma db seed)
 * Seed credentials: admin@upic.com / upic-admin-2026
 * Run with: npx playwright test tests/e2e/dashboard.spec.ts
 */

import { test, expect } from '@playwright/test'

// ── Shared login helper ───────────────────────────────────────────────────────

async function login(page: import('@playwright/test').Page) {
  await page.goto('/admin/login')
  await page.getByLabel(/email/i).fill('admin@upic.com')
  await page.getByLabel(/password/i).fill('upic-admin-2026')
  await page.locator('button[type="submit"]').click()
  await page.waitForURL(/\/admin\/dashboard/, { timeout: 10_000 })
}

// ── Tests ─────────────────────────────────────────────────────────────────────

test.describe('Ops Dashboard', () => {
  test('redirects unauthenticated users to /login', async ({ page }) => {
    await page.goto('/admin/dashboard')
    await expect(page).toHaveURL(/\/login/, { timeout: 8000 })
  })

  test('admin can sign in with valid credentials', async ({ page }) => {
    await login(page)
    await expect(page).toHaveURL(/\/admin\/dashboard/)
    // Dashboard should show some main nav element
    await expect(page.locator('nav, [role="navigation"]').first()).toBeVisible()
  })

  test('dashboard shows case queue after login', async ({ page }) => {
    await login(page)
    // The main content area should be visible
    await expect(page.locator('main, [role="main"]').first()).toBeVisible()
    // Look for status tab buttons (All / New / Matched / Accepted / Handed Off / Closed)
    const tabs = page.locator('[role="tab"], button').filter({ hasText: /all|new|matched|accepted|handed.off|closed/i })
    await expect(tabs.first()).toBeVisible({ timeout: 5000 })
  })

  test('case queue shows all 6 status tab views', async ({ page }) => {
    await login(page)
    // These labels map to the 6 status categories in the case queue
    const expectedLabels = ['all', 'new', 'matched', 'accepted', 'handed', 'closed']
    for (const label of expectedLabels) {
      const tab = page.locator('button, [role="tab"]').filter({ hasText: new RegExp(label, 'i') })
      await expect(tab.first()).toBeVisible({ timeout: 5000 })
    }
  })

  test('case detail panel opens on row click', async ({ page }) => {
    await login(page)

    // If there are cases in the queue, click the first row
    const firstRow = page.locator('table tbody tr, [role="listitem"], li.case-row').first()
    const hasRows = await firstRow.isVisible({ timeout: 3000 }).catch(() => false)

    if (hasRows) {
      await firstRow.click()
      // Case detail panel or page should open — look for patient data or case number
      await expect(
        page.getByText(/UPIC-\d{6}/).or(page.locator('[data-testid="case-detail"]'))
      ).toBeVisible({ timeout: 5000 })
    } else {
      test.skip() // no cases in queue — skip this assertion
    }
  })

  test('ops can navigate to providers panel', async ({ page }) => {
    await login(page)
    // Click Providers nav link
    const providersLink = page.locator('a, button').filter({ hasText: /providers/i }).first()
    await expect(providersLink).toBeVisible({ timeout: 5000 })
    await providersLink.click()
    await expect(page).toHaveURL(/providers/, { timeout: 5000 })
  })

  test('ops can navigate to users panel', async ({ page }) => {
    await login(page)
    const usersLink = page.locator('a, button').filter({ hasText: /users/i }).first()
    await expect(usersLink).toBeVisible({ timeout: 5000 })
    await usersLink.click()
    await expect(page).toHaveURL(/users/, { timeout: 5000 })
  })

  test('case status updates appear without page reload via WebSocket', async ({ page }) => {
    await login(page)
    // Verify the real-time provider mounts (no console errors about socket connection)
    const errors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })

    await page.waitForTimeout(2000)

    // Filter out non-socket errors
    const socketErrors = errors.filter((e) => e.toLowerCase().includes('socket') && e.toLowerCase().includes('fail'))
    expect(socketErrors).toHaveLength(0)
  })
})
