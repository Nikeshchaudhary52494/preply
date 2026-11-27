import { Input } from "@/components/ui/input";
import { DIFFICULTIES } from "@/lib/questions/schema";
import { NativeSelect } from "@/components/ui/native-select";

type InputProps = React.ComponentProps<typeof Input>;

// Plain text fields (no browser suggestion pop-ups, which can't be styled to match the UI).
export function ExamInput(props: InputProps) {
  return (
    <Input
      maxLength={100}
      placeholder="e.g. SSC CGL"
      autoComplete="off"
      required
      {...props}
    />
  );
}

export function TopicInput(props: InputProps) {
  return (
    <Input
      maxLength={100}
      placeholder="e.g. Modern History"
      autoComplete="off"
      required
      {...props}
    />
  );
}

export function DifficultySelect({
  className,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <NativeSelect className={className} required {...props}>
      {DIFFICULTIES.map((d) => (
        <option key={d} value={d}>
          {d}
        </option>
      ))}
    </NativeSelect>
  );
}
