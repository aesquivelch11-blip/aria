import { Button } from "../../ui/Button";

interface WelcomeStepProps {
  onNext: () => void;
}

export function WelcomeStep({ onNext }: WelcomeStepProps) {
  return (
    <div className="text-center">
      <h1 className="mb-2 font-serif text-4xl text-text">Aria</h1>
      <p className="mb-8 text-text-secondary">
        A calm space for your goals, tasks, and thoughts.
      </p>
      <p className="mb-6 text-sm text-text-tertiary">
        Let's set things up. This takes about two minutes.
      </p>
      <Button onClick={onNext}>Begin</Button>
    </div>
  );
}
