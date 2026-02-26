import { test, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

async function runSchemaAlignmentCheck(): Promise<boolean> {
  console.log('Starting Schema Alignment Test...');

  // Paths
  const schemaTsPath = 'src/db/schema.ts';
  const schemaSqlPath = 'src/db/schema-sql.ts';
  const dataModelPath = 'docs/Data-Model.md';

  // Read schema sources
  const schemaTs = fs.readFileSync(schemaTsPath, 'utf-8');
  const schemaSql = fs.readFileSync(schemaSqlPath, 'utf-8');
  const dataModel = fs.readFileSync(dataModelPath, 'utf-8');

  // Extract tables from schema.ts
  const tsTables =
    schemaTs.match(/export const (\w+) = pgTable\('(\w+)'/g)?.map(m => m.split("'")[1]) || [];

  // Extract tables from schema-sql.ts
  const sqlTables =
    schemaSql.match(/CREATE TABLE IF NOT EXISTS (\w+)/g)?.map(m => m.split(' ')[5]) || [];

  // Extract tables from Data-Model.md
  const mdTables =
    dataModel.match(/Table: (\w+)/g)?.map(m => m.split(' ')[1]) || [];

  // Table alignment checks
  for (const table of tsTables) {
    if (!sqlTables.includes(table)) {
      throw new Error(`❌ Table ${table} in schema.ts not in schema-sql.ts`);
    }
    if (!mdTables.includes(table)) {
      throw new Error(`❌ Table ${table} in schema.ts not in Data-Model.md`);
    }
  }

  // Enum alignment (TS → SQL only)
  const tsEnums =
    schemaTs.match(/export const (\w+)Enum = pgEnum\('(\w+)'/g)?.map(m => m.split("'")[1]) || [];
  const sqlEnums =
    schemaSql.match(/CREATE TYPE (\w+) AS ENUM/g)?.map(m => m.split(' ')[2]) || [];

  for (const enumName of tsEnums) {
    if (!sqlEnums.includes(enumName)) {
      throw new Error(`❌ Enum ${enumName} in schema.ts not in schema-sql.ts`);
    }
  }

  // Forbidden fields — ONLY check real schema sources, NOT docs
  const forbiddenFields = ['prep_duration', 'cleanup_duration'];

  for (const field of forbiddenFields) {
    if (schemaTs.includes(field) || schemaSql.includes(field)) {
      throw new Error(`❌ Forbidden field ${field} found in schema sources`);
    }
  }

  console.log('✅ Schema alignment checks passed.');
  console.log('\nTest Completed.');
  return true;
}

test('schema alignment guard', async () => {
  const result = await runSchemaAlignmentCheck();
  expect(result).toBe(true);
});
