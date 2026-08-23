const PRINT_RATIO = 3 / 2;
const MAX_EDGE = 1400;

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("无法读取这张照片"));
    image.src = source;
  });
}

function clamp(value: number) {
  return Math.max(0, Math.min(255, value));
}

function cropWindow(width: number, height: number) {
  const insetX = width * 0.11;
  const insetY = height * 0.08;
  let sw = width - insetX * 2;
  let sh = height - insetY * 2;
  if (sw / sh > PRINT_RATIO) sw = sh * PRINT_RATIO;
  else sh = sw / PRINT_RATIO;
  const sx = (width - sw) / 2;
  const sy = Math.max(0, (height - sh) / 2 - height * 0.045);
  return { sx, sy, sw, sh };
}

function grade(context: CanvasRenderingContext2D, width: number, height: number) {
  const frame = context.getImageData(0, 0, width, height);
  const pixels = frame.data;
  for (let index = 0; index < pixels.length; index += 4) {
    let red = pixels[index];
    let green = pixels[index + 1];
    let blue = pixels[index + 2];
    red = red * 0.76 + 246 * 0.24;
    green = green * 0.76 + 241 * 0.24;
    blue = blue * 0.76 + 230 * 0.24;
    red += 9;
    blue -= 7;
    red = 192 + (red - 192) * 0.7;
    green = 188 + (green - 188) * 0.7;
    blue = 178 + (blue - 178) * 0.7;
    pixels[index] = clamp(red);
    pixels[index + 1] = clamp(green);
    pixels[index + 2] = clamp(blue);
  }
  context.putImageData(frame, 0, 0);
}

export async function rinkoReshoot(source: string) {
  const image = await loadImage(source);
  const crop = cropWindow(image.naturalWidth, image.naturalHeight);
  const scale = Math.min(1, MAX_EDGE / Math.max(crop.sw, crop.sh));
  const width = Math.round(crop.sw * scale);
  const height = Math.round(crop.sh * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return source;
  context.drawImage(image, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, width, height);
  grade(context, width, height);
  return canvas.toDataURL("image/jpeg", 0.86);
}
