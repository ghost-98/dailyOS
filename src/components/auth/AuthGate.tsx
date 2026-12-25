"use client";

import type { Session, User } from "@supabase/supabase-js";
import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useState } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { AuthScreen, AuthShell } from "@/components/auth/AuthScreen";

type DailyOSProfile = {
  birthDate?: string;
  email?: string;
  fullName: string;
  gender?: string;
};

type AuthContextValue = {
  displayName: string;
  profile: DailyOSProfile | null;
  refreshProfile: () => Promise<void>;
  session: Session;
  user: User;
};

const AuthContext = createContext<AuthContextValue | null>(null);

let cachedSession: Session | null = null;

let cachedProfile: DailyOSProfile | null = null;

let hasResolvedSession = false;

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(cachedSession);
  const [profile, setProfile] = useState<DailyOSProfile | null>(cachedProfile);
  const [isLoading, setIsLoading] = useState(!hasResolvedSession);

  const refreshProfile = async () => {
    if (!supabase || !session?.user) return;
    const nextProfile = await fetchDailyOSProfile(session.user);
    cachedProfile = nextProfile;
    setProfile(nextProfile);
  };

  useEffect(() => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    const loadingFallback = window.setTimeout(() => {
      if (isMounted) setIsLoading(false);
    }, 2500);

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!isMounted) return;
        cachedSession = data.session;
        hasResolvedSession = true;
        setSession(data.session);
      })
      .catch(() => {
        if (!isMounted) return;
        cachedSession = null;
        hasResolvedSession = true;
        setSession(null);
      })
      .finally(() => {
        if (!isMounted) return;
        window.clearTimeout(loadingFallback);
        setIsLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      cachedSession = nextSession;
      hasResolvedSession = true;
      setSession(nextSession);
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
      window.clearTimeout(loadingFallback);
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setProfile(null);
      return;
    }

    let isMounted = true;
    fetchDailyOSProfile(session.user)
      .then((nextProfile) => {
        if (!isMounted) return;
        cachedProfile = nextProfile;
        setProfile(nextProfile);
      })
      .catch(() => {
        if (!isMounted) return;
        const fallback = getFallbackProfile(session.user);
        cachedProfile = fallback;
        setProfile(fallback);
      });

    return () => {
      isMounted = false;
    };
  }, [session]);

  if (!isSupabaseConfigured) {
    return (
      <AuthShell
        title="Supabase 설정이 필요합니다"
        description=".env.local에 Supabase URL과 publishable key를 넣어 주세요."
      />
    );
  }

  if (isLoading) {
    return <div className="auth-shell auth-shell--silent" aria-hidden />;
  }

  if (!session) {
    return <AuthScreen />;
  }

  return (
    <AuthContext.Provider
      value={{
        displayName: getDisplayName(profile, session.user),
        profile,
        refreshProfile,
        session,
        user: session.user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export async function signOutDailyOS() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export function useDailyOSUser() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useDailyOSUser must be used inside AuthGate.");
  return context;
}

function getDisplayName(profile: DailyOSProfile | null, user?: User | null) {
  const metadataName = typeof user?.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "";
  const displayName = profile?.fullName || metadataName || user?.email?.split("/")[0] || "사용자";
  return displayName.trim() || "사용자";
}

async function fetchDailyOSProfile(user: User): Promise<DailyOSProfile> {
  if (!supabase) return getFallbackProfile(user);
  const { data, error } = await supabase
    .from("profiles")
    .select("email,full_name,gender,birth_date")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !data) return getFallbackProfile(user);

  return {
    birthDate: data.birth_date ?? undefined,
    email: data.email ?? user.email ?? undefined,
    fullName: data.full_name || getFallbackProfile(user).fullName,
    gender: data.gender ?? undefined,
  };
}

function getFallbackProfile(user: User): DailyOSProfile {
  return {
    birthDate: typeof user.user_metadata?.birth_date === "string" ? user.user_metadata.birth_date : undefined,
    email: user.email ?? undefined,
    fullName: typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : user.email?.split("/")[0] ?? "사용자",
    gender: typeof user.user_metadata?.gender === "string" ? user.user_metadata.gender : undefined,
  };
}
