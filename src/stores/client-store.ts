'use client';

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { getLocalDb } from '@/db';
import { useOnlineBookingStore } from '@/stores/online-booking-store';
import { useAppStore } from '@/stores/app-store';
import { logger } from '@/lib/logger';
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
      const db = getLocalDb();

      set((state) => { state.isLoading = true; });
      try {
        const result = await db.query('SELECT * FROM clients ORDER BY name');
        set((state) => {
          state.clients = result.rows as Client[];
        });
      } catch (error) {
        logger.error('Client Store Fetch Error:', { error });
      } finally {
        set((state) => { state.isLoading = false; });
      }
    },

    addClient: async (data: NewClient) => {
      const db = getLocalDb();
      
      try {
        
        // Record insert mutation

        // Insert into clients table
        
        // Convert dates to ISO strings for SQL
        const dataWithDates = {
          ...data,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };

        // Build INSERT statement
        const columns = Object.keys(dataWithDates).join(', ');
        const values = Object.values(dataWithDates)
          .map(value => {
            if (value === null || value === undefined) return 'NULL';
            if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
            if (typeof value === 'number') return value;
            if (typeof value === 'boolean') return value ? 'true' : 'false';
            return `'${JSON.stringify(value)}'`;
          })
          .join(', ');

        await db.exec(`INSERT INTO clients (${columns}) VALUES (${values})`);

        await get().fetchClients();
      } catch (error) {
        console.error('[TNR-ERROR] addClient failed:', error);
        logger.error('Client Store Add Error:', { error });
        throw error;
      }
    },

    // ALIGNMENT: Required for Workflow 1.3 (Cancellation Saga)
    updateClient: async (id: string, data: Partial<Client>) => {
      const db = getLocalDb();

      try {
        // Get current data for mutation tracking
        const currentResult = await db.query(`SELECT * FROM clients WHERE id = '${id}' LIMIT 1`);
        const currentData = currentResult.rows[0];

        // Record update mutation

        // Build UPDATE statement
        const setClause = Object.entries(data)
          .map(([key, value]) => `${key} = ${typeof value === 'string' ? `'${value.replace(/'/g, "''")}'` : value}`)
          .join(', ');
        
        await db.exec(`UPDATE clients SET ${setClause}, updated_at = '${new Date().toISOString()}' WHERE id = '${id}'`);

        // Truth 01: Always refresh from DB after mutation
        await get().fetchClients();
        logger.info(`PGlite: Client ${id} updated.`);
      } catch (error) {
        logger.error('Client Store Update Error:', { error });
        throw error;
      }
    },

    deleteClient: async (id: string) => {
      try {
        // Everything about the person goes. Paid visits stay in the takings without a name (ADR-028).
        const { rows: online } = await getLocalDb().query(
          'SELECT online_request_id AS id FROM appointments WHERE client_id = $1 AND online_request_id IS NOT NULL',
          [id]
        );
        await getLocalDb().transaction(async (tx) => {
          const theirs = 'SELECT id FROM appointments WHERE client_id = $1';
          await tx.query(`DELETE FROM client_notes WHERE client_id = $1 OR appointment_id IN (${theirs})`, [id]);
          await tx.query(`DELETE FROM appointment_notes WHERE appointment_id IN (${theirs})`, [id]);
          await tx.query(`DELETE FROM appointment_colours WHERE appointment_id IN (${theirs})`, [id]);
          await tx.query('DELETE FROM appointments WHERE client_id = $1 AND completed_at IS NULL', [id]);
          await tx.query(
            'UPDATE appointments SET client_id = NULL, notes = NULL, medical_notes_acknowledged_at = NULL, online_request_id = NULL WHERE client_id = $1',
            [id]
          );
          await tx.query('DELETE FROM clients WHERE id = $1', [id]);
        });
        useAppStore.getState().forgetClient(id);
        void useOnlineBookingStore.getState().forget(online.map((row) => row.id));
        await get().fetchClients();
        logger.info(`PGlite: Client ${id} erased.`);
      } catch (error) {
        logger.error('Client Store Delete Error:', { error });
        throw error;
      }
    },

    clearClients: async () => {
      const db = getLocalDb();

      try {
        // Get all records before deletion for mutation tracking
        const notesResult = await db.query('SELECT * FROM client_notes');
        const clientsResult = await db.query('SELECT * FROM clients');

        // Record mutations for all deletions
        for (const note of notesResult.rows) {
        }

        for (const client of clientsResult.rows) {
        }

        // Perform deletions
        await db.exec('DELETE FROM client_notes');
        await db.exec('DELETE FROM clients');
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
