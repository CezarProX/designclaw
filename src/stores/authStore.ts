import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import type { Session, User } from '@supabase/supabase-js';

export interface Profile {
  readonly id: string;
  readonly email: string;
  readonly display_name: string;
  readonly avatar_url: string;
  readonly role: 'user' | 'admin';
  readonly created_at: string;
}

interface AuthStore {
  readonly session: Session | null;
  readonly user: User | null;
  readonly profile: Profile | null;
  readonly loading: boolean;
  readonly initialized: boolean;

  initialize: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithGithub: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<{ error?: string }>;
  signUpWithEmail: (email: string, password: string, fullName: string) => Promise<{ error?: string; needsConfirmation?: boolean }>;
  resetPassword: (email: string) => Promise<{ error?: string }>;
  updatePassword: (password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  fetchProfile: (userId: string) => Promise<void>;
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  session: null,
  user: null,
  profile: null,
  loading: true,
  initialized: false,

  initialize: async () => {
    // Get current session
    const { data: { session } } = await supabase.auth.getSession();

    if (session?.user) {
      set({ session, user: session.user });
      await get().fetchProfile(session.user.id);
    }

    set({ loading: false, initialized: true });

    // Listen for auth state changes (non-blocking to avoid lock contention)
    supabase.auth.onAuthStateChange((_event, session) => {
      set({ session, user: session?.user ?? null });

      if (session?.user) {
        get().fetchProfile(session.user.id);
      } else {
        set({ profile: null });
      }
    });
  },

  signInWithGoogle: async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
  },

  signInWithGithub: async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: window.location.origin },
    });
  },

  signInWithEmail: async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      return { error: error.message };
    }
    return {};
  },

  signUpWithEmail: async (email, password, fullName) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { full_name: fullName },
      },
    });
    if (error) {
      return { error: error.message };
    }

    // If email confirmation is disabled, session is returned immediately
    if (data.session) {
      set({ session: data.session, user: data.user });
      if (data.user) {
        await get().fetchProfile(data.user.id);
      }
      return {};
    }

    // If email confirmation is enabled, user exists but no session
    if (data.user && !data.session) {
      return { needsConfirmation: true };
    }

    return {};
  },

  resetPassword: async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) return { error: error.message };
    return {};
  },

  updatePassword: async (password) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: error.message };
    return {};
  },

  signOut: async () => {
    await supabase.auth.signOut();
    set({ session: null, user: null, profile: null });
  },

  fetchProfile: async (userId) => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (data) {
      set({ profile: data as Profile });
    }
  },
}));
