"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Trash2, Upload } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB raw input before client resize
const TARGET_SIZE = 256;

async function resizeImageToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = TARGET_SIZE;
    canvas.height = TARGET_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");

    // Center-crop to square
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);

    let dataUrl = canvas.toDataURL("image/webp", 0.84);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.84);
    }
    if (dataUrl.length > 260_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.65);
    }
    return dataUrl;
  } finally {
    bitmap.close();
  }
}

export function AvatarUploader({
  name,
  initialAvatarUrl,
}: {
  name: string;
  initialAvatarUrl: string | null;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setMessage(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setError("Please select a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("Image must be smaller than 5 MB.");
      return;
    }

    setBusy(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      const res = await fetch("/api/settings/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl }),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        avatarUrl?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not upload avatar.");
        return;
      }
      setAvatarUrl(data.avatarUrl ?? dataUrl);
      setMessage("Profile photo updated.");
      router.refresh();
    } catch {
      setError("Could not process or upload image. Try a different file.");
    } finally {
      setBusy(false);
    }
  }

  async function onRemove() {
    if (!avatarUrl) return;
    const ok = await confirm({
      title: "Remove profile photo?",
      description: "Your profile will switch back to your initials avatar.",
      confirmLabel: "Remove photo",
      variant: "danger",
    });
    if (!ok) return;

    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/settings/avatar", {
        method: "DELETE",
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Could not remove photo.");
        return;
      }
      setAvatarUrl(null);
      setMessage("Profile photo removed.");
      router.refresh();
    } catch {
      setError("Network error while removing photo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="relative w-fit">
        <UserAvatar name={name} src={avatarUrl} size="xl" />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          aria-label="Upload profile photo"
          className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface bg-accent text-white shadow-md transition-transform hover:scale-105 hover:bg-accent-hover disabled:opacity-50"
        >
          <Camera className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <p className="text-[14px] font-semibold text-ink">Profile photo</p>
          <p className="text-[12.5px] text-muted">
            JPG, PNG, or WebP up to 5 MB. Automatically cropped to a square avatar.
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={onPick}
          className="hidden"
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            {busy ? "Saving…" : avatarUrl ? "Change photo" : "Upload photo"}
          </Button>
          {avatarUrl ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              className="text-danger hover:bg-danger-bg hover:text-danger"
              onClick={() => void onRemove()}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </Button>
          ) : null}
        </div>

        {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
        {message ? <p className="text-xs text-success">{message}</p> : null}
      </div>
    </div>
  );
}
