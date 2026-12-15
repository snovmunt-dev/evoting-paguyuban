export default function CandidatePhoto({ url, name, className = "" }: { url: string | null; name: string; className?: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={`Foto ${name}`} className={`bg-slate-100 object-cover ${className}`} />;
  }
  const initials = name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <div aria-hidden className={`flex items-center justify-center bg-emerald-100 font-bold text-emerald-800 ${className}`}>
      {initials}
    </div>
  );
}
