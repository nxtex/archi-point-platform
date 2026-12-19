import { GoogleAuthProvider, getRedirectResult, linkWithPopup, linkWithRedirect, reauthenticateWithPopup, reauthenticateWithRedirect, unlink } from "firebase/auth";
import { requireFirebase } from "@/lib/firebase";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";

export interface PersonalDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export function hasPersonalDriveConnection(): boolean {
  return !!requireFirebase().auth.currentUser?.providerData.some((provider) => provider.providerId === "google.com");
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
    if (error instanceof Error && "code" in error && (error as { code?: string }).code === "auth/popup-blocked") {
      if (linked) await reauthenticateWithRedirect(currentUser, provider);
      else await linkWithRedirect(currentUser, provider);
      throw new Error("Redirection vers Google en cours…");
    }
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
    pageSize: "50",
    fields: "files(id,name,mimeType,size,modifiedTime,webViewLink)",
  });
  const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error("L'accès Google Drive a expiré ou a été refusé. Reconnectez votre Drive.");
    }
    throw new Error("Impossible de charger les fichiers Google Drive.");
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
  await unlink(currentUser, "google.com");
}
