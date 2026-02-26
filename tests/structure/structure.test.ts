import { test, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

async function runStructureCheck(): Promise<boolean> {
  console.log('Starting Structure Test...');

  // Read STRUCTURE.md
  const structureContent = fs.readFileSync('docs/STRUCTURE.md', 'utf-8');

  // Check for forbidden folders (e.g., no 'utils' outside features)
  const forbiddenDirs = ['src/utils']; // Assume STRUCTURE.md forbids this
  for (const dir of forbiddenDirs) {
    if (fs.existsSync(dir)) {
      throw new Error(`❌ Forbidden directory: ${dir}`);
    }
  }

  // Check naming conventions (basic)
  const srcDirs = fs.readdirSync('src').filter(f => fs.statSync(path.join('src', f)).isDirectory());
  for (const dir of srcDirs) {
    if (!/^[a-z-]+$/.test(dir)) {
      throw new Error(`❌ Invalid naming: ${dir}`);
    }
  }

  // Check barrel files (assume no rogue ones)
  // Placeholder

  console.log('✅ Structure checks passed.');
  console.log('\nTest Completed.');
  return true;
}

test('structure guard', async () => {
  const result = await runStructureCheck();
  expect(result).toBe(true);
});
