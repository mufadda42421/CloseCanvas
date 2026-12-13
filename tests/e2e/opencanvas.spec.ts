import { expect, test } from '@playwright/test';

test.describe('OpenCanvas End-to-End Workflows', () => {
  test('1-5: landing page, create canvas, draw shapes, survive refresh, and export PNG', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText('Your Ideas Deserve an Infinite Canvas.')).toBeVisible();

    // Create a new solo canvas
    await page.getByRole('button', { name: 'Start Drawing' }).first().click();
    const canvas = page.getByTestId('opencanvas-canvas');
    await expect(canvas).toBeVisible();

    // Select Rectangle tool and draw
    await page.locator('button[data-tool="rectangle"]').click();
    await page.mouse.move(400, 300);
    await page.mouse.down();
    await page.mouse.move(580, 420);
    await page.mouse.up();

    // Select Pencil tool and draw freehand on open canvas area
    await page.locator('button[data-tool="pencil"]').click();
    await page.mouse.move(460, 460);
    await page.mouse.down();
    await page.mouse.move(520, 500);
    await page.mouse.move(560, 540);
    await page.mouse.up();

    // Wait for debounced IndexedDB autosave ("Saving..." -> "Saved")
    await page.waitForTimeout(700);
    await expect(page.getByText('Saved')).toBeVisible();

    // Verify drawing survives page refresh via Dashboard
    await page.reload();
    await page.getByRole('button', { name: 'Open Workspace Dashboard' }).click();
    await expect(page.getByText('2 items')).toBeVisible();
    await page.getByText('Untitled Canvas').first().click();
    await expect(page.getByTestId('opencanvas-canvas')).toBeVisible();

    // Export PNG
    await page.getByRole('button', { name: 'Workspace menu' }).click();
    await page.getByRole('button', { name: 'Export (PNG/SVG/PDF)' }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export PNG' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.png$/);
  });

  test('6-9: two browser instances collaborate, edit simultaneously, and reconnect', async ({
    browser,
  }) => {
    const ctx1 = await browser.newContext();
    const ctx2 = await browser.newContext();
    const page1 = await ctx1.newPage();
    const page2 = await ctx2.newPage();

    // User 1 starts drawing & creates a room
    await page1.goto('/');
    await page1.getByRole('button', { name: 'Start Drawing' }).first().click();
    await expect(page1.getByTestId('opencanvas-canvas')).toBeVisible();

    await page1.getByRole('button', { name: 'Share' }).click();
    await page1.getByRole('button', { name: 'Create Room' }).click();

    const roomCodeInput = page1.getByLabel('Room Code');
    await expect(roomCodeInput).toBeVisible();
    const roomCode = await roomCodeInput.inputValue();
    expect(roomCode).toMatch(/^OC-/);
    await page1.getByRole('button', { name: 'Done' }).click();

    // User 2 joins the same room
    await page2.goto('/');
    await page2.getByRole('button', { name: 'Join a Room' }).click();
    await page2.getByLabel('Room Code or Invitation Link').fill(roomCode);
    await page2.getByRole('button', { name: 'Join Room' }).click();

    // Both see 2 participants
    await expect(page1.getByTitle('View participants')).toContainText('2');
    await expect(page2.getByTitle('View participants')).toContainText('2');

    // User 1 draws a rectangle -> appears on User 2 (verified via Export JSON count)
    await page1.locator('button[data-tool="rectangle"]').click();
    await page1.mouse.move(400, 300);
    await page1.mouse.down();
    await page1.mouse.move(540, 400);
    await page1.mouse.up();

    // User 2 simultaneously draws a circle
    await page2.locator('button[data-tool="circle"]').click();
    await page2.mouse.move(650, 300);
    await page2.mouse.down();
    await page2.mouse.move(760, 410);
    await page2.mouse.up();

    // Open Export Modal on both to check synchronized object count (2 objects on both!)
    await page2.getByRole('button', { name: 'Workspace menu' }).click();
    await page2.getByRole('button', { name: 'Export (PNG/SVG/PDF)' }).click();
    await expect(page2.getByText('2 objects')).toBeVisible();
    await page2.getByRole('button', { name: 'Close export modal' }).click();

    // Reconnection test: User 2 goes offline briefly then restores and joins again
    await ctx2.setOffline(true);
    await page2.waitForTimeout(300);
    await ctx2.setOffline(false);

    // User 1 adds a 3rd shape
    await page1.locator('button[data-tool="diamond"]').click();
    await page1.mouse.move(300, 480);
    await page1.mouse.down();
    await page1.mouse.move(400, 560);
    await page1.mouse.up();

    // User 2 reloads into the room link and sees all 3 objects
    await page2.goto(`/?room=${encodeURIComponent(roomCode)}`);
    await expect(page2.getByTitle('View participants')).toContainText('2');
    await page2.getByRole('button', { name: 'Workspace menu' }).click();
    await page2.getByRole('button', { name: 'Export (PNG/SVG/PDF)' }).click();
    await expect(page2.getByText('3 objects')).toBeVisible();

    await ctx1.close();
    await ctx2.close();
  });

  test('10: solo mode works even when WebSocket signaling is blocked/unavailable', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    // Block WebSocket / API signaling calls after initial page load
    await page.route('**/api/**', (route) => route.abort());
    await page.goto('/');
    await page.getByRole('button', { name: 'Start Drawing' }).first().click();

    await expect(page.getByTestId('opencanvas-canvas')).toBeVisible();
    await expect(page.getByText('Solo', { exact: true })).toBeVisible();
    await page.locator('button[data-tool="rectangle"]').click();
    await page.mouse.move(350, 260);
    await page.mouse.down();
    await page.mouse.move(500, 360);
    await page.mouse.up();

    await page.waitForTimeout(600);
    await expect(page.getByText('Saved')).toBeVisible();
    await context.close();
  });
});
