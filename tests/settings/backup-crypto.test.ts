import { expect, it } from 'vitest';
import { isLockedBackup, lockBackup, unlockBackup, WrongPasswordError } from '../../src/features/settings/utils/backup-crypto';

const diary = JSON.stringify({ name: "Sue O'Brien £35 💅", filler: 'x'.repeat(200_000) });

it('opens with the right password and nothing else', async () => {
  const locked = JSON.parse(JSON.stringify(await lockBackup(diary, 'café nails 22')));
  expect(isLockedBackup(locked)).toBe(true);
  expect(JSON.stringify(locked)).not.toContain('Brien');
  expect(await unlockBackup(locked, 'cafe\u0301 nails 22')).toBe(diary);
  await expect(unlockBackup(locked, 'cafe nails 22')).rejects.toThrow(WrongPasswordError);
  const changed = { ...locked, data: `AAAA${locked.data.slice(4)}` };
  await expect(unlockBackup(changed, 'café nails 22')).rejects.toThrow(WrongPasswordError);
});
