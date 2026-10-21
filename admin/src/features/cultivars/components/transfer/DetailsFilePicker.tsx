import type { RefObject } from "react";
import { DETAILS_FILE_MAX_BYTES } from "@/features/cultivars";

interface Props {
  inputRef: RefObject<HTMLInputElement | null>;
  label: string;
  onText: (text: string) => void;
  onError: (reason: "tooLarge" | "unreadable") => void;
}

// A menu item cannot hold a file input, so the menu clicks this hidden one.
export function DetailsFilePicker({ inputRef, label, onText, onError }: Props) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept=".json,application/json"
      aria-label={label}
      hidden
      onChange={async (e) => {
        const input = e.currentTarget;
        const file = input.files?.[0];
        // Cleared so picking the same file again still fires a change.
        input.value = "";
        if (!file) return;
        if (file.size > DETAILS_FILE_MAX_BYTES) return onError("tooLarge");
        let text: string;
        try {
          text = await file.text();
        } catch {
          return onError("unreadable");
        }
        onText(text);
      }}
    />
  );
}
