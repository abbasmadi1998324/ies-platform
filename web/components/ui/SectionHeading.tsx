type SectionHeadingProps = {
  eyebrow: string;
  title: string;
  description?: string;
  align?: "center" | "start";
  tone?: "light" | "dark";
};

/** عنوان قسم موحّد: سطر تمهيدي، ثم العنوان، وتحته خط بيج 64×3px، ثم الوصف */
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
      <p className={`text-sm font-semibold ${dark ? "text-accent" : "text-accent-text"}`}>{eyebrow}</p>
      <h2
        className={`mt-2 text-h2-m md:text-h2 ${
          dark ? "text-on-deep" : "text-heading"
        }`}
      >
        {title}
      </h2>
      <span aria-hidden className={`ies-line mt-4 animate-ies-draw ${centered ? "mx-auto" : ""}`} />
      {description && (
        <p className={`mt-4 leading-8 ${dark ? "text-on-deep-muted" : "text-muted"}`}>
          {description}
        </p>
      )}
    </div>
  );
}
