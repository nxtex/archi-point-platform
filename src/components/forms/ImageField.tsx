import { ImagePlus, Link2, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Champ image universel : coller un lien ou choisir un fichier depuis
 * l'appareil (galerie, appareil photo, Fichiers). Le fichier est converti en
 * data URL, ce qui permet de fonctionner sans serveur.
 */
export function ImageField({
  label,
  value,
  onChange,
  preview = "wide",
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  preview?: "wide" | "avatar";
  hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"file" | "url">("file");

  function handleFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choisissez un fichier image");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Image trop lourde", { description: "4 Mo maximum pour rester fluide sur mobile." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result));
    reader.onerror = () => toast.error("Lecture du fichier impossible");
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-2 sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <div className="flex items-center gap-1 rounded-lg border border-border p-1">
          <Button
            type="button"
            size="sm"
            variant={mode === "file" ? "secondary" : "ghost"}
            onClick={() => setMode("file")}
          >
            <ImagePlus className="size-4" /> Appareil
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "url" ? "secondary" : "ghost"}
            onClick={() => setMode("url")}
          >
            <Link2 className="size-4" /> Lien
          </Button>
        </div>
      </div>

      {mode === "url" ? (
        <Input
          value={value.startsWith("data:") ? "" : value}
          placeholder="https://…"
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <Button type="button" variant="outline" className="min-h-11" onClick={() => inputRef.current?.click()}>
            <ImagePlus className="size-4" /> Choisir une photo
          </Button>
          {value && (
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => onChange("")}>
              <Trash2 className="size-4" /> Retirer
            </Button>
          )}
        </div>
      )}

      {value && (
        <img
          src={value}
          alt=""
          className={cn(
            "border border-border object-cover",
            preview === "avatar" ? "size-20 rounded-full" : "aspect-video w-full rounded-xl",
          )}
        />
      )}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
