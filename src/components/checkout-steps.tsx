const steps = [
  { label: 'اختيار المنتجات', href: '/cart' },
  { label: 'مراجعة الطلب', href: '/checkout' },
  { label: 'بيانات الطلب والدفع', href: '/checkout/payment' },
];

export function CheckoutSteps({ current }: { current: 1 | 2 | 3 }) {
  return <nav aria-label="مراحل الطلب" className="mb-6 rounded-2xl border border-stone-200 bg-white p-4">
    <ol className="grid gap-3 sm:grid-cols-3">
      {steps.map((step, index) => {
        const number = index + 1;
        const active = number === current;
        const complete = number < current;
        return <li key={step.href} aria-current={active ? 'step' : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${active ? 'bg-[#f8f1d7] font-semibold text-[#735e12]' : complete ? 'text-emerald-800' : 'text-stone-500'}`}>
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${active ? 'bg-[#e8c638] text-stone-900' : complete ? 'bg-emerald-100' : 'bg-stone-100'}`}>{complete ? '✓' : number}</span>
          <span>{step.label}</span>
        </li>;
      })}
    </ol>
  </nav>;
}
