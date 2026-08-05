import { Button } from "./Button";
import { Notice } from "./Notice";

interface LoadErrorNoticeProps {
  message: string;
  onRetry: () => void;
  retryLabel?: string;
  announce?: "assertive" | "polite";
}

export function LoadErrorNotice({
  message,
  onRetry,
  retryLabel = "Retry",
  announce = "assertive",
}: LoadErrorNoticeProps) {
  return (
    <Notice
      role={announce === "assertive" ? "alert" : "status"}
      aria-live={announce}
      className="space-y-3 text-center"
    >
      <p className="text-sm">{message}</p>
      <Button type="button" variant="secondary" onClick={onRetry}>
        {retryLabel}
      </Button>
    </Notice>
  );
}
