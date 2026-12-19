import { GoogleAuthProvider, linkWithPopup, unlink } from "firebase/auth";
import { requireFirebase } from "@/lib/firebase";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";

export function hasPersonalDriveConnection(): boolean {
  return !!requireFirebase().auth.currentUser?.providerData.some((provider) => provider.providerId === "google.com");
}

/**
 * Links the user's own Google account to their existing ArchiPoint identity.
 * The Drive read-only scope is requested at consent time. No Google token is
 * persisted by ArchiPoint; Firebase Auth manages the linked identity.
 */
export async function connectPersonalDrive(): Promise<{ email: string; accessToken: string | null }> {
  const { auth } = requireFirebase();
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error("Connectez-vous à ArchiPoint avant de relier Google Drive.");
  if (currentUser.providerData.some((provider) => provider.providerId === "google.com")) {
    throw new Error("Un compte Google est déjà associé à ce compte ArchiPoint.");
  }
  const provider = new GoogleAuthProvider();
  provider.addScope(DRIVE_SCOPE);
  provider.setCustomParameters({ prompt: "consent", access_type: "offline" });
  const result = await linkWithPopup(currentUser, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  return { email: result.user.providerData.find((item) => item.providerId === "google.com")?.email ?? result.user.email ?? "", accessToken: credential?.accessToken ?? null };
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
