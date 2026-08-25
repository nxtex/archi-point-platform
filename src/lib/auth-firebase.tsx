import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "./firebase";

export type UserRole = "admin" | "manager" | "employee";

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  role: UserRole;
  photoURL: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SignUpOptions {
  displayName: string;
  role?: UserRole;
}

export interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole | null;
  loading: boolean;
  isAuthenticated: boolean;
  signIn: (email: string, password: string) => Promise<User>;
  signUp: (email: string, password: string, options: SignUpOptions) => Promise<User>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshProfile: () => Promise<UserProfile | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEFAULT_ROLE: UserRole = "employee";

function isFirebaseConfigured() {
  return Boolean(auth && db);
}

async function readProfile(user: User): Promise<UserProfile> {
  const profileRef = doc(db, "users", user.uid);
  const snapshot = await getDoc(profileRef);

  if (snapshot.exists()) {
    const data = snapshot.data() as Partial<UserProfile>;
    return {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      photoURL: user.photoURL,
      role: data.role ?? DEFAULT_ROLE,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  // Un compte Firebase Auth sans profil Firestore reçoit un rôle minimal.
  // Le document est créé afin de permettre aux règles Firestore de lire le rôle.
  const profile: UserProfile = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    role: DEFAULT_ROLE,
  };

  await setDoc(profileRef, {
    ...profile,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return profile;
}

export function FirebaseAuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    if (!auth?.currentUser || !isFirebaseConfigured()) {
      setProfile(null);
      return null;
    }

    const nextProfile = await readProfile(auth.currentUser);
    setProfile(nextProfile);
    return nextProfile;
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);

      try {
        if (nextUser) {
          await refreshProfile();
        } else {
          setProfile(null);
        }
      } catch (error) {
        console.error("[Firebase Auth] Impossible de charger le profil utilisateur :", error);
        setProfile(null);
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, [refreshProfile]);

  const signIn = useCallback(async (email: string, password: string): Promise<User> => {
    if (!isFirebaseConfigured()) {
      throw new Error("Firebase n'est pas configuré. Vérifie les variables VITE_FIREBASE_*.");
    }

    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    await refreshProfile();
    return credential.user;
  }, [refreshProfile]);

  const signUp = useCallback(async (
    email: string,
    password: string,
    options: SignUpOptions,
  ): Promise<User> => {
    if (!isFirebaseConfigured()) {
      throw new Error("Firebase n'est pas configuré. Vérifie les variables VITE_FIREBASE_*.");
    }

    const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(credential.user, { displayName: options.displayName.trim() });

    const profile: UserProfile = {
      uid: credential.user.uid,
      email: credential.user.email,
      displayName: options.displayName.trim(),
      photoURL: credential.user.photoURL,
      // La création d'un admin ou manager doit être faite par un administrateur
      // approuvé, pas par un formulaire d'inscription public.
      role: options.role ?? DEFAULT_ROLE,
    };

    await setDoc(doc(db, "users", credential.user.uid), {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    setUser(credential.user);
    setProfile(profile);
    return credential.user;
  }, []);

  const signOut = useCallback(async () => {
    if (!isFirebaseConfigured()) return;
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (!isFirebaseConfigured()) {
      throw new Error("Firebase n'est pas configuré. Vérifie les variables VITE_FIREBASE_*.");
    }

    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    profile,
    role: profile?.role ?? null,
    loading,
    isAuthenticated: Boolean(user),
    signIn,
    signUp,
    signOut,
    resetPassword,
    refreshProfile,
  }), [user, profile, loading, signIn, signUp, signOut, resetPassword, refreshProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useFirebaseAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useFirebaseAuth doit être utilisé dans un FirebaseAuthProvider.");
  }

  return context;
}

export function getCurrentFirebaseUser(): User | null {
  return auth?.currentUser ?? null;
}
