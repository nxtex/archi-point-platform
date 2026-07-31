import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Role =
  | "Direction"
  | "RH"
  | "Chef de projet"
  | "Conducteur de travaux"
  | "Employé"
  | "Consultation";

export const ROLES: Role[] = [
  "Direction",
  "RH",
  "Chef de projet",
  "Conducteur de travaux",
  "Employé",
  "Consultation",
];

/** Permissions par rôle (démonstration front — à mapper sur le backend le jour du branchement). */
const PERMISSIONS: Record<Role, string[]> = {
  Direction: ["read", "write", "validate", "export", "admin"],
  RH: ["read", "write", "validate", "export", "payroll"],
  "Chef de projet": ["read", "write", "export"],
  "Conducteur de travaux": ["read", "write"],
  "Employé": ["read"],
  Consultation: ["read"],
};

export interface SessionUser {
  name: string;
  email: string;
  role: Role;
  photo: string;
}

interface AuthState {
  user: SessionUser | null;
  ready: boolean;
  signIn: (input: { email: string; password: string; role: Role }) => Promise<void>;
  signOut: () => void;
  setRole: (role: Role) => void;
  can: (permission: string) => boolean;
  requestReset: (email: string) => Promise<void>;
  resetPassword: (input: { password: string; confirm: string }) => Promise<void>;
}

const STORAGE_KEY = "archipoint.session";
const AuthContext = createContext<AuthState | null>(null);

const AVATAR =
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=160&q=80";

function nameFromEmail(email: string) {
  const local = email.split("@")[0] ?? "utilisateur";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) setUser(JSON.parse(raw) as SessionUser);
    } catch {
      /* session illisible — on repart d'un état déconnecté */
    }
    setReady(true);
  }, []);

  const persist = useCallback((next: SessionUser | null) => {
    setUser(next);
    try {
      if (next) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* stockage indisponible */
    }
  }, []);

  const signIn = useCallback(
    ({ email, password, role }: { email: string; password: string; role: Role }) =>
      new Promise<void>((resolve, reject) => {
        setTimeout(() => {
          if (password.length < 6) {
            reject(new Error("Le mot de passe doit contenir au moins 6 caractères."));
            return;
          }
          persist({ name: nameFromEmail(email), email, role, photo: AVATAR });
          resolve();
        }, 700);
      }),
    [persist],
  );

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      signIn,
      signOut: () => persist(null),
      setRole: (role) => persist(user ? { ...user, role } : null),
      can: (permission) => (user ? (PERMISSIONS[user.role] ?? []).includes(permission) : false),
      requestReset: (email) =>
        new Promise<void>((resolve, reject) => {
          setTimeout(() => {
            if (!/.+@.+\..+/.test(email)) {
              reject(new Error("Adresse e-mail invalide."));
              return;
            }
            resolve();
          }, 600);
        }),
      resetPassword: ({ password, confirm }) =>
        new Promise<void>((resolve, reject) => {
          setTimeout(() => {
            if (password.length < 8) {
              reject(new Error("Le mot de passe doit contenir au moins 8 caractères."));
              return;
            }
            if (password !== confirm) {
              reject(new Error("Les deux mots de passe ne correspondent pas."));
              return;
            }
            resolve();
          }, 600);
        }),
    }),
    [user, ready, signIn, persist],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>");
  return ctx;
}