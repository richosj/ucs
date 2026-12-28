import Link from "next/link";

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="UCS 메인으로">
      <img src="/ucs/ucs-logo.svg" width="102" height="38" alt="UCS" />
      <img src="/ucs/ucs-logo-color.svg" width="102" height="38" alt="" />
    </Link>
  );
}
