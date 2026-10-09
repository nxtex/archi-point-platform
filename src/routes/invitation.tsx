import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BadgeCheck, ImagePlus, KeyRound, ShieldCheck, UserRoundPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } from "firebase/auth";
import { getDoc, serverTimestamp, doc, setDoc } from "firebase/firestore";
import { Logo } from "@/components/brand/Logo";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getFirebaseInvitation, acceptFirebaseInvitation, invitationFromLink, invitationStatus, type FirebaseInvitation } from "@/lib/firebase-invitations";
import { uploadImage } from "@/lib/firebase-storage";
import { requireFirebase } from "@/lib/firebase";

export const Route = createFileRoute("/invitation")({ component: InvitationPage });

function InvitationPage() {
  const [invitation, setInvitation] = useState<FirebaseInvitation | null>(null);
  const [checked, setChecked] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [photo, setPhoto] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [defaultAvatar] = useState(() => {
    const avatars = [
      "/avatars/01-casque.svg", "/avatars/02-compas.svg", "/avatars/03-carte.svg",
      "/avatars/04-equerre.svg", "/avatars/05-crayon.svg", "/avatars/06-lunettes.svg",
      "/avatars/07-brique.svg", "/avatars/08-truelle.svg", "/avatars/09-maison.svg",
      "/avatars/10-temple.svg", "/avatars/11-grue.svg", "/avatars/12-echelle.svg",
      "/avatars/13-niveau.svg", "/avatars/14-metre-ruban.svg", "/avatars/15-gratte-ciel.svg",
      "/avatars/16-plan-roule.svg", "/avatars/17-pioche.svg", "/avatars/18-dome.svg",
      "/avatars/19-escalier.svg", "/avatars/20-rouleau.svg",
    ];
    return avatars[Math.floor(Math.random() * avatars.length)];
  });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token") ?? "";
    if (!token) { setChecked(true); return; }
    const fallback = invitationFromLink(params);
    if (fallback) { setInvitation(fallback); setDisplayName(fallback.employeeName); }
    void getFirebaseInvitation(token).then((found) => { if (!active) return; if (found) { setInvitation(found); setDisplayName(found.employeeName); } }).catch(() => {}).finally(() => { if (active) setChecked(true); });
    return () => { active = false; };
  }, []);

  const status = invitation ? invitationStatus(invitation) : null;
  const usable = status === "en attente" || status === "acceptée";

  function selectPhoto(file: File | undefined) {
    if (!file) return;
    if (!file.type.match(/^image\/(jpeg|png|webp|heic|heif)$/i)) { toast.error("Format non pris en charge", { description: "Utilisez JPG, PNG, WebP ou HEIC." }); return; }
    if (file.size > 8 * 1024 * 1024) { toast.error("Image trop lourde", { description: "8 Mo maximum." }); return; }
    setPhotoFile(file);
    setPhoto(URL.createObjectURL(file));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!invitation || !usable) return;
    if (password.length < 8 || password !== confirm) { toast.error("Le mot de passe doit contenir au moins 8 caractères et correspondre à la confirmation."); return; }
    setBusy(true);
    try {
      const { auth, db } = requireFirebase();
      let credential;
      try {
        credential = await createUserWithEmailAndPassword(auth, invitation.email, password);
      } catch (error) {
        const createCode = error instanceof Error && "code" in error ? String((error as Error & { code?: string }).code) : "";
        if (createCode !== "auth/email-already-in-use") throw error;
        credential = await signInWithEmailAndPassword(auth, invitation.email, password);
      }

      const name = displayName.trim() || invitation.employeeName;
      const existingProfile = await getDoc(doc(db, "users", credential.user.uid));
      if (existingProfile.exists()) {
        throw new Error("Ce compte possède déjà un profil ArchiPoint. Utilisez la page de connexion.");
      }

      let accepted = invitation;
      if (invitationStatus(invitation) === "en attente") {
        accepted = await acceptFirebaseInvitation(invitation.token, credential.user.uid);
      } else if (invitation.acceptedUid && invitation.acceptedUid !== credential.user.uid) {
        throw new Error("Cette invitation a déjà été utilisée par un autre compte.");
      }

      const userRef = doc(db, "users", credential.user.uid);
      await setDoc(userRef, { uid: credential.user.uid, email: accepted.email, displayName: name, photoURL: defaultAvatar, organizationId: accepted.organizationId, employeeId: accepted.employeeId || null, role: accepted.role, invitationId: accepted.token, phone: phone.trim(), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      let photoURL: string | null = defaultAvatar;
      if (photoFile) photoURL = await uploadImage(photoFile, `organizations/${accepted.organizationId}/profiles/${credential.user.uid}`, accepted.organizationId);
      await updateProfile(credential.user, { displayName: name, photoURL });
      if (photoURL) await setDoc(userRef, { photoURL, updatedAt: serverTimestamp() }, { merge: true });
      toast.success("Compte créé", { description: `Bienvenue ${name}.` });
      window.location.href = "/";
    } catch (error) {
      const code = error instanceof Error && "code" in error ? String((error as Error & { code?: string }).code) : "";
      const message = code === "auth/invalid-credential" ? "Le compte existe déjà, mais le mot de passe saisi est incorrect. Utilisez le mot de passe défini lors de la première tentative ou réinitialisez-le." : code === "auth/email-already-in-use" ? "Cette adresse e-mail est déjà utilisée." : code === "auth/weak-password" ? "Le mot de passe choisi est trop faible." : code === "permission-denied" ? "La création du profil a été refusée par Firestore. Vérifiez que l'invitation est valide puis réessayez." : error instanceof Error && error.message ? error.message : "Impossible de créer le compte. Vérifiez le lien d'invitation et réessayez.";
      toast.error(message);
    } finally { setBusy(false); }
  }

  return <main className="flex min-h-screen items-center justify-center bg-background px-4 py-[max(3rem,env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))]"><div className="w-full max-w-lg"><div className="mb-8 flex justify-center"><Logo /></div><div className="surface-panel rule-grid p-7">{!checked ? <div className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" /></div> : !invitation || !usable ? <div className="py-4 text-center"><h1 className="text-display text-2xl">Invitation indisponible</h1><p className="mt-3 text-sm text-muted-foreground">{!invitation ? "Ce lien est invalide ou introuvable." : status === "acceptée" ? "Ce lien a déjà servi à créer un compte." : status === "révoquée" ? "Cette invitation a été révoquée." : "Ce lien a expiré."}</p><Button asChild className="mt-6"><Link to="/login">Aller à la connexion</Link></Button></div> : <><p className="text-[0.66rem] uppercase tracking-[0.24em] text-muted-foreground">Invitation ArchiPoint.</p><h1 className="mt-2 text-display text-2xl">Bienvenue, {invitation.employeeName}</h1><p className="mt-2 text-sm text-muted-foreground">Définissez votre mot de passe et complétez votre profil. Accès : {invitation.role}.</p><div className="mt-5 flex items-center gap-3 rounded-xl border border-border bg-surface p-3"><Avatar className="size-11"><AvatarImage src={photo || defaultAvatar} alt="" /><AvatarFallback>{invitation.employeeName.split(" ").map((p) => p.charAt(0)).join("").slice(0, 2).toUpperCase()}</AvatarFallback></Avatar><div className="min-w-0"><p className="truncate text-sm font-medium">{invitation.email}</p><p className="flex items-center gap-1.5 text-xs text-muted-foreground"><BadgeCheck className="size-3.5 text-primary" /> Invité par admin</p></div></div><form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2"><div className="space-y-2 sm:col-span-2"><Label htmlFor="i-name">Nom affiché</Label><Input id="i-name" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="i-phone">Téléphone</Label><Input id="i-phone" value={phone} onChange={(e) => setPhone(e.target.value)} /></div><div className="space-y-2"><Label>Photo de profil</Label><div className="flex items-center gap-3"><input ref={photoInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" capture="user" className="hidden" onChange={(e) => selectPhoto(e.target.files?.[0])} /><Button type="button" variant="outline" className="min-h-11" onClick={() => photoInputRef.current?.click()}><ImagePlus className="size-4" /> {photoFile ? "Changer la photo" : "Choisir une photo"}</Button>{photoFile && <span className="truncate text-xs text-muted-foreground">{photoFile.name}</span>}</div></div><div className="space-y-2"><Label htmlFor="i-pass">Mot de passe</Label><Input id="i-pass" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="i-confirm">Confirmation</Label><Input id="i-confirm" type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div><Button type="submit" className="w-full sm:col-span-2" disabled={busy}><KeyRound className="size-4" />{busy ? "Création…" : "Créer mon compte"}<ArrowRight className="size-4" /></Button></form><p className="mt-6 flex items-center gap-2 border-t border-border pt-5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5 text-primary" />Mot de passe protégé et géré de manière sécurisée.</p></>}</div><p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground"><UserRoundPlus className="size-3.5" /> Déjà inscrit ? <Link to="/login" className="text-primary underline-offset-4 hover:underline">Se connecter</Link></p></div></main>;
}
