import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { TABLES } from '../../postbox/postbox';

it('sets up the hosted postbox with the same tables', () => {
  const sql = readFileSync('postbox/schema.sql', 'utf8');
  for (const table of TABLES) expect(sql).toContain(`${table.trim()};`);
});
