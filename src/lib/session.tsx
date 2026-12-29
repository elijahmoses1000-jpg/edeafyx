import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api, auth } from '@appdeploy/client';
import type { Profile } from './types';
import { BADGE_TITLES, errMsg } from './util';

export interface Reward {
  gained: number;
  xp: number;
  newBadges: string[];
  questBonus: number;
  streak: number;
}

export interface AccessSettings {
  scale: number;
  contrast: 'normal' | 'high';
  signer: 's' | 'm' | 'l';
  captions: boolean;
  motion: 'auto' | 'reduce';
  flash: boolean;
}

const DEFAULT_SETTINGS: AccessSettings = { scale: 1, contrast: 'normal', signer: 'l', captions: true, motion: 'auto', flash: true };

interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error' | 'ok';
}

interface SessionValue {
  ready: boolean;
  signedIn: boolean;
  user: { userId: string; email: string; name: string } | null;
  profile: Profile | null;
  isAdmin: boolean;
  signIn: () => Promise<boolean>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  setProfile: (p: Profile) => void;
  settings: AccessSettings;
  updateSettings: (patch: Partial<AccessSettings>) => void;
  notify: (text: string, kind?: Toast['kind']) => void;
  toasts: Toast[];
  dismiss: (id: number) => void;
  flashKey: number;
  reward: (r: Reward | null | undefined, message?: string) => void;
  progressTick: number;
}

const Ctx = createContext<SessionValue | null>(null);

function loadSettings(): AccessSettings {
  try {
    const raw = localStorage.getItem('edeafyx.access');
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_SETTINGS;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [user, setUser] = useState<SessionValue['user']>(null);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [settings, setSettings] = useState<AccessSettings>(loadSettings);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [flashKey, setFlashKey] = useState(0);
  const [progressTick, setProgressTick] = useState(0);
  const seq = useRef(1);

  const notify = useCallback(
    (text: string, kind: Toast['kind'] = 'info') => {
      const id = seq.current++;
      setToasts((t) => [...t.slice(-3), { id, text, kind }]);
      if (settings.flash) setFlashKey((k) => k + 1);
      window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6500);
    },
    [settings.flash]
  );

  const reward = useCallback(
    (r: Reward | null | undefined, message?: string) => {
      if (!r) {
        if (message) notify(message, 'ok');
        return;
      }
      if (r.gained > 0) setProgressTick((t) => t + 1);
      if (message || r.gained > 0) notify((message ? message + ' ' : '') + (r.gained > 0 ? '+' + r.gained + ' XP.' : ''), 'ok');
      (r.newBadges || []).forEach((b) => notify('Badge earned: ' + (BADGE_TITLES[b] || b) + '.', 'ok'));
      if (r.questBonus > 0) notify('All three daily quests done. Bonus ' + r.questBonus + ' XP.', 'ok');
    },
    [notify]
  );

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const refresh = useCallback(async () => {
    if (!auth.isSignedIn()) {
      setSignedIn(false);
      setUser(null);
      setProfileState(null);
      setIsAdmin(false);
      return;
    }
    try {
      const { data } = await api.get('/api/me');
      setSignedIn(true);
      setUser(data.user);
      setProfileState(data.profile || null);
      setIsAdmin(!!data.isAdmin);
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      if (status === 401) {
        setSignedIn(false);
        setUser(null);
        setProfileState(null);
      } else {
        setSignedIn(true);
      }
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setReady(true));
  }, [refresh]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--scale', String(settings.scale));
    root.dataset.contrast = settings.contrast;
    root.dataset.signer = settings.signer;
    root.dataset.motion = settings.motion;
    try {
      localStorage.setItem('edeafyx.access', JSON.stringify(settings));
    } catch {
      /* storage unavailable */
    }
  }, [settings]);

  const signIn = useCallback(async () => {
    try {
      await auth.signIn();
      await refresh();
      return true;
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'popup_blocked') notify('Your browser blocked the sign in window. Allow pop ups for this site and try again.', 'error');
      else if (code !== 'popup_closed') notify(errMsg(e, 'Sign in did not finish. Try again.'), 'error');
      return false;
    }
  }, [refresh, notify]);

  const signOut = useCallback(async () => {
    await auth.signOut();
    setSignedIn(false);
    setUser(null);
    setProfileState(null);
    setIsAdmin(false);
    notify('You signed out.', 'ok');
  }, [notify]);

  const value = useMemo<SessionValue>(
    () => ({
      ready,
      signedIn,
      user,
      profile,
      isAdmin,
      signIn,
      signOut,
      refresh,
      setProfile: setProfileState,
      settings,
      updateSettings: (patch) => setSettings((s) => ({ ...s, ...patch })),
      notify,
      toasts,
      dismiss,
      flashKey,
      reward,
      progressTick
    }),
    [ready, signedIn, user, profile, isAdmin, signIn, signOut, refresh, settings, notify, toasts, dismiss, flashKey, reward, progressTick]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('SessionProvider missing');
  return v;
}
