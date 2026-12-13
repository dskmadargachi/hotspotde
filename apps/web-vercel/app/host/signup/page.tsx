"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Store } from "lucide-react";
import { Card, PageHead } from "@/components/ui";
import HostAuthForm from "@/components/HostAuthForm";
import { useLang } from "@/components/LanguageProvider";

export default function HostSignupPage() {
  const { t } = useLang();
  const router = useRouter();
  return (
    <div className="space-y-5 pb-4">
      <PageHead eyebrow={t.ownerMode} title={t.createHostAccount}
        subtitle={t.createHostAccountSub} icon={Store} />
      <Card className="!p-4 sm:!p-5">
        <HostAuthForm mode="signup" onDone={() => router.push("/host")} />
        <p className="mt-5 border-t border-appbg pt-4 text-center text-sm">
          <Link href="/host" className="font-semibold text-ink/70 underline">
            {t.alreadyHaveAccount}
          </Link>
        </p>
      </Card>
    </div>
  );
}
