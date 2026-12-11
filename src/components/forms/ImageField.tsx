import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { uploadImage } from "@/lib/firebase-storage";
import { readSession } from "@/lib/auth";

export function ImageField({ label, value, onChange, preview = "wide", hint, storagePath, organizationId }: {
  label: string; value: string; onChange: (value: string) => void; preview?: "wide" | "avatar"; hint?: string;
  storagePath?: string; organizationId?: string | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(50);
  const [offsetY, setOffsetY] = useState(50);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setPendingFile(file);
    setZoom(1); setOffsetX(50); setOffsetY(50);
  }

  async function saveCrop() {
    if (!pendingFile) return;
    setUploading(true);
    try {
      const bitmap = await createImageBitmap(pendingFile);
      const side = Math.min(bitmap.width, bitmap.height) / zoom;
      const sx = (bitmap.width - side) * (offsetX / 100);
      const sy = (bitmap.height - side) * (offsetY / 100);
      const canvas = document.createElement("canvas");
      canvas.width = 512; canvas.height = 512;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Recadrage indisponible sur cet appareil.");
      context.drawImage(bitmap, sx, sy, side, side, 0, 0, 512, 512);
      bitmap.close();
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Export de la photo impossible.")), "image/jpeg", 0.9));
      const croppedFile = new File([blob], "archipoint-avatar.jpg", { type: "image/jpeg" });
      const orgId = organizationId ?? readSession()?.organizationId;
      const path = storagePath ?? (orgId ? `organizations/${orgId}/images` : "");
      const url = await uploadImage(croppedFile, path, organizationId ?? undefined);
      onChange(url);
      toast.success("Photo enregistrée", { description: "La photo est maintenant stockée dans Firebase." });
    } catch (error) {
      toast.error("Envoi de la photo impossible", { description: error instanceof Error ? error.message : "Réessayez." });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
      setPendingFile(null);
    }
  }

  return (
    <div className="space-y-2 sm:col-span-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex flex-wrap gap-2">
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" onChange={(e) => void handleFile(e.target.files?.[0])} />
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void handleFile(e.target.files?.[0])} />
        <Button type="button" variant="outline" className="min-h-11" disabled={uploading} onClick={() => inputRef.current?.click()}>
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
          {uploading ? "Envoi…" : "Choisir une photo"}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={uploading} onClick={() => cameraRef.current?.click()}>
          <Camera className="size-4" /> Prendre une photo
        </Button>
        {value && <Button type="button" variant="ghost" className="min-h-11" disabled={uploading} onClick={() => onChange("")}><Trash2 className="size-4" /> Retirer</Button>}
      </div>
      {value && <img src={value} alt="" className={cn("border border-border object-cover", preview === "avatar" ? "size-20 rounded-full" : "aspect-video w-full rounded-xl")} />}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <Dialog open={!!pendingFile} onOpenChange={(open) => { if (!open && !uploading) setPendingFile(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Recadrer la photo</DialogTitle><DialogDescription>Déplacez le cadrage et ajustez le zoom. La photo sera enregistrée en carré sans être étirée.</DialogDescription></DialogHeader>
          {pendingFile && <div className="mx-auto size-64 overflow-hidden rounded-full border border-border bg-muted"><img src={URL.createObjectURL(pendingFile)} alt="Aperçu du recadrage" className="size-full object-cover" style={{ objectPosition: `${offsetX}% ${offsetY}%`, transform: `scale(${zoom})` }} /></div>}
          <div className="space-y-3"><label className="block text-xs">Zoom <input type="range" min="1" max="3" step="0.05" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full" /></label><label className="block text-xs">Horizontal <input type="range" min="0" max="100" value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} className="w-full" /></label><label className="block text-xs">Vertical <input type="range" min="0" max="100" value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} className="w-full" /></label></div>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setPendingFile(null)} disabled={uploading}>Annuler</Button><Button type="button" onClick={() => void saveCrop()} disabled={uploading}>{uploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />} {uploading ? "Enregistrement…" : "Valider le recadrage"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
