import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import {
  findAccount,
  findInvitation,
  hashSecret,
  saveAccount,
  saveInvitation,
  type Account,
} from "@/data/accounts";
import { newId } from "@/data/store";
import { canAccess, canInvite, dataScope, type DataScope, type ModuleKey } from "@/lib/access";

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
  /** Fiche collaborateur rattachée au compte (null pour les comptes de démonstration). */
  employeeId: string | null;
}

interface AuthState {
  user: SessionUser | null;
  ready: boolean;
  scope: DataScope;
  signIn: (input: { email: string; password: string; role: Role }) => Promise<void>;
  signOut: () => void;
  setRole: (role: Role) => void;
  can: (permission: string) => boolean;
  canSee: (module: ModuleKey) => boolean;
  canManageAccounts: boolean;
  signInAccount: (account: Account) => void;
  requestReset: (email: string) => Promise<void>;
  resetPassword: (input: { password: string; confirm: string }) => Promise<void>;
  /** Met à jour le profil de la session courante (et le compte enregistré). */
  updateProfile: (input: { name: string; photo: string }) => Promise<void>;
  /** Change le mot de passe du compte connecté. */
  changePassword: (input: { current: string; password: string; confirm: string }) => Promise<void>;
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

/** Session courante lisible hors React (utilisée pour filtrer les données). */
export function readSession(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

/** Efface la session courante (utilisé après une inscription sur invitation). */
export function clearSession() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* stockage indisponible */
  }
}

export interface InvitationCompletion {
  token: string;
  password: string;
  confirm: string;
  photo: string;
  phone: string;
  displayName: string;
}

/** Finalise une invitation : crée le compte et retourne le rôle attribué. */
export function completeInvitation(input: InvitationCompletion): Account {
  const invitation = findInvitation(input.token);
  if (!invitation) throw new Error("Cette invitation est introuvable ou a été révoquée.");
  if (invitation.acceptedAt) throw new Error("Cette invitation a déjà été utilisée.");
  if (new Date(invitation.expiresAt).getTime() < Date.now()) throw new Error("Cette invitation a expiré.");
  if (input.password.length < 8) throw new Error("Le mot de passe doit contenir au moins 8 caractères.");
  if (input.password !== input.confirm) throw new Error("Les deux mots de passe ne correspondent pas.");

  const account: Account = {
    id: newId("acc"),
    email: invitation.email,
    secret: hashSecret(input.password),
    role: invitation.role,
    employeeId: invitation.employeeId,
    name: input.displayName.trim() || invitation.employeeName,
    photo: input.photo.trim(),
    phone: input.phone.trim(),
    createdAt: new Date().toISOString(),
  };
  saveAccount(account);
  saveInvitation({ ...invitation, acceptedAt: new Date().toISOString() });
  return account;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setUser(readSession());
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
          const account = findAccount(email);
          if (account) {
            if (account.secret !== hashSecret(password)) {
              reject(new Error("Mot de passe incorrect pour ce compte."));
              return;
            }
            persist({
              name: account.name,
              email: account.email,
              role: account.role,
              photo: account.photo || AVATAR,
              employeeId: account.employeeId,
            });
            resolve();
            return;
          }
          if (password.length < 6) {
            reject(new Error("Le mot de passe doit contenir au moins 6 caractères."));
            return;
          }
          // Aucun compte enregistré : session de démonstration au rôle choisi.
          persist({ name: nameFromEmail(email), email, role, photo: AVATAR, employeeId: null });
          resolve();
        }, 700);
      }),
    [persist],
  );

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      scope: dataScope(user?.role),
      signIn,
      signInAccount: (account) =>
        persist({
          name: account.name,
          email: account.email,
          role: account.role,
          photo: account.photo || AVATAR,
          employeeId: account.employeeId,
        }),
      signOut: () => persist(null),
      setRole: (role) => persist(user ? { ...user, role } : null),
      can: (permission) => (user ? (PERMISSIONS[user.role] ?? []).includes(permission) : false),
      canSee: (module) => canAccess(user?.role, module),
      canManageAccounts: canInvite(user?.role),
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
      updateProfile: ({ name, photo }) =>
        new Promise<void>((resolve, reject) => {
          setTimeout(() => {
            if (!user) {
              reject(new Error("Aucune session active."));
              return;
            }
            if (name.trim().length < 2) {
              reject(new Error("Le nom affiché est trop court."));
              return;
            }
            const account = findAccount(user.email);
            if (account) saveAccount({ ...account, name: name.trim(), photo });
            persist({ ...user, name: name.trim(), photo: photo || AVATAR });
            resolve();
          }, 480);
        }),
      changePassword: ({ current, password, confirm }) =>
        new Promise<void>((resolve, reject) => {
          setTimeout(() => {
            if (!user) {
              reject(new Error("Aucune session active."));
              return;
            }
            if (password.length < 8) {
              reject(new Error("Le mot de passe doit contenir au moins 8 caractères."));
              return;
            }
            if (password !== confirm) {
              reject(new Error("Les deux mots de passe ne correspondent pas."));
              return;
            }
            const account = findAccount(user.email);
            if (!account) {
              reject(new Error("Ce compte de démonstration n'a pas de mot de passe enregistré."));
              return;
            }
            if (account.secret !== hashSecret(current)) {
              reject(new Error("Mot de passe actuel incorrect."));
              return;
            }
            saveAccount({ ...account, secret: hashSecret(password) });
            resolve();
          }, 620);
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
