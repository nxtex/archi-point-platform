import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";

import { firebaseConfigured, requireFirebase } from "@/lib/firebase";
import { readSession } from "@/lib/auth";

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

function safeFileName(name: string) {
  const base = name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-");
  return base.slice(-100) || "image";
}

export function validateImage(file: File) {
  if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
    throw new Error("Format non pris en charge. Utilisez JPG, PNG, WebP ou HEIC.");
  }
  if (file.size > MAX_IMAGE_SIZE) {
    throw new Error("Image trop lourde. La taille maximale est de 8 Mo.");
  }
}

export async function uploadImage(file: File, path: string, organizationId?: string): Promise<string> {
  validateImage(file);
  if (!firebaseConfigured) throw new Error("Firebase Storage n'est pas configuré sur cet environnement.");
  const orgId = organizationId?.trim() || readSession()?.organizationId;
  if (!orgId) throw new Error("Aucune organisation active pour enregistrer cette image.");
  if (!path.startsWith(`organizations/${orgId}/`)) throw new Error("Chemin Storage non autorisé.");

  const storage = requireFirebase().storage;
  const objectPath = `${path}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const objectRef = ref(storage, objectPath);
  await uploadBytes(objectRef, file, {
    contentType: file.type,
    cacheControl: "public,max-age=31536000,immutable",
    customMetadata: { organizationId: orgId },
  });
  return getDownloadURL(objectRef);
}

export async function deleteImageByUrl(url: string) {
  if (!firebaseConfigured || !url.includes("firebasestorage.googleapis.com")) return;
  try {
    await deleteObject(ref(requireFirebase().storage, url));
  } catch {
    // Ignore already-deleted objects and external URLs.
  }
}
