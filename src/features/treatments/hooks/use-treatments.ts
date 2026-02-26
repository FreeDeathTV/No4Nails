'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTreatmentStore } from '@/stores/treatment-store';
import type { TreatmentCategory } from '@/lib/types/treatment-types';

/**
 * USE TREATMENTS HOOK
 * Role: Facade for the Treatment Domain Store.
 * Pattern: Provides filtered and searched views of the service menu.
 */
export function useTreatments() {
  const { treatments, fetchTreatments, isLoading, addTreatment, toggleTreatmentActive } = useTreatmentStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<TreatmentCategory | 'All'>('All');

  // Initial fetch on mount
  useEffect(() => {
    fetchTreatments();
  }, [fetchTreatments]);

  // Derived state: Filtered List
  const filteredTreatments = useMemo(() => {
    return treatments.filter((t) => {
      const matchesSearch = t.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            t.shorthand.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === 'All' || t.category === selectedCategory;
      
      return matchesSearch && matchesCategory;
    });
  }, [treatments, searchQuery, selectedCategory]);

  return {
    // Data
    treatments: filteredTreatments,
    allTreatments: treatments,
    isLoading,
    
    // Search/Filter State
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    
    // Pass-through Actions
    addTreatment,
    toggleTreatmentActive,
    refresh: fetchTreatments
  };
}