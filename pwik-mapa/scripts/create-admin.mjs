#!/usr/bin/env node
/**
 * Tworzy (lub aktualizuje) konto pracownika PWiK w Supabase.
 *
 * Użycie:
 *   npm run create-user -- --email jan@pwik.przemysl.pl --name "Jan Kowalski" --role admin
 *
 * Hasło: podaj w zmiennej PWIK_USER_PASSWORD albo zostanie wygenerowane
 * i wyświetlone jednorazowo. Wymaga SUPABASE_SERVICE_ROLE_KEY (tylko lokalnie,
 * nigdy w kodzie frontendu ani w repozytorium).
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string", default: "" },
    role: { type: "string", default: "admin" },
  },
});

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Brak NEXT_PUBLIC_SUPABASE_URL lub SUPABASE_SERVICE_ROLE_KEY (ustaw w .env.local).");
  process.exit(1);
}
if (!values.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.email)) {
  console.error('Podaj poprawny adres: --email jan@pwik.przemysl.pl');
  process.exit(1);
}
if (!["admin", "editor"].includes(values.role)) {
  console.error("Rola musi mieć wartość admin lub editor.");
  process.exit(1);
}

const generated = !process.env.PWIK_USER_PASSWORD;
const password = process.env.PWIK_USER_PASSWORD || randomBytes(12).toString("base64url");
if (password.length < 10) {
  console.error("Hasło musi mieć co najmniej 10 znaków.");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const email = values.email.toLowerCase();

async function findUser() {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => x.email?.toLowerCase() === email);
    if (u) return u;
    if (data.users.length < 200) return null;
  }
  return null;
}

let user = await findUser();
if (user) {
  const { error } = await supabase.auth.admin.updateUserById(user.id, { password, email_confirm: true });
  if (error) throw error;
  console.log(`Zaktualizowano istniejące konto ${email}.`);
} else {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: values.name },
  });
  if (error) throw error;
  user = data.user;
  console.log(`Utworzono konto ${email}.`);
}

const { error: profileError } = await supabase.from("profiles").upsert({
  id: user.id,
  email,
  full_name: values.name,
  role: values.role,
  is_active: true,
});
if (profileError) throw profileError;

console.log(`Rola: ${values.role === "admin" ? "administrator" : "redaktor"}.`);
if (generated) console.log(`Hasło (zapisz je teraz, nie zostanie ponownie wyświetlone): ${password}`);
console.log("Logowanie: /admin");
