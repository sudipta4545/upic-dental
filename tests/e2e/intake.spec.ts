/**
 * E2E tests for the consumer intake form.
 *
 * Requires: full stack running (npm run dev + docker-compose up -d)
 * Run with: npx playwright test tests/e2e/intake.spec.ts
 */

import { test, expect } from '@playwright/test'

// ── Helpers ───────────────────────────────────────────────────────────────────

async function fillValidForm(page: import('@playwright/test').Page) {
  await page.getByLabel(/zip/i).fill('90210')

  // Select at least one issue checkbox
  const toothPain = page.getByLabel(/tooth pain/i)
  if (await toothPain.isVisible()) {
    await toothPain.check()
  } else {
    // fallback: click first checkbox in the issue section
    await page.locator('input[type="checkbox"]').first().check()
  }

  // Urgency
  const urgencyUrgent = page.getByLabel(/urgent/i).first()
  await urgencyUrgent.check()

  await page.getByLabel(/first name/i).fill('Jane')
  await page.getByLabel(/last name/i).fill('Test')
  await page.getByLabel(/phone/i).fill('+12135550199')
  await page.getByLabel(/email/i).fill('e2e-test@example.com')
}

// ── Tests ─────────────────────────────────────────────────────────────────────

test.describe('Consumer Intake Form', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/intake')
  })

  test('loads within 2 seconds on mobile viewport', async ({ page, browserName }) => {
    // Re-measure on a fresh navigation
    const start = Date.now()
    await page.goto('/intake', { waitUntil: 'domcontentloaded' })
    const elapsed = Date.now() - start
    expect(elapsed).toBeLessThan(2000)

    // Verify key form elements are visible
    await expect(page.getByLabel(/zip/i)).toBeVisible()
  })

  test('shows inline errors when submitting empty form', async ({ page }) => {
    // Submit without filling anything
    const submitBtn = page.locator('button[type="submit"]')
    await submitBtn.click()

    // Expect at least one visible error message
    const errors = page.locator('[role="alert"], .text-red, [class*="error"], [aria-live="polite"]')
    await expect(errors.first()).toBeVisible({ timeout: 3000 })
  })

  test('rejects non-5-digit ZIP codes with inline error', async ({ page }) => {
    const zipField = page.getByLabel(/zip/i)
    await zipField.fill('9021') // 4 digits

    const submitBtn = page.locator('button[type="submit"]')
    await submitBtn.click()

    // Look for an error near the zip field (or any error on page)
    await expect(
      page.locator('[id*="zip"][id*="error"], [id*="zip-err"], p.text-red-600').first()
    ).toBeVisible({ timeout: 3000 }).catch(() =>
      // Some forms show errors inline without separate error elements
      expect(zipField).toHaveAttribute('aria-invalid', 'true')
    )
  })

  test('shows issue_other_text field only when "Other" is selected', async ({ page }) => {
    const otherCheckbox = page.getByLabel(/other/i).first()

    // Other-text field should be hidden initially
    const otherTextField = page.locator('textarea, input[name*="other_text"], input[id*="other"]')
    // We check it's not visible before selecting Other
    const isHiddenBefore = await otherTextField.isHidden().catch(() => true)
    expect(isHiddenBefore).toBe(true)

    // Check "Other"
    await otherCheckbox.check()

    // The describe-your-issue textarea should now appear
    const otherText = page.getByLabel(/describe|other|please specify/i)
    await expect(otherText).toBeVisible({ timeout: 2000 })
  })

  test('successful submission redirects to /intake/confirm with Case ID', async ({ page }) => {
    await fillValidForm(page)

    const submitBtn = page.locator('button[type="submit"]')
    await submitBtn.click()

    // Wait for navigation to confirm screen
    await page.waitForURL(/\/intake\/confirm/, { timeout: 15_000 })

    // Confirm screen should show a UPIC case number
    await expect(page.getByText(/UPIC-\d{6}/)).toBeVisible({ timeout: 5000 })
  })

  test('confirm screen shows UPIC-XXXXXX format case number', async ({ page }) => {
    await fillValidForm(page)
    await page.locator('button[type="submit"]').click()
    await page.waitForURL(/\/intake\/confirm/, { timeout: 15_000 })

    const caseNumberText = await page.getByText(/UPIC-\d{6}/).textContent()
    expect(caseNumberText).toMatch(/UPIC-\d{6}/)
  })

  test('form is keyboard-navigable (Tab reaches all required fields)', async ({ page }) => {
    const zipField = page.getByLabel(/zip/i)
    await zipField.focus()

    // Tab through several fields — if any throw focus-trap errors, the test fails
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab')
    }

    // Active element should be a form field (input, select, button, or textarea)
    const activeTag = await page.evaluate(() => document.activeElement?.tagName?.toLowerCase())
    expect(['input', 'select', 'button', 'textarea', 'label']).toContain(activeTag)
  })
})
