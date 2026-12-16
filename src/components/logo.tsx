import Link from "next/link";

export function Logo({ href = "/pacientes" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 text-primary">
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
        <circle cx="16" cy="16" r="15" fill="#3D2E7A" />
        <path d="M8 16.5h5.2l1.7-3.6 2.5 7.2 1.8-3.6H24" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="text-[22px] font-bold tracking-tight">GPEX</span>
    </Link>
  );
}
