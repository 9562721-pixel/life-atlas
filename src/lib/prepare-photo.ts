const DISPLAY_EDGE = 1600;
const ORIGINAL_EDGE = 2400;
const ORIGINAL_MAX_BYTES = 3.5 * 1024 * 1024;

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("无法读取这张照片"));
    image.src = source;
  });
}

function toJpeg(image: HTMLImageElement, maxEdge: number, quality: number) {
  const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return "";
  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("无法读取这张照片"));
    reader.readAsDataURL(file);
  });
}

export async function preparePhoto(file: File) {
  const dataUrl = await readFile(file);
  const image = await loadImage(dataUrl);
  const display = toJpeg(image, DISPLAY_EDGE, 0.74) || dataUrl;
  const original =
    file.size <= ORIGINAL_MAX_BYTES
      ? dataUrl
      : toJpeg(image, ORIGINAL_EDGE, 0.9) || dataUrl;
  return { original, display };
}