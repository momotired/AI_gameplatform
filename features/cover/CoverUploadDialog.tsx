"use client";

import { ImageUp, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { ChangeEvent, useMemo, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Button } from "@/components/Button";
import { COVER_MIN_HEIGHT, COVER_MIN_WIDTH, COVER_RATIO, createCroppedCover } from "@/features/cover/cover-client-utils";

type CoverUploadDialogProps = {
  gameId: string;
  currentCoverUrl?: string | null;
  onUploaded?: (coverUrl: string) => void;
  compact?: boolean;
};

export function CoverUploadDialog({ gameId, currentCoverUrl, onUploaded, compact = false }: CoverUploadDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  const imageUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0] ?? null;
    setError("");
    if (!nextFile) {
      setFile(null);
      return;
    }
    if (!nextFile.type.startsWith("image/")) {
      setError("Cover file must be an image.");
      return;
    }
    if (nextFile.size > 5 * 1024 * 1024) {
      setError("Cover image must be 5MB or smaller.");
      return;
    }
    setFile(nextFile);
    setZoom(1);
    setCrop({ x: 0, y: 0 });
  }

  async function uploadCover() {
    if (!file || !croppedAreaPixels) {
      setError("Please choose and crop a cover image.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const blob = await createCroppedCover(file, croppedAreaPixels);
      const formData = new FormData();
      formData.append("cover", blob, "cover.webp");
      const response = await fetch(`/api/games/${gameId}/cover`, {
        method: "POST",
        body: formData,
      });
      const data = (await response.json()) as { game?: { coverUrl: string | null }; error?: string };
      if (!response.ok || !data.game?.coverUrl) {
        setError(data.error ?? "Failed to upload cover.");
        return;
      }
      onUploaded?.(data.game.coverUrl);
      setOpen(false);
      setFile(null);
      router.refresh();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Failed to upload cover.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <Button type="button" variant={currentCoverUrl ? "secondary" : "primary"} onClick={() => setOpen(true)}>
        <ImageUp size={16} />
        {compact ? (currentCoverUrl ? "Change" : "Upload") : currentCoverUrl ? "Change cover" : "Upload cover"}
      </Button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-3xl rounded-lg bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-950">Game cover</h2>
                <p className="mt-1 text-sm text-slate-600">Crop to 16:9. Minimum crop size is {COVER_MIN_WIDTH}x{COVER_MIN_HEIGHT}.</p>
                <p className="mt-1 text-xs font-semibold text-cyan-700">A clear cover makes the game card easier to recognize on Home.</p>
              </div>
              <button type="button" className="rounded-md p-2 text-slate-500 hover:bg-slate-100" onClick={() => setOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <input type="file" accept="image/*" onChange={handleFile} className="block w-full text-sm text-slate-700" />
              {error ? <div className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}
              {imageUrl ? (
                <>
                  <div className="relative h-[360px] overflow-hidden rounded-lg bg-slate-950">
                    <Cropper
                      image={imageUrl}
                      crop={crop}
                      zoom={zoom}
                      aspect={COVER_RATIO}
                      onCropChange={setCrop}
                      onZoomChange={setZoom}
                      onCropComplete={(_area, areaPixels) => setCroppedAreaPixels(areaPixels)}
                    />
                  </div>
                  <label className="block text-sm font-semibold text-slate-700">
                    Zoom
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.05}
                      value={zoom}
                      onChange={(event) => setZoom(Number(event.target.value))}
                      className="mt-2 w-full"
                    />
                  </label>
                </>
              ) : (
                <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">
                  Choose an image to start cropping.
                </div>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button type="button" onClick={uploadCover} disabled={!file || uploading}>
                  {uploading ? <Loader2 size={16} className="animate-spin" /> : <ImageUp size={16} />}
                  Confirm and upload
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
