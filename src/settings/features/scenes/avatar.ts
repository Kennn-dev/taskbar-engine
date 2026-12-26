// Thu ảnh người dùng chọn thành ô vuông nhỏ, để lưu ngay trong dữ liệu cảnh.
const SIZE = 128; // ô 48px, đủ nét ở tỉ lệ 200%

export const AVATAR_TYPES =
  "image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp";

/** Phần vuông ở giữa ảnh `w`×`h`. */
export function middleSquare(w: number, h: number) {
  const side = Math.min(w, h);
  return { x: (w - side) / 2, y: (h - side) / 2, side };
}

/** Trả `data:` URL. Không đọc được ảnh thì ném lỗi. */
export async function toAvatar(file: Blob): Promise<string> {
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("no canvas");
    const { x, y, side } = middleSquare(image.width, image.height);
    pen.imageSmoothingQuality = "high";
    pen.drawImage(image, x, y, side, side, 0, 0, SIZE, SIZE);
    return canvas.toDataURL("image/webp", 0.9);
  } finally {
    image.close();
  }
}
