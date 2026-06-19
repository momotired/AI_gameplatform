import sharp from "sharp";

export const COVER_ASPECT_RATIO = 16 / 9;
export const COVER_MIN_WIDTH = 800;
export const COVER_MIN_HEIGHT = 450;
export const COVER_OUTPUT_WIDTH = 1280;
export const COVER_OUTPUT_HEIGHT = 720;
export const COVER_MAX_BYTES = 5 * 1024 * 1024;

export type ProcessedCover = {
  content: Buffer;
  contentType: "image/webp";
  width: number;
  height: number;
};

export async function processCoverImage(input: Buffer): Promise<ProcessedCover> {
  const image = sharp(input, { failOn: "error" });
  const metadata = await image.metadata();

  if (!metadata.width || !metadata.height) {
    throw new Error("Invalid image file.");
  }
  if (metadata.width < COVER_MIN_WIDTH || metadata.height < COVER_MIN_HEIGHT) {
    throw new Error("Cover image is too small. Please upload an image at least 800x450.");
  }

  const content = await image
    .rotate()
    .resize(COVER_OUTPUT_WIDTH, COVER_OUTPUT_HEIGHT, {
      fit: "cover",
      position: "centre",
    })
    .webp({ quality: 80 })
    .toBuffer();

  return {
    content,
    contentType: "image/webp",
    width: COVER_OUTPUT_WIDTH,
    height: COVER_OUTPUT_HEIGHT,
  };
}

export function assertCoverUpload(file: File) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Cover file must be an image.");
  }
  if (file.size > COVER_MAX_BYTES) {
    throw new Error("Cover image must be 5MB or smaller.");
  }
}
