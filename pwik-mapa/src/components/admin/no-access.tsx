import { ShieldAlert } from "lucide-react";
import { signOut } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";

export function NoAccess({ email }: { email: string | null }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-slate-50 p-4">
      <div className="max-w-md rounded-2xl border bg-white p-6 text-center shadow-sm" role="alert">
        <ShieldAlert aria-hidden className="mx-auto size-10 text-amber-600" />
        <h1 className="mt-3 text-lg font-semibold text-primary">Brak dostępu do panelu</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Konto {email ? <strong>{email}</strong> : null} nie ma aktywnych uprawnień pracownika PWiK. Skontaktuj się
          z administratorem systemu.
        </p>
        <form action={signOut} className="mt-5">
          <Button type="submit" variant="outline">
            Wyloguj się
          </Button>
        </form>
      </div>
    </main>
  );
}
