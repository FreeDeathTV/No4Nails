'use client';

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { clients, clientNotes } from '@/db/schema';
import { logger } from '@/lib/logger';
import { triggerPostWriteSync } from '@/features/settings/utils/auto-sync';
import { recordMutation, generateChecksum } from '@/features/settings/utils/sync-helpers';
import type { Client, NewClient } from '@/lib/types/client-types';

/**
 * Authority: Master Alignment Protocol, Workflow.docx (Section 1.3), ADR-014
 * Protocol: Async PGlite resolution with persistent state hydration.
 * Implementation: Adds updateClient for cancellation note persistence.
 */

interface ClientState {
  clients: Client[];
  currentClient: Client | null; 
  isLoading: boolean;
  fetchClients: () => Promise<void>;
  addClient: (data: NewClient) => Promise<void>;
  updateClient: (id: string, data: Partial<Client>) => Promise<void>; // FIXED: Missing method wired in
  deleteClient: (id: string) => Promise<void>;
  clearClients: () => Promise<void>;
  setCurrentClient: (client: Client | null) => void; 
}

export const useClientStore = create<ClientState>()(
  immer((set, get) => ({
    clients: [],
    currentClient: null,
    isLoading: false,

    setCurrentClient: (client) => {
      set((state) => {
        state.currentClient = client;
      });
      logger.info('Portal: Session updated', { clientId: client?.id || 'null' });
    },

    fetchClients: async () => {
      const db = await getDb();
      if (!db) return;

      set((state) => { state.isLoading = true; });
      try {
        const result = await db.select().from(clients);
        set((state) => {
          state.clients = result as Client[];
        });
      } catch (error) {
        logger.error('Client Store Fetch Error:', { error });
      } finally {
        set((state) => { state.isLoading = false; });
      }
    },

    addClient: async (data: NewClient) => {
      const db = await getDb();
      if (!db) throw new Error('Local database unavailable');
      
      try {
        console.log('[TNR-DEBUG] Starting addClient with data:', data);
        
        // Record insert mutation
        console.log('[TNR-DEBUG] Recording mutation...');
        await recordMutation({
          operation: 'insert',
          table: 'clients',
          recordId: crypto.randomUUID(),
          oldValues: null,
          newValues: { ...data, created_at: new Date(), updated_at: new Date() },
          checksum: await generateChecksum({ ...data, created_at: new Date(), updated_at: new Date() }),
        });
        console.log('[TNR-DEBUG] Mutation recorded successfully');

        // Insert into clients table
        console.log('[TNR-DEBUG] Inserting into clients table...');
        await db.insert(clients).values({ ...data, created_at: new Date(), updated_at: new Date() });
        console.log('[TNR-DEBUG] Client inserted successfully');

        triggerPostWriteSync();
        await get().fetchClients();
        console.log('[TNR-DEBUG] addClient completed successfully');
      } catch (error) {
        console.error('[TNR-ERROR] addClient failed:', error);
        logger.error('Client Store Add Error:', { error });
        throw error;
      }
    },

    // ALIGNMENT: Required for Workflow 1.3 (Cancellation Saga)
    updateClient: async (id: string, data: Partial<Client>) => {
      const db = await getDb();
      if (!db) throw new Error('Local database unavailable');

      try {
        // Get current data for mutation tracking
        const current = await db.select().from(clients).where(eq(clients.id, id)).limit(1);
        const currentData = current[0];

        // Record update mutation
        await recordMutation({
          operation: 'update',
          table: 'clients',
          recordId: id,
          oldValues: currentData,
          newValues: { ...data, id, updated_at: new Date() },
          checksum: await generateChecksum({ ...data, id, updated_at: new Date() }),
        });

        await db.update(clients)
          .set({ ...data, updated_at: new Date() })
          .where(eq(clients.id, id));

        triggerPostWriteSync();
        // Truth 01: Always refresh from DB after mutation
        await get().fetchClients();
        logger.info(`PGlite: Client ${id} updated.`);
      } catch (error) {
        logger.error('Client Store Update Error:', { error });
        throw error;
      }
    },

    deleteClient: async (id: string) => {
      const db = await getDb();
      if (!db) throw new Error('Local database unavailable');

      try {
        await db.delete(clients).where(eq(clients.id, id));
        triggerPostWriteSync();
        await get().fetchClients();
        logger.info(`PGlite: Client ${id} deleted.`);
      } catch (error) {
        logger.error('Client Store Delete Error:', { error });
        throw error;
      }
    },

    clearClients: async () => {
      const db = await getDb();
      if (!db) return;

      try {
        // Get all records before deletion for mutation tracking
        const notesToDelete = await db.select().from(clientNotes);
        const clientsToDelete = await db.select().from(clients);

        // Record mutations for all deletions
        for (const note of notesToDelete) {
          await recordMutation({
            operation: 'delete',
            table: 'client_notes',
            recordId: note.id,
            oldValues: note,
            newValues: null,
            checksum: await generateChecksum(null),
          });
        }

        for (const client of clientsToDelete) {
          await recordMutation({
            operation: 'delete',
            table: 'clients',
            recordId: client.id,
            oldValues: client,
            newValues: null,
            checksum: await generateChecksum(null),
          });
        }

        // Perform deletions
        await db.delete(clientNotes);
        await db.delete(clients);
        triggerPostWriteSync();
        set((state) => {
          state.clients = [];
          state.currentClient = null;
        });
        logger.info("PGlite: All clients deleted.");
      } catch (error) {
        logger.error("Failed to clear clients", { error });
        throw error;
      }
    },
  }))
);
