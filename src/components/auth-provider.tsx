'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AuthError, Session, User } from '@supabase/supabase-js';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { accountTypeForRole, isAdministrativeRole, permissionsFor } from '@/lib/auth/roles';

type Profile = { id: string; full_name: string; phone: string | null; role: string };
type AuthContextValue = {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: string | null;
  accountType: string;
  permissions: string[];
  isAuthenticated: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null; role: string | null }>;
  signUp: (email: string, password: string, metadata?: Record<string, unknown>) => Promise<{ error: AuthError | null; user: User | null }>;
  signOut: () => Promise<{ error: AuthError | null }>;
  refreshSession: () => Promise<{ error: AuthError | null }>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = createSupabaseBrowserClient();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(supabase));
  const generation = useRef(0);

  const loadProfile = useCallback(async (userId: string, ticket: number) => {
    if (!supabase) return null;
    const { data } = await supabase.from('profiles').select('id,full_name,phone,role').eq('id', userId).maybeSingle();
    if (generation.current === ticket) setProfile(data);
    return data as Profile | null;
  }, [supabase]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const subscription = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const ticket = ++generation.current;
      if (!active) return;
      setSession(nextSession);
      setProfile(null);
      if (nextSession?.user) {
        queueMicrotask(() => { void loadProfile(nextSession.user.id, ticket); });
      }
    });

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const ticket = ++generation.current;
      setSession(data.session);
      if (data.session?.user) void loadProfile(data.session.user.id, ticket);
      else setProfile(null);
      setIsLoading(false);
    }).catch(() => { if (active) setIsLoading(false); });

    return () => { active = false; subscription.data.subscription.unsubscribe(); };
  }, [supabase, loadProfile]);

  const signIn: AuthContextValue['signIn'] = useCallback(async (email, password) => {
    if (!supabase) return { error: new Error('Supabase is not configured') as AuthError, role: null };
    setIsLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) { setIsLoading(false); return { error, role: null }; }
    const ticket = ++generation.current;
    setSession(data.session);
    const nextProfile = await loadProfile(data.user.id, ticket);
    setIsLoading(false);
    return { error: null, role: nextProfile?.role ?? null };
  }, [supabase, loadProfile]);

  const signUp: AuthContextValue['signUp'] = useCallback(async (email, password, metadata) => {
    if (!supabase) return { error: new Error('Supabase is not configured') as AuthError, user: null };
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: metadata } });
    return { error, user: data.user };
  }, [supabase]);

  const signOut: AuthContextValue['signOut'] = useCallback(async () => {
    if (!supabase) return { error: null };
    const { error } = await supabase.auth.signOut();
    if (!error) { setSession(null); setProfile(null); }
    return { error };
  }, [supabase]);

  const refreshSession: AuthContextValue['refreshSession'] = useCallback(async () => {
    if (!supabase) return { error: null };
    const { data, error } = await supabase.auth.refreshSession();
    if (!error && data.session) {
      setSession(data.session);
      const ticket = ++generation.current;
      await loadProfile(data.session.user.id, ticket);
    }
    return { error };
  }, [supabase, loadProfile]);

  const role = profile?.role ?? null;
  const value = useMemo<AuthContextValue>(() => ({
    user: session?.user ?? null,
    session,
    profile,
    role,
    accountType: accountTypeForRole(role),
    permissions: permissionsFor(role),
    isAuthenticated: Boolean(session?.user),
    isAdmin: isAdministrativeRole(role),
    isSuperAdmin: role === 'super_admin',
    isLoading,
    signIn,
    signUp,
    signOut,
    refreshSession,
  }), [session, profile, role, isLoading, signIn, signUp, signOut, refreshSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
