import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { onAuthStateChanged, reauthenticateWithCredential, EmailAuthProvider, sendPasswordResetEmail, signInWithEmailAndPassword, signOut as firebaseSignOut, updatePassword, updateProfile as firebaseUpdateProfile, type User } from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { requireFirebase } from "@/lib/firebase";
import { findAccount, type Account } from "@/data/accounts";
import { canAccess, canInvite, dataScope, type DataScope, type ModuleKey } from "@/lib/access";

export type Role = "Direction" | "RH" | "Chef de projet" | "Conducteur de travaux" | "Employé" | "Consultation";
export const ROLES: Role[] = ["Direction", "RH", "Chef de projet", "Conducteur de travaux", "Employé", "Consultation"];
const PERMISSIONS: Record<Role, string[]> = { Direction: ["read", "write", "validate", "export", "admin"], RH: ["read", "write", "validate", "export", "payroll"], "Chef de projet": ["read", "write", "export"], "Conducteur de travaux": ["read", "write"], Employé: ["read"], Consultation: ["read"] };
export interface SessionUser { uid: string; name: string; email: string; role: Role; photo: string; employeeId: string | null; organizationId: string | null; }
interface AuthState { user: SessionUser | null; ready: boolean; scope: DataScope; signIn: (input: { email: string; password: string; role?: Role }) => Promise<void>; signOut: () => Promise<void>; setRole: (role: Role) => void; can: (permission: string) => boolean; canSee: (module: ModuleKey) => boolean; canManageAccounts: boolean; signInAccount: (account: Account) => void; requestReset: (email: string) => Promise<void>; resetPassword: (input: { password: string; confirm: string }) => Promise<void>; updateProfile: (input: { name: string; photo: string }) => Promise<void>; changePassword: (input: { current: string; password: string; confirm: string }) => Promise<void>; }
const AuthContext = createContext<AuthState | null>(null);
const AVATAR = "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=160&q=80";
type FirebaseRole = "admin" | "manager" | "employee";
const toFirebaseRole = (role: Role): FirebaseRole => role === "Direction" ? "admin" : role === "Employé" || role === "Consultation" ? "employee" : "manager";
const fromFirebaseRole = (role: FirebaseRole): Role => role === "admin" ? "Direction" : role === "manager" ? "RH" : "Employé";
function errorMessage(error: unknown): string { const code = error instanceof Error && "code" in error ? String((error as Error & { code?: string }).code) : ""; const messages: Record<string, string> = { "auth/invalid-credential": "Adresse e-mail ou mot de passe incorrect.", "auth/user-not-found": "Adresse e-mail ou mot de passe incorrect.", "auth/wrong-password": "Adresse e-mail ou mot de passe incorrect.", "auth/invalid-email": "Adresse e-mail invalide.", "auth/too-many-requests": "Trop de tentatives. Réessayez plus tard.", "auth/email-already-in-use": "Cette adresse e-mail est déjà utilisée.", "auth/weak-password": "Le mot de passe choisi est trop faible." }; return messages[code] ?? "Une erreur d'authentification est survenue."; }

