import { treatments } from '@/db/schema';
import { NewTreatment } from '@/lib/types/treatment-types';
import { supabase } from '@/lib/supabase/client';

/**
 * SEED TREATMENTS CONSTANT
 * Location: src/lib/constants/seed-treatments.ts
 * Authority: ADR-012, Price List 2026
 * Protocol: Pence-based pricing (as strings), snake_case properties.
 */

export const SEED_DATA: NewTreatment[] = [
  // Builder Gel
  { name: 'Builder on natural nails', shorthand: 'BIAB-NAT', category: 'BIAB', service_duration_minutes: 60, price_default: '3000', is_active: true, code: 'BIAB-NAT' },
  { name: 'Builder with gel polish', shorthand: 'BIAB-GP', category: 'BIAB', service_duration_minutes: 90, price_default: '3500', is_active: true, code: 'BIAB-GP' },
  { name: 'Infills', shorthand: 'BIAB-FILL', category: 'Maintenance', service_duration_minutes: 90, price_default: '2800', is_active: true, code: 'BIAB-FILL' },
  { name: 'Builder soak off, reapplication', shorthand: 'BIAB-SOAK-RE', category: 'BIAB', service_duration_minutes: 180, price_default: '3300', is_active: true, code: 'BIAB-SOAK-RE' },
  { name: 'Builder full set tips', shorthand: 'BIAB-TIPS', category: 'BIAB', service_duration_minutes: 120, price_default: '4000', is_active: true, code: 'BIAB-TIPS' },
  { name: 'Builder full set sculptured', shorthand: 'BIAB-SCULPT', category: 'BIAB', service_duration_minutes: 120, price_default: '4700', is_active: true, code: 'BIAB-SCULPT' },
  
  // Hard Gel
  { name: 'Hard gel on natural nails', shorthand: 'HG-NAT', category: 'Hard Gel', service_duration_minutes: 60, price_default: '3500', is_active: true, code: 'HG-NAT' },
  { name: 'Hard gel infills', shorthand: 'HG-FILL', category: 'Maintenance', service_duration_minutes: 90, price_default: '3500', is_active: true, code: 'HG-FILL' },
  { name: 'Hard gel with tip extensions', shorthand: 'HG-TIPS', category: 'Hard Gel', service_duration_minutes: 120, price_default: '5000', is_active: true, code: 'HG-TIPS' },

  // Gel Polish & Natural
  { name: 'Gel polish on natural nails', shorthand: 'GP-NAT', category: 'Gel Polish', service_duration_minutes: 40, price_default: '2300', is_active: true, code: 'GP-NAT' },
  { name: 'Soak off with reapplication', shorthand: 'GP-SOAK-RE', category: 'Removal', service_duration_minutes: 50, price_default: '2500', is_active: true, code: 'GP-SOAK-RE' },
  { name: 'Soak off no re-application', shorthand: 'GP-SOAK-ONLY', category: 'Removal', service_duration_minutes: 30, price_default: '1500', is_active: true, code: 'GP-SOAK-ONLY' },
  { name: 'Nail tidy', shorthand: 'GP-TIDY', category: 'Maintenance', service_duration_minutes: 20, price_default: '1200', is_active: true, code: 'GP-TIDY' },
  { name: 'Spa manicure', shorthand: 'GP-SPA', category: 'Gel Polish', service_duration_minutes: 90, price_default: '3300', is_active: true, code: 'GP-SPA' },

  // Pedicure
  { name: 'Basic pedicure on natural nails', shorthand: 'PEDI-NAT', category: 'Pedicure', service_duration_minutes: 40, price_default: '2300', is_active: true, code: 'PEDI-NAT' },
  { name: 'Soak off with re-application', shorthand: 'PEDI-SOAK-RE', category: 'Removal', service_duration_minutes: 60, price_default: '2500', is_active: true, code: 'PEDI-SOAK-RE' },
  { name: 'Spa pedicure', shorthand: 'PEDI-SPA', category: 'Pedicure', service_duration_minutes: 90, price_default: '3300', is_active: true, code: 'PEDI-SPA' },

  // Packages & Add-ons
  { name: 'Basic manicure & pedicure', shorthand: 'PKG-MANI-PEDI', category: 'Packages', service_duration_minutes: 180, price_default: '4300', is_active: true, code: 'PKG-MANI-PEDI' },
  { name: 'French manicure', shorthand: '+FRENCH-M', category: 'Add-ons', service_duration_minutes: 30, price_default: '800', is_active: true, code: '+FRENCH-M' },
  { name: 'French pedicure', shorthand: '+FRENCH-P', category: 'Add-ons', service_duration_minutes: 30, price_default: '500', is_active: true, code: '+FRENCH-P' },
  { name: 'Nail Art Tier 3 (Full Set)', shorthand: 'ART-T3', category: 'Nail Art', service_duration_minutes: 30, price_default: '1500', is_active: true, code: 'ART-T3' }
];

