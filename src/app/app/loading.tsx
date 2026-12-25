export default function AppLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Carregando página">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-lg bg-[#e4e1d8]" />
          <div className="h-4 w-40 rounded bg-[#ebe8df]" />
        </div>
        <div className="flex gap-2">
          <div className="h-11 w-32 rounded-lg bg-[#e4e1d8]" />
          <div className="h-11 w-36 rounded-lg bg-[#d8efe7]" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="card p-5 space-y-2.5">
            <div className="h-3 w-24 rounded bg-[#ebe8df]" />
            <div className="h-7 w-28 rounded bg-[#e4e1d8]" />
            <div className="h-3 w-20 rounded bg-[#ebe8df]" />
          </div>
        ))}
      </div>

      <div className="card p-5 space-y-3">
        <div className="h-10 w-full max-w-md rounded-lg bg-[#ebe8df]" />
        <div className="space-y-2.5 pt-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 w-full rounded-lg bg-[#f1efe8]" />
          ))}
        </div>
      </div>
    </div>
  );
}
