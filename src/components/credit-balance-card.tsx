import Link from "next/link";
import { StatTile } from "@/components/stat-tile";
import { getCredits } from "@/lib/credits";

export async function CreditBalanceCard() {
  const { balance, costPerQuestion } = await getCredits();
  return (
    <StatTile
      label="Generation credits"
      value={balance}
      hint={
        <Link href="/settings#credits" className="hover:underline">
          {costPerQuestion} per question · usage
        </Link>
      }
    />
  );
}
