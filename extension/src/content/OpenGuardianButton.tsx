/** Opens the Guardian web app (URL from settings) in a new tab. */
export default function OpenGuardianButton({ webUrl, variant = "primary" }: { webUrl: string; variant?: "primary" | "secondary" }) {
  return (
    <a
      href={webUrl}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="open-guardian"
      data-variant={variant}
      className={variant === "primary" ? "g-btn-primary" : "g-btn-secondary"}
    >
      Mở MoMo Guardian
    </a>
  );
}