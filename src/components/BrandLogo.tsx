import Link from 'next/link';

export function BrandLogo({ href = '/', compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 shrink-0 whitespace-nowrap group focus:outline-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="8" fill="#0F6E56" />
        <path
          d="M9.5 7.5h8.75L22.5 11.75v11.75a1 1 0 0 1-1 1H9.5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z"
          fill="#FFFFFF"
        />
        <path d="M18.25 7.5v3.5a.75.75 0 0 0 .75.75h3.5" fill="#CDE6DD" />
        <rect x="11.2" y="14" width="9.6" height="1.6" rx="0.8" fill="#0F6E56" />
        <path
          d="M11.6 19.6l2.2 2.2 4.6-4.7"
          fill="none"
          stroke="#0F6E56"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="font-bold tracking-tight text-[#14181f] text-[1.06rem] leading-none">
        Selo <span className="text-[#0f6e56]">NFS</span>
      </span>
      {!compact && (
        <span className="hidden sm:inline-block text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#f1efe8] text-[#525866] border border-[#e4e1d8]">
          Emissor
        </span>
      )}
    </Link>
  );
}
