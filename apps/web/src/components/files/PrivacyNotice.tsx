// Aviso de anonimización de toda subida (RF-FIL-05).
import { IMAGE_PRIVACY_NOTICE, PRIVACY_NOTICE } from "@aeris/shared";

export function PrivacyNotice({ kind }: { kind: "image" | "proof" }) {
  return (
    <div className="text-sm text-muted">
      <p>{PRIVACY_NOTICE}</p>
      {kind === "image" && <p>{IMAGE_PRIVACY_NOTICE}</p>}
    </div>
  );
}
