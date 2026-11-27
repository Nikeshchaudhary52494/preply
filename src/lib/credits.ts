import { createClient } from "@/lib/supabase/server";

export async function getCredits() {
  const supabase = await createClient();
  const [balance, settings] = await Promise.all([
    supabase.from("credit_balances").select("balance").maybeSingle(),
    supabase.from("credit_settings").select("cost_per_question").maybeSingle(),
  ]);
  return {
    balance: balance.data?.balance ?? 0,
    costPerQuestion: settings.data?.cost_per_question ?? 1,
  };
}
