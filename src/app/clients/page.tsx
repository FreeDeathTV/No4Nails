'use client';

import { useEffect, useState } from 'react';
import { useClientStore } from '@/stores/client-store';
import { ClientList } from '@/features/clients/components/client-list';
import { ClientForm } from '@/features/clients/components/client-form';
import { ClientCard } from '@/features/clients/components/client-card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { Client } from '@/lib/types/client-types';

/**
 * CLIENTS PAGE
 * Authority: AI-TRUTH-TABLE.md
 * Role: Registry Traffic Controller. 
 * Logic: Manages state for the Client Registry, handling creation and updates.
 */
export default function ClientsPage() {
  const { clients, isLoading, fetchClients, deleteClient } = useClientStore();
  
  // State for managing the "Drawer" (Form) and which client is being edited
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  // Handle opening form for a NEW client
  const handleCreateNew = () => {
    setSelectedClient(null);
    setShowProfile(false);
    setShowForm(true);
  };

  // Handle opening form for an EXISTING client (Edit mode)
  const handleSelectClient = (client: Client) => {
    setSelectedClient(client);
    setShowForm(false);
    setShowProfile(true);
  };

  const handleFormClose = () => {
    setShowForm(false);
    setSelectedClient(null);
    fetchClients(); // Refresh list to catch updates/new entries
  };

  const handleProfileClose = () => {
    setShowProfile(false);
    setSelectedClient(null);
  };

  const handleProfileEdit = () => {
    setShowProfile(false);
    setShowForm(true);
  };

  const handleProfileDelete = async () => {
    if (!selectedClient) return;
    await deleteClient(selectedClient.id);
    setIsConfirmingDelete(false);
    handleProfileClose();
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-neutral-50 p-10 font-black italic uppercase tracking-tighter text-neutral-400">
        <div className="animate-pulse">Accessing Registry...</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 p-6 md:p-10 phone:px-4 phone:py-6 bg-neutral-50 min-h-screen">
      <div className="max-w-7xl mx-auto w-full space-y-10 phone:space-y-6">
        
        {/* HEADER */}
        <header className="flex flex-col items-center text-center gap-3 py-4 phone:gap-1 phone:py-0">
          <h1 className="text-4xl font-black uppercase italic tracking-tighter text-neutral-900 leading-none">
            Clients <span className="text-rose-400">.</span>
          </h1>
          <p className="text-neutral-500 font-bold uppercase text-[10px] tracking-[0.25em]">
            The Nail Room at No4 Registry
          </p>
          
          {/* Header Action: Add New - Only shows if not currently editing */}
          <button
            onClick={handleCreateNew}
            className="phone:hidden mt-6 bg-neutral-900 text-white px-10 py-4 rounded-[2rem] font-black uppercase italic tracking-tighter text-xs hover:bg-rose-500 transition-all shadow-xl shadow-neutral-200 active:scale-95"
          >
            Add Client to Registry
          </button>
        </header>

        {/* CLIENT LIST GRID */}
        <div className="transition-all duration-500 ease-in-out">
          <ClientList 
            clients={clients} 
            onSelect={handleSelectClient}
            onCreateNew={handleCreateNew}
          />
        </div>

        {/* UNIFIED FORM (CREATE/EDIT) */}
        {showForm && (
          <ClientForm 
            client={selectedClient || undefined} 
            onClose={handleFormClose} 
          />
        )}

        {showProfile && selectedClient && (
          <div
            className="sheet-backdrop fixed inset-0 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center z-[90] p-4"
            onClick={handleProfileClose}
          >
            <div className="sheet-wrap" onClick={(e) => e.stopPropagation()}>
              <ClientCard
                client={selectedClient}
                onClose={handleProfileClose}
                onEdit={handleProfileEdit}
                onDelete={() => setIsConfirmingDelete(true)}
              />
            </div>
          </div>
        )}

        {isConfirmingDelete && selectedClient && (
          <ConfirmDialog
            title="Delete this client for good?"
            confirmLabel="Yes, delete client"
            keepLabel="Keep client"
            isDestructive
            onConfirm={handleProfileDelete}
            onKeep={() => setIsConfirmingDelete(false)}
          >
            <p>
              <strong>{selectedClient.name}</strong>, their contact details, notes and any unpaid or upcoming bookings
              will be removed. This can’t be undone.
            </p>
            <p>Visits they’ve paid for stay in your takings, without their name.</p>
            <p>Backups you’ve already saved will still include them.</p>
          </ConfirmDialog>
        )}

      </div>
    </div>
  );
}
