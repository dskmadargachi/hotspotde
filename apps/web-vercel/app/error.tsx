"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  const lang = typeof window !== "undefined" ? localStorage.getItem("hotspotde-lang-v2") : "en";
  const msg = lang === "bn" ? "কিছু ভুল হয়েছে। আবার চেষ্টা করো।" : lang === "hi" ? "कुछ गलत हो गया। फिर कोशिश करो।" : "Something went wrong. Please try again.";
  const btn = lang === "bn" ? "আবার চেষ্টা করো" : lang === "hi" ? "फिर कोशिश करो" : "Try again";
  return (<div className="py-16 text-center"><p className="text-lg font-bold">{msg}</p>
    <button onClick={reset} className="mt-5 min-h-[52px] rounded-full bg-coal px-6 font-semibold text-white">{btn}</button></div>);
}
