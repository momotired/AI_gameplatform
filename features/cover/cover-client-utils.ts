import type { Area } from "react-easy-crop";

export const COVER_RATIO = 16 / 9;
export const COVER_MIN_WIDTH = 800;
export const COVER_MIN_HEIGHT = 450;
export const COVER_OUTPUT_WIDTH = 1280;
export const COVER_OUTPUT_HEIGHT = 720;

export async function createCroppedCover(file: File, crop: Area) {
  const image = await loadImage(URL.createObjectURL(file));
  if (crop.width < COVER_MIN_WIDTH || crop.height < COVER_MIN_HEIGHT) {
    throw new Error("Cover image is too small. Please upload an image at least 800x450.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = COVER_OUTPUT_WIDTH;
  canvas.height = COVER_OUTPUT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas is not available.");
  }

  ctx.drawImage(
    image,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    COVER_OUTPUT_WIDTH,
    COVER_OUTPUT_HEIGHT,
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Failed to create cover image."));
      }
    }, "image/webp", 0.8);
  });
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Failed to load image."));
    image.src = src;
  });
}
