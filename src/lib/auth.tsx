import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { onAuthStateChanged, reauthenticateWithCredential, EmailAuthProvider, sendPasswordResetEmail, signInWithEmailAndPassword, signOut as firebaseSignOut, updatePassword, updateProfile as firebaseUpdateProfile, type User } from "firebase/auth";
import { doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import { requireFirebase, firebaseConfigured } from "@/lib/firebase";
import { canAccess, canInvite, dataScope, type DataScope, type ModuleKey } from "@/lib/access";

export type Role = "Direction" | "RH" | "Chef de projet" | "Conducteur de travaux" | "Employé" | "Consultation";
export const ROLES: Role[] = ["Direction", "RH", "Chef de projet", "Conducteur de travaux", "Employé", "Consultation"];
const PERMISSIONS: Record<Role, string[]> = {
  Direction: ["read", "write", "validate", "export", "admin", "payroll"],
  RH: ["read", "write", "validate", "export", "payroll"],
  "Chef de projet": ["read", "write", "export"],
  "Conducteur de travaux": ["read", "write"],
  Employé: ["read"],
  Consultation: ["read"],
};
export interface SessionUser { uid: string; name: string; email: string; role: Role; photo: string; employeeId: string | null; organizationId: string | null; }
interface AuthState {
  user: SessionUser | null; ready: boolean; firebaseConfigured: boolean; scope: DataScope;
  signIn: (input: { email: string; password: string; role?: Role }) => Promise<void>;
  signOut: () => Promise<void>;
  can: (permission: string) => boolean; canSee: (module: ModuleKey) => boolean; canManageAccounts: boolean;
  requestReset: (email: string) => Promise<void>;
  resetPassword: (input: { password: string; confirm: string }) => Promise<void>;
  updateProfile: (input: { name: string; photo: string; phone?: string }) => Promise<void>;
  changePassword: (input: { current: string; password: string; confirm: string }) => Promise<void>;
}
const AuthContext = createContext<AuthState | null>(null);
const AVATAR = "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=160&q=80";
function errorCode(error: unknown): string { return error instanceof Error && "code" in error ? String((error as Error & { code?: string }).code) : ""; }
function errorMessage(error: unknown): string {
  const code = errorCode(error);
  const messages: Record<string, string> = {
    "auth/invalid-credential": "Adresse e-mail ou mot de passe incorrect.",
    "auth/user-not-found": "Adresse e-mail ou mot de passe incorrect.",
    "auth/wrong-password": "Adresse e-mail ou mot de passe incorrect.",
    "auth/invalid-email": "Adresse e-mail invalide.",
    "auth/too-many-requests": "Trop de tentatives. Réessayez plus tard.",
    "auth/email-already-in-use": "Cette adresse e-mail est déjà utilisée.",
    "auth/weak-password": "Le mot de passe choisi est trop faible.",
    "auth/user-disabled": "Ce compte est désactivé. Contactez un administrateur.",
    "auth/network-request-failed": "Impossible de joindre le service d'authentification. Vérifiez votre connexion.",
    "auth/requires-recent-login": "Pour cette action, reconnectez-vous puis réessayez.",
  };
  return messages[code] ?? "Une erreur d'authentification est survenue.";
}
function invalidProfile(): Error {
  return new Error("Votre profil ArchiPoint est incomplet ou invalide. Contactez la Direction pour finaliser votre organisation et votre rôle.");
}
async function profileFor(user: User): Promise<SessionUser> {
  const { db } = requireFirebase();
  const snapshot = await getDoc(doc(db, "users", user.uid));
  if (!snapshot.exists()) throw new Error("Votre compte Firebase est valide, mais aucun profil ArchiPoint n'est associé. Utilisez un lien d'invitation valide ou contactez la Direction.");
  const data = snapshot.data() as { role?: unknown; employeeId?: string | null; organizationId?: string | null; displayName?: string | null; photoURL?: string | null };
  const role = typeof data.role === "string" && ROLES.includes(data.role as Role) ? data.role as Role : null;
  if (!role || typeof data.organizationId !== "string" || !data.organizationId.trim()) throw invalidProfile();
  return {
    uid: user.uid,
    name: data.displayName?.trim() || user.displayName || user.email?.split("@")[0] || "Utilisateur",
    email: user.email || "",
    role,
    photo: data.photoURL || user.photoURL || AVATAR,
    employeeId: data.employeeId ?? null,
    organizationId: data.organizationId,
  };
}
let currentSession: SessionUser | null = null;
export function readSession(): SessionUser | null { return currentSession; }
export async function completeInvitation(): Promise<never> { throw new Error("La finalisation d'une invitation doit être effectuée par le flux d'invitation Firebase sécurisé."); }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(!firebaseConfigured);
  useEffect(() => {
    if (!firebaseConfigured) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onAuthStateChanged(requireFirebase().auth, async (firebaseUser) => {
        try {
          if (!firebaseUser) { currentSession = null; if (active) setUser(null); return; }
          const next = await profileFor(firebaseUser);
          currentSession = next;
          if (active) setUser(next);
        } catch (error) {
          console.error("[Firebase Auth] Profile sync failed", error);
          currentSession = null;
          if (active) setUser(null);
        } finally { if (active) setReady(true); }
      });
    } catch (error) {
      console.error("[Firebase Auth] Firebase initialization failed", error);
      if (active) setReady(true);
    }
    return () => { active = false; unsubscribe?.(); };
  }, []);
  const signIn = useCallback(async ({ email, password }: { email: string; password: string; role?: Role }) => {
    if (!firebaseConfigured) throw new Error("Firebase n'est pas configuré sur cet environnement.");
    try {
      const credential = await signInWithEmailAndPassword(requireFirebase().auth, email.trim(), password);
      const next = await profileFor(credential.user);
      currentSession = next; setUser(next);
    } catch (error) { throw new Error(errorMessage(error)); }
  }, []);
  const signOut = useCallback(async () => {
    try { if (firebaseConfigured) await firebaseSignOut(requireFirebase().auth); }
    finally { currentSession = null; setUser(null); }
  }, []);
  const requestReset = useCallback(async (email: string) => {
    if (!firebaseConfigured) throw new Error("Firebase n'est pas configuré sur cet environnement.");
    try { await sendPasswordResetEmail(requireFirebase().auth, email.trim()); }
    catch (error) {
      if (errorCode(error) === "auth/invalid-email") throw new Error("Adresse e-mail invalide.");
      throw new Error("Impossible d'envoyer l'e-mail de réinitialisation.");
    }
  }, []);
  const resetPassword = useCallback(async ({ password, confirm }: { password: string; confirm: string }) => {
    if (!firebaseConfigured) throw new Error("Firebase n'est pas configuré sur cet environnement.");
    if (password.length < 8 || password !== confirm) throw new Error("Le mot de passe doit contenir au moins 8 caractères et les deux champs doivent correspondre.");
    const current = requireFirebase().auth.currentUser;
    if (!current) throw new Error("Aucune session active.");
    try { await updatePassword(current, password); } catch (error) { throw new Error(errorMessage(error)); }
  }, []);
  const updateProfile = useCallback(async ({ name, photo, phone }: { name: string; photo: string; phone?: string }) => {
    if (!firebaseConfigured) throw new Error("Firebase n'est pas configuré sur cet environnement.");
    if (name.trim().length < 2) throw new Error("Le nom affiché est trop court.");
    const current = requireFirebase().auth.currentUser;
    if (!current) throw new Error("Aucune session active.");
    const { db } = requireFirebase();
    const nextName = name.trim(); const nextPhoto = photo.trim() || null;
    await firebaseUpdateProfile(current, { displayName: nextName, photoURL: nextPhoto });
    await updateDoc(doc(db, "users", current.uid), { displayName: nextName, photoURL: nextPhoto, ...(phone !== undefined ? { phone: phone.trim() } : {}), updatedAt: serverTimestamp() });
    if (currentSession) {
      const next = { ...currentSession, name: nextName, photo: nextPhoto || AVATAR };
      currentSession = next; setUser(next);
    }
  }, []);
  const changePassword = useCallback(async ({ current, password, confirm }: { current: string; password: string; confirm: string }) => {
    if (!firebaseConfigured) throw new Error("Firebase n'est pas configuré sur cet environnement.");
    if (password.length < 8 || password !== confirm) throw new Error("Le mot de passe choisi doit contenir au moins 8 caractères et les deux champs doivent correspondre.");
    const firebaseUser = requireFirebase().auth.currentUser;
    if (!firebaseUser?.email) throw new Error("Aucune session active.");
    try {
      await reauthenticateWithCredential(firebaseUser, EmailAuthProvider.credential(firebaseUser.email, current));
      await updatePassword(firebaseUser, password);
    } catch (error) { throw new Error(errorMessage(error)); }
  }, []);
  const value = useMemo<AuthState>(() => ({ user, ready, firebaseConfigured, scope: dataScope(user?.role), signIn, signOut, can: (permission) => !!user && (PERMISSIONS[user.role] ?? []).includes(permission), canSee: (module) => canAccess(user?.role, module), canManageAccounts: canInvite(user?.role), requestReset, resetPassword, updateProfile, changePassword }), [user, ready, signIn, signOut, requestReset, resetPassword, updateProfile, changePassword]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const ctx = useContext(AuthContext); if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>"); return ctx; }
