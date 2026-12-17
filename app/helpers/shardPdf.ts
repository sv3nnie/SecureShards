import { jsPDF } from "jspdf";
import QRCode from "qrcode";

// Identify matching sheets across repeat exports without printing the user's label.
export async function getSetId(firstEncryptedShard: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(firstEncryptedShard));
  return Array.from(new Uint8Array(digest, 0, 6), (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()
    .match(/.{4}/g)!
    .join("-");
}

type Sheet = {
  shard: string;
  index: number;
  total: number;
  required: number;
  setId: string;
  recoveryUrl: string;
};

export async function createShardPdfBlob({ shard, index, total, required, setId, recoveryUrl }: Sheet) {
  const pdf = new jsPDF({ format: "a4", unit: "pt", compress: true });
  const width = pdf.internal.pageSize.getWidth();
  const left = 42;
  const right = width - left;
  const middle = width / 2;
  const ink = "#162e25";
  const green = "#105841";
  const muted = "#4c6359";
  const number = (n: number) => String(n).padStart(2, "0");
  pdf.setProperties({ title: `SecureShards · Shard ${index} of ${total}`, creator: "SecureShards" });

  function type(size: number, color = ink, bold = false, font = "helvetica") {
    return pdf
      .setFont(font, bold ? "bold" : "normal")
      .setFontSize(size)
      .setTextColor(color);
  }
  function rule(y: number) {
    pdf.setDrawColor("#c1d1c7").setLineWidth(0.7).line(left, y, right, y);
  }

  // Draw the mark and security engraving as vector paths for print.
  pdf.setFillColor(green);
  for (const [x, y] of [
    [8, 0],
    [4, 7],
    [0, 14],
  ]) {
    pdf.lines(
      [
        [15, 0],
        [-4, 5.5],
        [-15, 0],
        [4, -5.5],
      ],
      left + x + 4,
      42 + y,
      [1, 1],
      "F",
      true,
    );
  }
  type(16, ink, true).text("SecureShards", left + 34, 57);
  type(13, muted).text("Recovery sheet", right, 57, { align: "right" });

  pdf.setFillColor("#e2f0e5").roundedRect(left, 87, right - left, 137, 9, 9, "F");
  pdf.setDrawColor("#277458").setLineWidth(0.55);
  for (let i = 0; i <= 52; i++) {
    const t = i / 52;
    pdf
      .moveTo(276, 157)
      .curveTo(321, 23 + 274 * t, 359, 273 - 225 * t, 409, 158)
      .curveTo(457, 48 + 225 * t, 510, 301 - 291 * t, right - 15, 158)
      .stroke();
  }
  type(11, green, true, "courier").text("SHARD", left + 21, 118, { charSpace: 1.5 });
  type(50, green, true).text(number(index), left + 19, 168);
  type(19, green).text(`of ${number(total)}`, left + 87, 166);
  type(10, green, false, "courier").text(`SET  ${setId}`, left + 21, 201);

  const threshold =
    total === 1
      ? "This shard"
      : required === total
        ? `All ${total} shards`
        : `Any ${required} of ${total} shards`;
  type(16, ink, true).text(`${threshold} + your password`, middle, 263, { align: "center" });
  type(11, muted).text("Keep this sheet separate from your password and other shards.", middle, 283, {
    align: "center",
  });

  const size = 252;
  const y = 306;
  const qr = await QRCode.toDataURL(shard, { errorCorrectionLevel: "H", margin: 4, width: 1400 });
  pdf.addImage(qr, "PNG", middle - size / 2, y, size, size);
  pdf.setDrawColor("#739888").setLineWidth(1);
  for (const xDir of [-1, 1])
    for (const yDir of [-1, 1]) {
      const x = middle + (xDir * size) / 2;
      const cornerY = y + ((yDir + 1) * size) / 2;
      pdf.lines(
        [
          [xDir * 12, 0],
          [0, -yDir * 12],
        ],
        x - xDir * 12,
        cornerY,
      );
    }
  type(10, muted).text("Print at actual size. Keep the entire code visible.", middle, 581, {
    align: "center",
  });

  rule(606);
  type(17, ink, true).text("Recover your secret", left, 641);
  const steps = [
    "Go to the recovery site below and choose Recover.",
    `Select ${required === 1 ? "one shard" : required + " different shards"} from this set. Scan printed codes as PNG files.`,
    "Enter your original password and choose Recover secret.",
  ];
  steps.forEach((step, i) => {
    const baseline = 672 + i * 25;
    type(11, green, true, "courier").text(number(i + 1), left, baseline);
    type(11.5).text(step, left + 28, baseline);
  });
  rule(752);
  const site = new URL(recoveryUrl);
  const address = site.protocol === "https:" ? site.host : site.origin;
  type(11, muted).text("Recovery site", left, 780);
  type(12, ink, true).text(address, right, 780, { align: "right", maxWidth: right - left - 95 });
  return pdf.output("blob");
}
