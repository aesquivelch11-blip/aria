import { Button } from "./Button";
import { Notice } from "./Notice";

interface LoadErrorNoticeProps {
  message: string;
  onRetry: () => void;
}

export function LoadErrorNotice({ message, onRetry }: LoadErrorNoticeProps) {
  return (
    <Notice role="alert" className="space-y-3 text-center">
      <p className="text-sm">{message}</p>
      <Button type="button" variant="secondary" onClick={onRetry}>
        Retry
      </Button>
    </Notice>
  );
}
