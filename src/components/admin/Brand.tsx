import Link from "next/link";

export default function Brand({ href }: { href: string }) {
  return (
    <Link className="brand" href={href}>
      <svg viewBox="0 0 320 340" fill="none" aria-hidden="true">
        <path d="M72 36V200Q72 302 160 302Q248 302 248 200V36" stroke="#0063af" strokeWidth="64" />
        <g stroke="#172237" strokeWidth="13">
          <circle cx="72" cy="36" r="29" fill="#14a600" />
          <circle cx="248" cy="36" r="29" fill="#ff4100" />
          <circle cx="160" cy="302" r="29" fill="#fff" />
        </g>
      </svg>
      UCS Admin
    </Link>
  );
}
