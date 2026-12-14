type SectionHeadingProps = {
  eyebrow: string;
  title: string;
  description?: string;
  align?: "center" | "start";
  tone?: "light" | "dark";
};

/** عنوان قسم موحّد: «الخط المتكامل» الذهبي 64×2px، سطر تمهيدي، ثم العنوان (600) والوصف */
export default function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  tone = "light",
}: SectionHeadingProps) {
  const centered = align === "center";
  const dark = tone === "dark";

  return (
    <div className={centered ? "mx-auto max-w-2xl text-center" : "max-w-2xl text-start"}>
      <span aria-hidden className={`ies-line animate-ies-draw ${centered ? "mx-auto" : ""}`} />
      <p className={`mt-4 text-sm font-medium ${dark ? "text-ies-gold" : "text-ies-gold700"}`}>{eyebrow}</p>
      <h2
        className={`mt-2 text-h2-m md:text-h1 ${
          dark ? "text-white" : "text-ies-ink"
        }`}
      >
        {title}
      </h2>
      {description && (
        <p className={`mt-4 leading-8 ${dark ? "text-white/70" : "text-muted"}`}>
          {description}
        </p>
      )}
    </div>
  );
}
