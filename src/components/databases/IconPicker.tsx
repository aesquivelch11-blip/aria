import {
  Book,
  Briefcase,
  Car,
  Coffee,
  Database,
  Dumbbell,
  Film,
  Gift,
  GraduationCap,
  Heart,
  Music,
  Palette,
  PawPrint,
  Pill,
  Plane,
  Shirt,
  ShoppingCart,
  Tv,
  Utensils,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";

const ICON_OPTIONS: { name: string; icon: LucideIcon }[] = [
  { name: "Database", icon: Database },
  { name: "Book", icon: Book },
  { name: "Utensils", icon: Utensils },
  { name: "Car", icon: Car },
  { name: "Heart", icon: Heart },
  { name: "Wallet", icon: Wallet },
  { name: "Music", icon: Music },
  { name: "Film", icon: Film },
  { name: "Plane", icon: Plane },
  { name: "Pill", icon: Pill },
  { name: "Shirt", icon: Shirt },
  { name: "Gift", icon: Gift },
  { name: "Dumbbell", icon: Dumbbell },
  { name: "ShoppingCart", icon: ShoppingCart },
  { name: "Tv", icon: Tv },
  { name: "Coffee", icon: Coffee },
  { name: "PawPrint", icon: PawPrint },
  { name: "Briefcase", icon: Briefcase },
  { name: "GraduationCap", icon: GraduationCap },
  { name: "Palette", icon: Palette },
  { name: "Wrench", icon: Wrench },
];

interface IconPickerProps {
  value: string;
  onChange: (icon: string) => void;
}

export function IconPicker({ value, onChange }: IconPickerProps) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-text-secondary">
        Icon
      </label>
      <div className="flex flex-wrap gap-1">
        {ICON_OPTIONS.map(({ name, icon: Icon }) => (
          <button
            key={name}
            type="button"
            onClick={() => onChange(name)}
            aria-label={name}
            aria-pressed={value === name}
            className={cn(
              "pressable flex h-9 w-9 items-center justify-center rounded-button transition-colors duration-[var(--motion-duration-base)]",
              value === name
                ? "bg-accent-surface-selected border border-accent text-accent"
                : "border border-border text-text-tertiary hover:border-accent-border-hover hover:text-text",
            )}
          >
            <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function getIconComponent(name: string): LucideIcon {
  return ICON_OPTIONS.find((o) => o.name === name)?.icon ?? Database;
}