async function profileFor(user: User): Promise<SessionUser> {
  const { db } = requireFirebase();
  const ref = doc(db, "users", user.uid);
  const snapshot = await getDoc(ref);
  const data = snapshot.exists() ? snapshot.data() as { role?: FirebaseRole; employeeId?: string | null; organizationId?: string | null; displayName?: string | null; photoURL?: string | null } : {};
  const account = findAccount(user.email ?? "");
  const role = data.role ? fromFirebaseRole(data.role) : account?.role ?? "Employé";
  const next: SessionUser = { uid: user.uid, name: data.displayName || account?.name || user.displayName || user.email?.split("@")[0] || "Utilisateur", email: user.email || account?.email || "", role, photo: data.photoURL || account?.photo || user.photoURL || AVATAR, employeeId: data.employeeId ?? account?.employeeId ?? null, organizationId: data.organizationId ?? null };
  if (!snapshot.exists()) await setDoc(ref, { uid: user.uid, email: user.email, displayName: next.name, photoURL: next.photo, role: toFirebaseRole(role), organizationId: next.organizationId, employeeId: next.employeeId, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return next;
}

export async function completeInvitation(): Promise<never> { throw new Error("La finalisation d'une invitation doit être effectuée par le flux d'invitation Firebase sécurisé."); }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(requireFirebase().auth, async (firebaseUser) => { try { if (!firebaseUser) { if (active) { setUser(null); setReady(true); } return; } const next = await profileFor(firebaseUser); if (active) setUser(next); } catch (error) { console.error("[Firebase Auth] Profile sync failed", error); if (active) setUser(null); } finally { if (active) setReady(true); } });
    return () => { active = false; unsubscribe(); };
  }, []);
  const signIn = useCallback(async ({ email, password }: { email: string; password: string; role?: Role }) => { try { const credential = await signInWithEmailAndPassword(requireFirebase().auth, email.trim(), password); setUser(await profileFor(credential.user)); } catch (error) { throw new Error(errorMessage(error)); } }, []);
  const signOut = useCallback(async () => { await firebaseSignOut(requireFirebase().auth); setUser(null); }, []);
  const requestReset = useCallback(async (email: string) => { try { await sendPasswordResetEmail(requireFirebase().auth, email.trim()); } catch { throw new Error("Impossible d'envoyer l'e-mail de réinitialisation."); } }, []);
  const resetPassword = useCallback(async ({ password, confirm }: { password: string; confirm: string }) => { if (password.length < 8 || password !== confirm) throw new Error("Le mot de passe doit contenir au moins 8 caractères et les deux champs doivent correspondre."); const current = requireFirebase().auth.currentUser; if (!current) throw new Error("Aucune session active."); try { await updatePassword(current, password); } catch { throw new Error("Impossible de modifier le mot de passe. Reconnectez-vous puis réessayez."); } }, []);
  const updateProfile = useCallback(async ({ name, photo }: { name: string; photo: string }) => { if (name.trim().length < 2) throw new Error("Le nom affiché est trop court."); const current = requireFirebase().auth.currentUser; if (!current) throw new Error("Aucune session active."); await firebaseUpdateProfile(current, { displayName: name.trim(), photoURL: photo || null }); setUser((previous) => previous ? { ...previous, name: name.trim(), photo: photo || AVATAR } : previous); }, []);
  const changePassword = useCallback(async ({ current, password, confirm }: { current: string; password: string; confirm: string }) => { if (password.length < 8 || password !== confirm) throw new Error("Le mot de passe doit contenir au moins 8 caractères et les deux champs doivent correspondre."); const firebaseUser = requireFirebase().auth.currentUser; if (!firebaseUser?.email) throw new Error("Aucune session active."); try { await reauthenticateWithCredential(firebaseUser, EmailAuthProvider.credential(firebaseUser.email, current)); await updatePassword(firebaseUser, password); } catch { throw new Error("Impossible de modifier le mot de passe. Vérifiez votre mot de passe actuel."); } }, []);
  const signInAccount = useCallback((account: Account) => setUser({ uid: account.id, name: account.name, email: account.email, role: account.role, photo: account.photo || AVATAR, employeeId: account.employeeId, organizationId: null }), []);
  const value = useMemo<AuthState>(() => ({ user, ready, scope: dataScope(user?.role), signIn, signOut, setRole: (role) => setUser((current) => current ? { ...current, role } : current), can: (permission) => !!user && (PERMISSIONS[user.role] ?? []).includes(permission), canSee: (module) => canAccess(user?.role, module), canManageAccounts: canInvite(user?.role), signInAccount, requestReset, resetPassword, updateProfile, changePassword }), [user, ready, signIn, signOut, signInAccount, requestReset, resetPassword, updateProfile, changePassword]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const ctx = useContext(AuthContext); if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>"); return ctx; }
