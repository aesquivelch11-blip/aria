import {
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

export type AmbienceMode = "off" | "rain";

interface AmbienceContextValue {
  mode: AmbienceMode;
  setMode: (m: AmbienceMode) => void;
}

const AmbienceContext = createContext<AmbienceContextValue | undefined>(
  undefined,
);

export function AmbienceProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<AmbienceMode>(() => {
    // Signature feature: on unless the user explicitly turned it off.
    return localStorage.getItem("aria-ambience") === "off" ? "off" : "rain";
  });

  useEffect(() => {
    localStorage.setItem("aria-ambience", mode);
  }, [mode]);

  return (
    <AmbienceContext.Provider value={{ mode, setMode }}>
      {children}
    </AmbienceContext.Provider>
  );
}

export function useAmbience(): AmbienceContextValue {
  const ctx = useContext(AmbienceContext);
  if (!ctx) throw new Error("useAmbience must be used within AmbienceProvider");
  return ctx;
}
