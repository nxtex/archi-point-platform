import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  EmailAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile as firebaseUpdateProfile,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";

import { auth, db } from "@/lib/firebase";
import { findAccount, findInvitation, hashSecret, saveAccount, saveInvitation, type Account } from "@/data/accounts";
import { newId } from "@/data/store";
import { canAccess, canInvite, dataScope, type DataScope, type ModuleKey } from "@/lib/access";

export type Role = "Direction" | "RH" | "Chef de projet" | "Conducteur de travaux" | "Employé" | "Consultation";
export const ROLES: Role[] = ["Direction", "RH", "Chef de projet", "Conducteur de travaux", "Employé", "Consultation"];

const PERMISSIONS: Record<Role, string[]> = {
  Direction: ["read", "write", "validate", "export", "admin"],
  RH: ["read", "write", "validate", "export", "payroll"],
  "Chef de projet": ["read", "write", "export"],
  "Conducteur de travaux": ["read", "write"],
  Employé: ["read"],
  Consultation: ["read"],
};

export interface SessionUser {
  name: string;
  email: string;
  role: Role;
  photo: string;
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
  updateProfile: (input: { name: string; photo: string }) => Promise<void>;
  changePassword: (input: { current: string; password: string; confirm: string }) => Promise<void>;
}

const STORAGE_KEY = "archipoint.session";
const AuthContext = createContext<AuthState | null>(null);
const AVATAR = "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=160&q=80";

type FirestoreRole = "admin" | "manager" | "employee";
function toFirestoreRole(role: Role): FirestoreRole {
  if (role === "Direction") return "admin";
  if (role === "RH" || role === "Chef de projet" || role === "Conducteur de travaux") return "manager";
  return "employee";
}
function fromFirestoreRole(role: unknown, fallback: Role): Role {
  if (role === "admin") return "Direction";
  if (role === "manager") return "RH";
  return fallback;
}
function nameFromEmail(email: string) {
  const local = email.split("@")[0] ?? "utilisateur";
  return local.split(/[._-]+/).filter(Boolean).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
}
function requireFirebase() {
  if (!auth || !db) throw new Error("Firebase n'est pas configuré. Vérifiez les variables VITE_FIREBASE_*.");
  return { auth, db };
}

