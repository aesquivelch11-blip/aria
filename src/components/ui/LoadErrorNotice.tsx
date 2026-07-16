import { Button } from "./Button";

interface LoadErrorNoticeProps {
  message: string;
  onRetry: () => void;
}

export function LoadErrorNotice({ message, onRetry }: LoadErrorNoticeProps) {
  return (
    <div className="space-y-3 py-4 text-center" role="alert">
      <p className="text-sm text-danger">{message}</p>
      <Button type="button" variant="secondary" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
