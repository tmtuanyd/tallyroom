export default function Loading() {
  return (
    <div className="grid flex-1 bg-sheet lg:grid-cols-[minmax(0,1fr)_minmax(33rem,46%)]" role="status" aria-label="Opening the invoice">
      <div className="bg-desk px-4 py-5 max-lg:h-[42dvh] max-lg:overflow-hidden lg:px-9 lg:py-8">
        <div className="mx-auto aspect-[1240/1754] max-w-[52rem] animate-working rounded-paper bg-invoice shadow-paper" />
      </div>
      <div className="grid content-start gap-4 px-4 pt-16 lg:border-l lg:px-8">
        {["w-2/3 h-8", "w-1/3 h-5", "w-full h-px", "w-3/4 h-7", "w-full h-16", "w-full h-24"].map((size) => (
          <div key={size} className={`animate-working rounded-control bg-sunk ${size}`} />
        ))}
      </div>
    </div>
  );
}
