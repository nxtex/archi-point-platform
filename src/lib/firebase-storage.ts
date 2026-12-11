import { deleteObject, getBlob, getDownloadURL, ref, uploadBytes } from "firebase/storage";

import { firebaseConfigured, requireFirebase } from "@/lib/firebase";
import { readSession } from "@/lib/auth";

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const MAX_DOCUMENT_SIZE = 20 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);
const DOCUMENT_TYPES = new Set([
  "application/pdf",
  ...ALLOWED_TYPES,
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
]);

/** Certains navigateurs n'indiquent pas le type MIME (HEIC/HEIF, Office) : on le déduit de l'extension. */
const EXTENSION_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
};

export function fileContentType(file: File): string {
  const declared = file.type.toLowerCase().trim();
  if (declared) return declared;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSION_TYPES[extension] ?? "";
}

function safeFileName(name: string) {
  const base = name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-");
  return base.slice(-100) || "image";
}

export function validateImage(file: File) {
  if (!ALLOWED_TYPES.has(fileContentType(file))) throw new Error("Format non pris en charge. Utilisez JPG, PNG, WebP ou HEIC.");
  if (file.size > MAX_IMAGE_SIZE) throw new Error("Image trop lourde. La taille maximale est de 8 Mo.");
}

export function validateDocument(file: File) {
  if (!DOCUMENT_TYPES.has(fileContentType(file))) throw new Error("Format non pris en charge. Utilisez PDF, image, Word, Excel, PowerPoint, TXT ou CSV.");
  if (file.size > MAX_DOCUMENT_SIZE) throw new Error("Fichier trop lourd. La taille maximale est de 20 Mo.");
}

export async function uploadImage(file: File, path = "", organizationId?: string): Promise<string> {
  validateImage(file);
  if (!firebaseConfigured) throw new Error("Firebase Storage n'est pas configuré sur cet environnement.");
  const session = readSession();
  const orgId = organizationId?.trim() || session?.organizationId;
  if (!orgId) throw new Error("Aucune organisation active pour enregistrer cette image.");
  const uploaderId = session?.uid;
  if (!uploaderId) throw new Error("Vous devez être connecté pour envoyer une photo.");
  const basePath = path || `organizations/${orgId}/uploads/${uploaderId}`;
  if (!basePath.startsWith(`organizations/${orgId}/`)) throw new Error("Chemin Storage non autorisé.");
  const storage = requireFirebase().storage;
  const objectRef = ref(storage, `${basePath}/${crypto.randomUUID()}-${safeFileName(file.name)}`);
  await uploadBytes(objectRef, file, { contentType: fileContentType(file), cacheControl: "public,max-age=31536000,immutable", customMetadata: { organizationId: orgId, uploaderId } });
  return getDownloadURL(objectRef);
}

export interface UploadedDocument {
  storagePath: string;
  downloadUrl: string;
  mime: string;
}

/** Envoie un document dans organizations/{org}/documents/{documentId}/{fichier}. */
export async function uploadDocumentFile(file: File, documentId: string, organizationId?: string): Promise<UploadedDocument> {
  validateDocument(file);
  if (!firebaseConfigured) throw new Error("Firebase Storage n'est pas configuré sur cet environnement.");
  const session = readSession();
  const orgId = organizationId?.trim() || session?.organizationId;
  if (!orgId) throw new Error("Aucune organisation active pour enregistrer ce document.");
  const uploaderId = session?.uid;
  if (!uploaderId) throw new Error("Vous devez être connecté pour envoyer un document.");
  const mime = fileContentType(file);
  const storagePath = `organizations/${orgId}/documents/${documentId}/${safeFileName(file.name)}`;
  const objectRef = ref(requireFirebase().storage, storagePath);
  await uploadBytes(objectRef, file, { contentType: mime, customMetadata: { organizationId: orgId, uploaderId } });
  return { storagePath, downloadUrl: await getDownloadURL(objectRef), mime };
}

/**
 * Lien de téléchargement obtenu à la demande, soumis aux règles Storage.
 * Contrat / justificatif : on télécharge le contenu avec getBlob (authentifié, règles appliquées)
 * et on renvoie une URL locale, car un lien à jeton de getDownloadURL contournerait les règles
 * (nécessite le CORS du bucket : voir cors.json). Autres catégories : lien classique.
 */
export async function getDocumentUrl(storagePath: string, confidential = false): Promise<string> {
  if (!firebaseConfigured || !storagePath.startsWith("organizations/")) throw new Error("Fichier indisponible.");
  const objectRef = ref(requireFirebase().storage, storagePath);
  if (!confidential) return getDownloadURL(objectRef);
  return URL.createObjectURL(await getBlob(objectRef));
}

function isObjectNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "storage/object-not-found";
}

/** Supprime un fichier par son chemin Storage. Un fichier déjà supprimé n'est pas une erreur. */
export async function deleteStorageObject(storagePath: string) {
  if (!firebaseConfigured || !storagePath.startsWith("organizations/")) return;
  try {
    await deleteObject(ref(requireFirebase().storage, storagePath));
  } catch (error) {
    if (isObjectNotFound(error)) return;
    throw error;
  }
}

export async function deleteImageByUrl(url: string) {
  if (!firebaseConfigured || !url.includes("firebasestorage.googleapis.com")) return;
  try {
    await deleteObject(ref(requireFirebase().storage, url));
  } catch (error) {
    if (isObjectNotFound(error)) return;
    console.error("ArchiPoint Storage: suppression de l'image impossible.", error);
  }
}
