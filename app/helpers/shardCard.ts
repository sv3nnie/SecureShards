import QRCode from "qrcode";
import { ShardError, shardInfo } from "./secureshards.js";

// Prefer high redundancy. Both QR formats use the same encoding and quiet zone.
export function qrOptions(shard: string) {
  for (const errorCorrectionLevel of ["H", "Q", "M", "L"] as const) {
    try {
      const { modules } = QRCode.create(shard, { errorCorrectionLevel });
      return {
        errorCorrectionLevel,
        margin: 4,
        width: (modules.size + 8) * Math.floor(1400 / (modules.size + 8)),
      };
    } catch {
      /* Try the next capacity. */
    }
  }
  throw new ShardError("This secret is too large for a QR code. Select TXT only to export it.");
}

export async function createShardPng(shard: string) {
  const { index, total, required, setId } = shardInfo(shard);
  const qr = await QRCode.toCanvas(shard, qrOptions(shard));
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = canvas.width + 516;
  const { width, height } = canvas;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to draw the recovery card.");
  const ink = "#123f34";
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, width, 348);
  ctx.strokeStyle = "#9fdfb8";
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= 52; i++) {
    const t = i / 52;
    ctx.beginPath();
    ctx.moveTo(736, 174);
    ctx.bezierCurveTo(858, -164 + 676 * t, 969, 500 - 650 * t, 1100, 174);
    ctx.bezierCurveTo(1230, -151 + 650 * t, 1340, 520 - 700 * t, 1452, 174);
    ctx.stroke();
  }
  ctx.fillStyle = "#f1faee";
  ctx.font = "bold 50px sans-serif";
  ctx.fillText("SecureShards", 78, 98);
  ctx.font = "bold 94px sans-serif";
  const title = `Shard ${String(index).padStart(2, "0")}`;
  ctx.fillText(title, 74, 250);
  const end = 74 + ctx.measureText(title).width;
  ctx.font = "52px sans-serif";
  ctx.fillText(`of ${String(total).padStart(2, "0")}`, end + 25, 250);
  const offset = Math.floor((width - qr.width) / 2);
  ctx.drawImage(qr, offset, 348 + offset);
  ctx.fillStyle = "#e2f0e5";
  ctx.fillRect(0, height - 168, width, 168);
  ctx.fillStyle = ink;
  ctx.font = "bold 43px sans-serif";
  ctx.fillText(`${required} of ${total} ${total === 1 ? "shard" : "shards"} + password`, 76, height - 69);
  ctx.textAlign = "right";
  ctx.font = "40px monospace";
  ctx.fillText(`SET  ${setId}`, width - 76, height - 70);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG export failed."))), "image/png"),
  );
}
