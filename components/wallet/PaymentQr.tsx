import { create } from "qrcode";
import { validPaymentPreview, type PaymentPreview } from "@/lib/services/wallet-upi-gateway";

export function paymentMatrix(preview: PaymentPreview) {
  if (!validPaymentPreview(preview)) throw new Error("Invalid practice QR payload");
  const { modules } = create(preview.qrText, { errorCorrectionLevel: "M" });
  const margin = 4;
  const dimension = modules.size + margin * 2;
  const squares: string[] = [];
  for (let row = 0; row < modules.size; row++) {
    for (let column = 0; column < modules.size; column++) {
      if (modules.get(row, column)) squares.push(`M${column + margin} ${row + margin}h1v1h-1z`);
    }
  }
  return { dimension, path: squares.join("") };
}

export function PaymentQr({ matrix, label }: { matrix: ReturnType<typeof paymentMatrix>; label: string }) {
  const { dimension, path } = matrix;
  return <svg className="wallet-qr-code" viewBox={`0 0 ${dimension} ${dimension}`} width={256} height={256}
    role="img" aria-label={label} shapeRendering="crispEdges">
    <rect width={dimension} height={dimension} fill="#fff" />
    <path d={path} fill="#081610" />
  </svg>;
}
