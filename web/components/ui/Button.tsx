import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<typeof Link> & {
  variant?: "primary" | "outline" | "outline-light";
  withArrow?: boolean;
};

const variants = {
  primary: "bg-gold text-charcoal hover:bg-charcoal hover:text-white",
  outline: "border border-charcoal text-charcoal hover:bg-charcoal hover:text-white",
  "outline-light": "border border-white/40 text-white hover:border-gold hover:text-gold",
};

/** زر/رابط موحّد. السهم ينعكس تلقائياً حسب اتجاه الصفحة */
export default function Button({
  variant = "primary",
  withArrow = false,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <Link
      {...props}
      className={`group inline-flex items-center justify-center gap-3 rounded-sm px-7 py-3.5 text-sm font-semibold transition-colors duration-200 ${variants[variant]} ${className}`}
    >
      {children}
      {withArrow && (
        <ArrowRight
          aria-hidden
          className="size-4 transition-transform duration-200 rtl:-scale-x-100 group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
        />
      )}
    </Link>
  );
}
