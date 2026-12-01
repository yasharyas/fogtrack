import { expect, test } from '@playwright/test';
import { openBoard, waitState } from './helpers';

const entry = (id: string, initials: string, total: number) => ({ id, initials, total, track: 0.5, read: 0.5, seed: 20261121, at: Date.now() });
const seedStore = (page: any, list: object[]) => page.evaluate((l: object[]) => localStorage.setItem('fogtrack.v1.scores', JSON.stringify(l)), list);
const count = (page: any): Promise<number> => page.evaluate(() => JSON.parse(localStorage.getItem('fogtrack.v1.scores') ?? '[]').length);

test('operator: double-click cannot clear, a later click can, undo restores', async ({ context }) => {
  const errs: string[] = [];
  const board = await openBoard(context, errs);
  await seedStore(board, [entry('a', 'AAA', 100), entry('b', 'BBB', 200)]);
  await board.keyboard.press('Control+Shift+O');
  const clear = board.getByRole('button', { name: 'Clear all scores' });
  await clear.dblclick();
  await expect(board.locator('.op-btn[data-armed="1"]')).toHaveText('Confirm: clear all scores');
  expect(await count(board)).toBe(2);
  await board.waitForTimeout(800);
  await board.locator('.op-btn[data-armed="1"]').click();
  await expect.poll(() => count(board)).toBe(0);
  await board.getByRole('button', { name: 'Undo clear' }).click();
  expect(await count(board)).toBe(2);
  expect(errs).toEqual([]);
});

test('operator: remove-last removes the entry shown when armed', async ({ context }) => {
  const board = await openBoard(context, []);
  await seedStore(board, [entry('a', 'AAA', 100), entry('b', 'BBB', 200)]);
  await board.keyboard.press('Control+Shift+O');
  await board.getByRole('button', { name: 'Remove last entry' }).click();
  await expect(board.locator('.op-btn[data-armed="1"]')).toHaveText('Confirm: remove BBB 200');
  await seedStore(board, [entry('a', 'AAA', 100), entry('b', 'BBB', 200), entry('c', 'CCC', 300)]); // lands after arming
  await board.waitForTimeout(800);
  await board.locator('.op-btn[data-armed="1"]').click();
  const ids = await board.evaluate(() => JSON.parse(localStorage.getItem('fogtrack.v1.scores')!).map((x: any) => x.id));
  expect(ids).toEqual(['a', 'c']);
});

test('operator: failed store write shows failure', async ({ context }) => {
  const board = await openBoard(context, []);
  await seedStore(board, [entry('a', 'AAA', 100)]);
  await board.evaluate(() => { Storage.prototype.removeItem = () => { throw new Error('blocked'); }; });
  await board.keyboard.press('Control+Shift+O');
  const clear = board.getByRole('button', { name: 'Clear all scores' });
  await clear.click();
  await board.waitForTimeout(800);
  await board.locator('.op-btn[data-armed="1"]').click();
  await expect(board.locator('.op-msg')).toContainText('FAILED');
  expect(await count(board)).toBe(1);
});

test('daily seed is recomputed at each session start', async ({ context }) => {
  const day = (d: number) => new Date(2026, 10, d, 12).getTime();
  const page = await context.newPage();
  await page.clock.setFixedTime(day(21));
  await page.goto('/?fast=1');
  await waitState(page, 'attract');
  expect(await page.evaluate(() => (window as any).__fog.seed)).toBe(20261121);
  await page.clock.setFixedTime(day(22));
  await page.getByTestId('start').click();
  expect(await page.evaluate(() => (window as any).__fog.seed)).toBe(20261122);
});
