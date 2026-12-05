"use client";

import { Printer } from "lucide-react";
import { btn } from "@/components/ui/controls";

export default function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={btn.dark}>
      <Printer aria-hidden className="size-4" /> طباعة / حفظ PDF
    </button>
  );
}