async function syncUserProfile(firebaseUser: import("firebase/auth").User, account: Account | null) {
  const { db } = requireFirebase();
  const profileRef = doc(db, "users", firebaseUser.uid);
  const snapshot = await getDoc(profileRef);
  const role = account?.role ?? "Employé";
  if (!snapshot.exists()) {
    await setDoc(profileRef, {
      uid: firebaseUser.uid,
      email: firebaseUser.email,
      displayName: firebaseUser.displayName,
      photoURL: firebaseUser.photoURL,
      role: toFirestoreRole(role),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return role;
  }
  return fromFirestoreRole(snapshot.data().role, role);
}

export function readSession(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}
export function clearSession() {
  if (typeof window === "undefined") return;
  try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* stockage indisponible */ }
}

export interface InvitationCompletion { token: string; password: string; confirm: string; photo: string; phone: string; displayName: string; }

export async function completeInvitation(input: InvitationCompletion): Promise<Account> {
  const invitation = findInvitation(input.token);
  if (!invitation) throw new Error("Cette invitation est introuvable ou a été révoquée.");
  if (invitation.acceptedAt) throw new Error("Cette invitation a déjà été utilisée.");
  if (new Date(invitation.expiresAt).getTime() < Date.now()) throw new Error("Cette invitation a expiré.");
  if (input.password.length < 8) throw new Error("Le mot de passe doit contenir au moins 8 caractères.");
  if (input.password !== input.confirm) throw new Error("Les deux mots de passe ne correspondent pas.");

  const { auth } = requireFirebase();
  const credential = await createUserWithEmailAndPassword(auth, invitation.email, input.password);
  const displayName = input.displayName.trim() || invitation.employeeName;
  await firebaseUpdateProfile(credential.user, { displayName, photoURL: input.photo.trim() || null });
  const account: Account = {
    id: credential.user.uid,
    email: invitation.email,
    secret: hashSecret(input.password),
    role: invitation.role,
    employeeId: invitation.employeeId,
    name: displayName,
    photo: input.photo.trim(),
    phone: input.phone.trim(),
    createdAt: new Date().toISOString(),
  };
  saveAccount(account);
  saveInvitation({ ...invitation, acceptedAt: new Date().toISOString() });
  await syncUserProfile(credential.user, account);
  return account;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const { auth } = requireFirebase();
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null); clearSession(); setReady(true); return;
      }
      try {
        const account = findAccount(firebaseUser.email ?? "");
        const role = await syncUserProfile(firebaseUser, account);
        const next: SessionUser = {
          name: account?.name || firebaseUser.displayName || nameFromEmail(firebaseUser.email ?? ""),
          email: firebaseUser.email ?? account?.email ?? "",
          role,
          photo: account?.photo || firebaseUser.photoURL || AVATAR,
          employeeId: account?.employeeId ?? null,
        };
        setUser(next);
        try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ }
      } catch (error) {
        console.error("[Firebase Auth] Impossible de synchroniser le profil :", error);
        setUser(null); clearSession();
      } finally {
        setReady(true);
      }
    });
  }, []);

  const persist = useCallback((next: SessionUser | null) => {
    setUser(next);
    try { if (next) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); else window.localStorage.removeItem(STORAGE_KEY); } catch { /* stockage indisponible */ }
  }, []);

  const signIn = useCallback(async ({ email, password, role }: { email: string; password: string; role: Role }) => {
    const { auth } = requireFirebase();
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    const account = findAccount(email);
    const syncedRole = await syncUserProfile(credential.user, account);
    persist({ name: account?.name || credential.user.displayName || nameFromEmail(email), email: credential.user.email ?? email, role: syncedRole || role, photo: account?.photo || credential.user.photoURL || AVATAR, employeeId: account?.employeeId ?? null });
  }, [persist]);

  const signInAccount = useCallback((account: Account) => persist({ name: account.name, email: account.email, role: account.role, photo: account.photo || AVATAR, employeeId: account.employeeId }), [persist]);
  const requestReset = useCallback(async (email: string) => { if (!/.+@.+\..+/.test(email.trim())) throw new Error("Adresse e-mail invalide."); await sendPasswordResetEmail(requireFirebase().auth, email.trim()); }, []);
  const resetPassword = useCallback(async ({ password, confirm }: { password: string; confirm: string }) => { if (password.length < 8) throw new Error("Le mot de passe doit contenir au moins 8 caractères."); if (password !== confirm) throw new Error("Les deux mots de passe ne correspondent pas."); const firebaseUser = requireFirebase().auth.currentUser; if (!firebaseUser) throw new Error("Aucune session active."); await updatePassword(firebaseUser, password); }, []);
  const updateProfile = useCallback(async ({ name, photo }: { name: string; photo: string }) => { if (!user) throw new Error("Aucune session active."); if (name.trim().length < 2) throw new Error("Le nom affiché est trop court."); const firebaseUser = requireFirebase().auth.currentUser; if (!firebaseUser) throw new Error("Aucune session Firebase active."); await firebaseUpdateProfile(firebaseUser, { displayName: name.trim(), photoURL: photo || null }); const account = findAccount(user.email); if (account) saveAccount({ ...account, name: name.trim(), photo }); persist({ ...user, name: name.trim(), photo: photo || AVATAR }); }, [persist, user]);
  const changePassword = useCallback(async ({ current, password, confirm }: { current: string; password: string; confirm: string }) => { if (!user) throw new Error("Aucune session active."); if (password.length < 8) throw new Error("Le mot de passe doit contenir au moins 8 caractères."); if (password !== confirm) throw new Error("Les deux mots de passe ne correspondent pas."); const firebaseUser = requireFirebase().auth.currentUser; if (!firebaseUser?.email) throw new Error("Aucune session Firebase active."); await reauthenticateWithCredential(firebaseUser, EmailAuthProvider.credential(firebaseUser.email, current)); await updatePassword(firebaseUser, password); }, [user]);

  const value = useMemo<AuthState>(() => ({
    user, ready, scope: dataScope(user?.role), signIn, signInAccount,
    signOut: () => { void firebaseSignOut(requireFirebase().auth); },
    setRole: (role) => persist(user ? { ...user, role } : null),
    can: (permission) => (user ? (PERMISSIONS[user.role] ?? []).includes(permission) : false),
    canSee: (module) => canAccess(user?.role, module),
    canManageAccounts: canInvite(user?.role), requestReset, resetPassword, updateProfile, changePassword,
  }), [changePassword, persist, ready, requestReset, resetPassword, signIn, signInAccount, updateProfile, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const ctx = useContext(AuthContext); if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>"); return ctx; }
