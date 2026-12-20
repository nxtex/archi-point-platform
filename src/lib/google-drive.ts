import { GoogleAuthProvider, getRedirectResult, linkWithPopup, linkWithRedirect, onAuthStateChanged, reauthenticateWithPopup, reauthenticateWithRedirect, unlink } from "firebase/auth";
import { requireFirebase } from "@/lib/firebase";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";
const DRIVE_SESSION_KEY = "archipoint:google-drive:pending-connection";

/** Transmet le jeton OAuth entre Paramètres et Documents dans l'onglet courant uniquement. */
export function savePersonalDriveConnection(connection: { email: string; accessToken: string }): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(DRIVE_SESSION_KEY, JSON.stringify({ ...connection, savedAt: Date.now() }));
}

/** Récupère puis efface immédiatement le jeton temporaire partagé entre les pages. */
export function takePersonalDriveConnection(): { email: string; accessToken: string } | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(DRIVE_SESSION_KEY);
  window.sessionStorage.removeItem(DRIVE_SESSION_KEY);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as { email?: string; accessToken?: string; savedAt?: number };
    if (!value.accessToken || !value.savedAt || Date.now() - value.savedAt > 55 * 60 * 1000) return null;
    return { email: value.email ?? "", accessToken: value.accessToken };
  } catch { return null; }
}

export interface PersonalDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

/** Compatibilité avec les écrans de paramètres existants. */
export function hasPersonalDriveConnection(): boolean {
  return !!requireFirebase().auth.currentUser?.providerData.some((provider) => provider.providerId === "google.com");
}

export function subscribeToPersonalDriveAccount(callback: (account: { email: string } | null) => void): () => void {
  const { auth } = requireFirebase();
  return onAuthStateChanged(auth, (user) => {
    const google = user?.providerData.find((provider) => provider.providerId === "google.com");
    callback(google ? { email: google.email ?? "" } : null);
  });
}

/** Obtains a short-lived access token for the signed-in user's own Drive. */
export async function connectPersonalDrive(): Promise<{ email: string; accessToken: string }> {
  const { auth } = requireFirebase();
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error("Connectez-vous à ArchiPoint avant de relier Google Drive.");

  const provider = new GoogleAuthProvider();
  provider.addScope(DRIVE_SCOPE);
  provider.setCustomParameters({ prompt: "consent", access_type: "offline" });
  const linked = currentUser.providerData.some((item) => item.providerId === "google.com");
  try {
    const result = linked
      ? await reauthenticateWithPopup(currentUser, provider)
      : await linkWithPopup(currentUser, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Google n'a pas fourni de jeton Drive. Vérifiez le consentement au partage de fichiers.");
    }
    return {
      email: result.user.providerData.find((item) => item.providerId === "google.com")?.email ?? result.user.email ?? "",
      accessToken: credential.accessToken,
    };
  } catch (error) {
    // Certains navigateurs bloquent les popups même lorsque l'action vient d'un clic.
    // La redirection utilise le même consentement Google et reprend au retour sur /documents.
    const code = error instanceof Error && "code" in error ? String((error as { code?: string }).code) : "";
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      if (linked) await reauthenticateWithRedirect(currentUser, provider);
      else await linkWithRedirect(currentUser, provider);
      throw new Error("Redirection vers Google en cours. Vous reviendrez automatiquement dans ArchiPoint.");
    }
    const messages: Record<string, string> = {
      "auth/popup-closed-by-user": "La fenêtre Google a été fermée avant la fin de l'autorisation. Recommencez et validez les autorisations.",
      "auth/cancelled-popup-request": "Une autre fenêtre Google est déjà ouverte. Fermez-la puis réessayez.",
      "auth/unauthorized-domain": "Ce domaine n'est pas autorisé dans Firebase Authentication. Ajoutez le domaine actuel dans Authorized domains.",
      "auth/operation-not-allowed": "Le fournisseur Google n'est pas activé dans Firebase Authentication.",
      "auth/credential-already-in-use": "Ce compte Google est déjà associé à un autre compte Firebase.",
      "auth/account-exists-with-different-credential": "Cette adresse Google correspond déjà à un autre compte ArchiPoint."
    };
    if (messages[code]) throw new Error(messages[code]);
    throw error;
  }
}

/** Récupère le résultat OAuth après le retour de Google sur l'application. */
export async function completePersonalDriveRedirect(): Promise<{ email: string; accessToken: string } | null> {
  const { auth } = requireFirebase();
  const result = await getRedirectResult(auth);
  if (!result) return null;
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error("Google n'a pas fourni de jeton Drive. Vérifiez le consentement au partage de fichiers.");
  }
  return {
    email: result.user.providerData.find((item) => item.providerId === "google.com")?.email ?? result.user.email ?? "",
    accessToken: credential.accessToken,
  };
}

export async function listPersonalDriveFiles(accessToken: string): Promise<PersonalDriveFile[]> {
  const params = new URLSearchParams({
    q: "trashed = false",
    orderBy: "modifiedTime desc",
    pageSize: "100",
    fields: "nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink)",
  });
  const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json() as { error?: { message?: string; errors?: Array<{ reason?: string }> } };
      detail = body.error?.message ?? body.error?.errors?.[0]?.reason ?? "";
    } catch { /* réponse Google non JSON */ }
    if (response.status === 401) {
      throw new Error("Le jeton Google Drive a expiré. Cliquez sur « Autoriser et charger Drive » pour renouveler l'accès.");
    }
    if (response.status === 403) {
      throw new Error(detail
        ? "Google refuse l'accès à Drive : " + detail + ". Vérifiez que l'API Google Drive est activée et que l'autorisation complète Google Drive est accordée."
        : "Google refuse l'accès à Drive (403). Vérifiez l'activation de Google Drive API et le consentement à l'accès complet.");
    }
    throw new Error(detail ? "Google Drive (" + response.status + ") : " + detail : "Impossible de charger Google Drive (HTTP " + response.status + ").");
  }
  const payload = (await response.json()) as { files?: PersonalDriveFile[] };
  return payload.files ?? [];
}

export async function disconnectPersonalDrive(): Promise<void> {
  const { auth } = requireFirebase();
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error("Aucune session ArchiPoint active.");
  const googleProvider = currentUser.providerData.find((provider) => provider.providerId === "google.com");
  if (!googleProvider) return;
  if (currentUser.providerData.length <= 1) {
    throw new Error("Ajoutez d'abord une autre méthode de connexion à ArchiPoint avant de retirer Google.");
  }
  if (typeof window !== "undefined") window.sessionStorage.removeItem(DRIVE_SESSION_KEY);
  await unlink(currentUser, "google.com");
}
