import React, { createContext, useCallback, useContext, useState } from 'react';
import type { NutritionPer100g } from '../types';

export interface CompareCandidate {
  id: string;
  type: 'scan' | 'product';
  scanId?: number;
  product_name: string;
  brand?: string;
  barcode?: string;
  image_url?: string;
  ingredients_text?: string;
  nutrition?: Partial<NutritionPer100g>;
}

interface CompareContextValue {
  slotA: CompareCandidate | null;
  slotB: CompareCandidate | null;
  setSlotA: (item: CompareCandidate | null) => void;
  setSlotB: (item: CompareCandidate | null) => void;
  addToCompare: (item: CompareCandidate) => void;
  clearCompare: () => void;
}

const CompareContext = createContext<CompareContextValue | undefined>(undefined);

export const CompareProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [slotA, setSlotA] = useState<CompareCandidate | null>(null);
  const [slotB, setSlotB] = useState<CompareCandidate | null>(null);

  const addToCompare = useCallback((item: CompareCandidate) => {
    setSlotA((prevA) => {
      if (!prevA) return item;
      if (prevA.id === item.id) return prevA;
      setSlotB(item);
      return prevA;
    });
  }, []);

  const clearCompare = useCallback(() => {
    setSlotA(null);
    setSlotB(null);
  }, []);

  return (
    <CompareContext.Provider
      value={{
        slotA,
        slotB,
        setSlotA,
        setSlotB,
        addToCompare,
        clearCompare,
      }}
    >
      {children}
    </CompareContext.Provider>
  );
};

export function useCompare(): CompareContextValue {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error('useCompare must be used inside CompareProvider');
  return ctx;
}
