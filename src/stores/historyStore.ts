import { create } from 'zustand';
import { apiFetch } from '@/lib/api';
import type { Extraction, Screenshot } from '@/types/extraction';

interface ExtractionWithThumbnail extends Extraction {
  readonly thumbnailUrl: string | null;
}

interface ExtractionDetail extends Extraction {
  readonly screenshots: ReadonlyArray<Screenshot & { publicUrl: string }>;
  readonly regenerations: ReadonlyArray<{
    id: string;
    section: string;
    user_context: string | null;
    result: string;
    model: string;
    created_at: string;
  }>;
}

interface PaginationMeta {
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
}

interface HistoryStore {
  readonly extractions: readonly ExtractionWithThumbnail[];
  readonly selectedExtraction: ExtractionDetail | null;
  readonly loading: boolean;
  readonly pagination: PaginationMeta;
  readonly searchQuery: string;

  fetchHistory: (page?: number, search?: string) => Promise<void>;
  fetchExtraction: (id: string) => Promise<void>;
  deleteExtraction: (id: string) => Promise<void>;
  setSearchQuery: (query: string) => void;
  clearSelected: () => void;
}

/** Live search fires several requests; only the newest one may write the list. */
let latestHistoryRequest = 0;

export const useHistoryStore = create<HistoryStore>((set, get) => ({
  extractions: [],
  selectedExtraction: null,
  loading: false,
  pagination: { total: 0, page: 1, limit: 20, totalPages: 0 },
  searchQuery: '',

  fetchHistory: async (page = 1, search?: string) => {
    const requestId = ++latestHistoryRequest;
    set({ loading: true });
    const query = search ?? get().searchQuery;

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        ...(query ? { search: query } : {}),
      });

      const response = await apiFetch(`/api/history?${params}`);
      if (!response.ok) throw new Error('Failed to fetch history');

      const result = await response.json();
      if (requestId !== latestHistoryRequest) return;
      set({
        extractions: result.data,
        pagination: result.meta,
        loading: false,
      });
    } catch {
      if (requestId === latestHistoryRequest) set({ loading: false });
    }
  },

  fetchExtraction: async (id: string) => {
    set({ loading: true });

    try {
      const response = await apiFetch(`/api/history/${id}`);
      if (!response.ok) throw new Error('Failed to fetch extraction');

      const data = await response.json();
      set({ selectedExtraction: data, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  deleteExtraction: async (id: string) => {
    try {
      const response = await apiFetch(`/api/history/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Failed to delete');

      // Remove from local state
      set((state) => ({
        extractions: state.extractions.filter((e) => e.id !== id),
        pagination: {
          ...state.pagination,
          total: state.pagination.total - 1,
        },
      }));
    } catch {
      // Silently fail — could add toast notification
    }
  },

  setSearchQuery: (query: string) => set({ searchQuery: query }),
  clearSelected: () => set({ selectedExtraction: null }),
}));
