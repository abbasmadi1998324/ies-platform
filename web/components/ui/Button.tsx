import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import type { ComponentProps } from "react";
import { btn } from "./controls";

type Variant = "primary" | "secondary" | "outline" | "outline-light" | "dark" | "ghost";

type ButtonProps = ComponentProps<typeof Link> & {
  variant?: Variant;
  size?: "md" | "lg";
  withArrow?: boolean;
};

const variants: Record<Variant, string> = {
  primary: btn.primary,
  secondary: btn.secondary,
  outline: btn.outline,
  dark: btn.dark,
  ghost: btn.ghost,
  "outline-light":
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm border border-white/35 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-200 hover:border-white hover:bg-white/10",
};

/** زر/رابط موحّد. السهم ينعكس تلقائياً حسب اتجاه الصفحة */
export default function Button({ variant = "primary", size = "md", withArrow = false, className = "", children, ...props }: ButtonProps) {
  return (
    <Link {...props} className={`group ${variants[variant]} ${size === "lg" ? "min-h-12 px-7 text-[15px]" : ""} ${className}`}>
      {children}
      {withArrow && (
        <ArrowRight aria-hidden className="size-4 transition-transform duration-200 rtl:-scale-x-100 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
      )}
    </Link>
  );
}

/** مؤشر التحميل داخل الأزرار (حالة loading) */
export function ButtonSpinner({ className = "" }: { className?: string }) {
  return <Loader2 aria-hidden className={`size-4 animate-spin ${className}`} />;
}
