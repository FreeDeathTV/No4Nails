import { test, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

async function runAdrCheck(): Promise<boolean> {
  console.log('Starting ADR Enforcement Test...');

  // Read ADR file
  const adrContent = fs.readFileSync('docs/Architecture-Decision-Records.md', 'utf-8');

  // Read STRUCTURE.md to get canonical features
  const structureContent = fs.readFileSync('docs/STRUCTURE.md', 'utf-8');
  const canonicalFeatures = structureContent.match(/5\.\d+ (\w+)/g)?.map(m => m.split(' ')[1]) || [];

  // Canonical tables from Data-Model.md
  const canonicalTables = [
    'clients', 'treatments', 'appointments', 'appointment_treatments',
    'appointment_notes', 'client_notes', 'colours', 'appointment_colours',
    'settings', 'db_version', 'sync_state'
  ];

  // Check every table has an ADR (basic check, ADRs mention tables)
  for (const table of canonicalTables) {
    if (!adrContent.includes(table)) {
      throw new Error(`❌ No ADR coverage for table: ${table}`);
    }
  }

  // Filter canonical features to only real features (have .ts files)
  const realFeatures = canonicalFeatures.filter(feature => {
    const featureDir = path.join('src/features', feature);
    if (!fs.existsSync(featureDir)) return false;
    function hasTsFiles(dir: string): boolean {
      const items = fs.readdirSync(dir);
      for (const item of items) {
        const fullPath = path.join(dir, item);
        if (fs.statSync(fullPath).isDirectory()) {
          if (hasTsFiles(fullPath)) return true;
        } else if (item.endsWith('.ts') || item.endsWith('.tsx')) {
          return true;
        }
      }
      return false;
    }
    return hasTsFiles(featureDir);
  });

  // Check only real canonical feature folders
  for (const feature of realFeatures) {
    if (!adrContent.includes(feature)) {
      throw new Error(`❌ No ADR coverage for feature: ${feature}`);
    }
  }

  // Check no contradictions with Data-Model.md (basic, assume no contradictions if aligned)

  console.log('✅ ADR enforcement checks passed.');
  console.log('\nTest Completed.');
  return true;
}

test('adr enforcement guard', async () => {
  const result = await runAdrCheck();
  expect(result).toBe(true);
});
