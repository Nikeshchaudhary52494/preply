import { Input } from "@/components/ui/input";
import { DIFFICULTIES } from "@/lib/questions/schema";
import { cn, selectClass } from "@/lib/utils";

type InputProps = React.ComponentProps<typeof Input>;

// Searchable select + custom value, using the native <datalist>.
export function ExamInput({
  exams,
  ...props
}: InputProps & { exams: string[] }) {
  return (
    <>
      <Input
        list="exam-options"
        maxLength={100}
        placeholder="e.g. SSC CGL"
        required
        {...props}
      />
      <datalist id="exam-options">
        {exams.map((e) => (
          <option key={e} value={e} />
        ))}
      </datalist>
    </>
  );
}

export function TopicInput({
  topics,
  ...props
}: InputProps & { topics: string[] }) {
  return (
    <>
      <Input
        list="topic-options"
        maxLength={100}
        placeholder="e.g. Modern History"
        required
        {...props}
      />
      <datalist id="topic-options">
        {topics.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
    </>
  );
}

export function DifficultySelect({
  className,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <select className={cn(selectClass, className)} required {...props}>
      {DIFFICULTIES.map((d) => (
        <option key={d} value={d}>
          {d}
        </option>
      ))}
    </select>
  );
}
