const STORAGE_KEY = 'n4_activation_data';

export const activationStorage = {
  get: () => {
    if (typeof window === 'undefined') return null;
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : null;
  },
  set: (data: { key: string; activated: boolean }) => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }
};