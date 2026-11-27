"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAccount, updateTimezone } from "./actions";
import { submitWithoutReset } from "@/lib/forms";
import { NativeSelect } from "@/components/ui/native-select";

export function TimezoneForm({
  current,
  zones,
}: {
  current: string;
  zones: string[];
}) {
  const [state, action, pending] = useActionState(updateTimezone, null);
  const [value, setValue] = useState(current);

  useEffect(() => {
    if (state?.ok) toast.success("Time zone saved");
  }, [state]);

  return (
    <form onSubmit={submitWithoutReset(action)} className="space-y-3">
      <Label htmlFor="timezone">Time zone</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <NativeSelect
          id="timezone"
          name="timezone"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </NativeSelect>
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            setValue(Intl.DateTimeFormat().resolvedOptions().timeZone)
          }
        >
          Use this device&apos;s zone
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
      {state?.error && (
        <p role="alert" className="text-destructive text-sm">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function DeleteAccountDialog() {
  const [state, action, pending] = useActionState(deleteAccount, null);
  const [confirm, setConfirm] = useState("");

  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        Delete account
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form action={action} className="space-y-4">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes your profile, tests, answers, questions,
              uploads and credit history. It can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="confirm">Type DELETE to confirm</Label>
            <Input
              id="confirm"
              name="confirm"
              autoComplete="off"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            {state?.error && (
              <p role="alert" className="text-destructive text-sm">
                {state.error}
              </p>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              disabled={confirm !== "DELETE" || pending}
            >
              {pending ? "Deleting…" : "Delete permanently"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
