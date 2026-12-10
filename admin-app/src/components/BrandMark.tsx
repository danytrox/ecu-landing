// The ECU logo, served by the site itself (/assets/logo.png).
export function BrandMark({ className = 'h-8' }: { className?: string }) {
  return <img src="/assets/logo.png" alt="" aria-hidden="true" className={`brand-mark w-auto shrink-0 ${className}`} />;
}
