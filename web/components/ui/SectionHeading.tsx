type SectionHeadingProps = {
  eyebrow: string;
  title: string;
  description?: string;
  align?: "center" | "start";
  tone?: "light" | "dark";
};

/** عنوان قسم موحّد: سطر تمهيدي مع خط ذهبي، ثم العنوان والوصف */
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
      <div
        className={`flex items-center gap-3 text-sm font-medium ${
          centered ? "justify-center" : ""
        } ${dark ? "text-beige" : "text-muted"}`}
      >
        <span aria-hidden className="h-px w-8 bg-gold" />
        {eyebrow}
        {centered && <span aria-hidden className="h-px w-8 bg-gold" />}
      </div>
      <h2
        className={`mt-5 text-3xl font-bold leading-relaxed md:text-4xl ${
          dark ? "text-white" : "text-charcoal"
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