export async function seedTreatments(db?: any) {
  console.log('[TNR-DEBUG] seedTreatments: Starting treatment seeding...');
  
  // Check if we're in Electron environment (has dbBridge)
  const bridge = (window as any).dbBridge;
  
  if (bridge) {
    // Electron environment - use local PGLite
    console.log('[TNR-DEBUG] seedTreatments: Using local PGLite database');
    
    try {
      console.log('[TNR-DEBUG] seedTreatments: Checking if seeding needed...');
      const countRes = await bridge.query('SELECT COUNT(*) FROM treatments');
      const count = parseInt(countRes.rows[0].count);
      console.log('[TNR-DEBUG] seedTreatments: Existing treatments count:', count);
      
      if (count > 0) {
        console.log('✅ Treatments already present, seed skipped.');
        return;
      }

      console.log('[TNR-DEBUG] seedTreatments: Executing inserts...');
      
      // Generate UUIDs for each treatment and insert with proper syntax
      for (const treatment of SEED_DATA) {
        const id = crypto.randomUUID();
        await bridge.exec(`
          INSERT INTO treatments (id, name, shorthand, category, service_duration_minutes, price_default, is_active, code) 
          VALUES ('${id}', '${treatment.name}', '${treatment.shorthand}', '${treatment.category}', ${treatment.service_duration_minutes}, '${treatment.price_default}', ${treatment.is_active ? 'true' : 'false'}, '${treatment.code}')
          ON CONFLICT (code) DO NOTHING;
        `);
      }

      console.log('✅ Treatments seed applied (idempotent).');
    } catch (error) {
      console.error('❌ Seed Error:', error);
    }
  } else {
    // Localhost development - use Supabase
    console.log('[TNR-DEBUG] seedTreatments: Using Supabase cloud database');
    
    try {
      console.log('[TNR-DEBUG] seedTreatments: Checking if seeding needed...');
      const { data: countData, error: countError } = await supabase
        .from('treatments')
        .select('id', { count: 'exact', head: true });
      
      if (countError) {
        throw countError;
      }
      
      console.log('[TNR-DEBUG] seedTreatments: Existing treatments count:', countData?.length || 0);
      
      if ((countData?.length || 0) > 0) {
        console.log('✅ Treatments already present, seed skipped.');
        return;
      }

      console.log('[TNR-DEBUG] seedTreatments: Executing inserts...');
      
      // Insert treatments one by one to handle conflicts properly
      for (const treatment of SEED_DATA) {
        const { error } = await supabase
          .from('treatments')
          .insert([treatment])
          .eq('code', treatment.code);
        
        if (error && !error.message.includes('duplicate key')) {
          console.warn(`[TNR-WARN] Failed to insert treatment ${treatment.code}:`, error);
        }
      }

      console.log('✅ Treatments seed applied (idempotent).');
    } catch (error) {
      console.error('❌ Seed Error:', error);
    }
  }
}
