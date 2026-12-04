import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Proxy (dawniej middleware): odświeża sesję Supabase i chroni panel /admin.
 * Ostateczna autoryzacja (aktywny profil pracownika) odbywa się na serwerze
 * w warstwie dostępu do danych oraz w politykach RLS bazy.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const isLogin = path === "/admin/logowanie";

  if (!loggedIn && !isLogin) {
    const login = request.nextUrl.clone();
    login.pathname = "/admin/logowanie";
    login.search = "";
    if (path !== "/admin") login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }
  if (loggedIn && isLogin) {
    const panel = request.nextUrl.clone();
    panel.pathname = "/admin";
    panel.search = "";
    return NextResponse.redirect(panel);
  }
  return response;
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
