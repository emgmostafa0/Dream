'use client';

export function PrintInvoiceButton() {
  return <button type="button" onClick={() => window.print()} className="rounded-full border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold print:hidden">طباعة / حفظ PDF</button>;
}
