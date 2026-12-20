import type { ReactNode } from "react";

type Props = { href: string; variant: "primary" | "secondary"; icon: ReactNode; children: ReactNode };

export function ContactButton({ href, variant, icon, children }: Props) {
  return (
    <a className={`button button-${variant}`} href={href} target="_blank" rel="noopener noreferrer">
      <span className="button-content">
        {icon}
        <span>{children}</span>
      </span>
    </a>
  );
}
