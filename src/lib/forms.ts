import { startTransition } from "react";

// Submit a form to a useActionState action WITHOUT React's automatic form reset.
// React 19 resets forms after `<form action>` runs, and a reset puts controlled <select>s
// back to their first option on screen (and in the next submission). Includes the
// clicked submit button's name/value, like a native submit.
export function submitWithoutReset(action: (formData: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(e.currentTarget, submitter);
    startTransition(() => action(formData));
  };
}
