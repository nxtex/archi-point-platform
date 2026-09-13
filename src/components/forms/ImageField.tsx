import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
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

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const orgId = organizationId ?? readSession()?.organizationId;
      const path = storagePath ?? (orgId ? `organizations/${orgId}/images` : "");
      const url = await uploadImage(file, path, organizationId ?? undefined);
      onChange(url);
      toast.success("Photo enregistrée", { description: "La photo est maintenant stockée dans Firebase." });
    } catch (error) {
      toast.error("Envoi de la photo impossible", { description: error instanceof Error ? error.message : "Réessayez." });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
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
    </div>
  );
}
