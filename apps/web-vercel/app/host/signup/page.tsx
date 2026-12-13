"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Store } from "lucide-react";
import { Card } from "@/components/ui";
import HostAuthForm from "@/components/HostAuthForm";
import { useLang } from "@/components/LanguageProvider";

export default function HostSignupPage() {
  const { t } = useLang();
  const router = useRouter();
  return (
    <div className="mx-auto w-full max-w-md space-y-3 pb-4">
      <div className="pt-1 text-center">
        <span aria-hidden className="mx-auto grid h-11 w-11 place-items-center rounded-3xl bg-coal text-white shadow-soft">
          <Store size={20} />
        </span>
        <p className="mt-2 text-xs font-bold uppercase tracking-[0.18em] text-ink/45">{t.ownerMode}</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight">{t.createHostAccount}</h1>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink/55">{t.createHostAccountSub}</p>
      </div>
      <Card className="!p-4 sm:!p-5">
        <HostAuthForm onDone={() => router.push("/host")} />
        <p className="mt-3 border-t border-appbg pt-3 text-center text-sm">
          <Link href="/host" className="font-bold text-ink underline">
            {t.alreadyHaveAccount}
          </Link>
        </p>
      </Card>
    </div>
  );
}
