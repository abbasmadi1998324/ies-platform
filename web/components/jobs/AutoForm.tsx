"use client";

import type { FormHTMLAttributes } from "react";

/** نموذج GET يُرسل نفسه عند تغيير أي قائمة منسدلة (التصفية فورية، والرابط يبقى قابلاً للمشاركة) */
export default function AutoForm(props: FormHTMLAttributes<HTMLFormElement>) {
  return (
    <form
      {...props}
      onChange={(e) => {
        if ((e.target as HTMLElement).tagName === "SELECT") e.currentTarget.requestSubmit();
      }}
    />
  );
}
