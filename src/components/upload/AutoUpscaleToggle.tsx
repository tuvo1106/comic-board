"use client";

import { useUpscalerInfo } from "@/lib/client-api";
import { useAutoUpscale } from "@/lib/use-auto-upscale";

export function useAutoUpscaleChoice() {
  const { data: info } = useUpscalerInfo();
  const [on, setOn] = useAutoUpscale();
  const available = info?.available === true;
  return { available, enabled: available && on, on, setOn };
}

export function AutoUpscaleToggle({
  choice,
  className = "",
}: {
  choice: ReturnType<typeof useAutoUpscaleChoice>;
  className?: string;
}) {
  if (!choice.available) return null;
  return (
    <label className={`flex cursor-pointer items-center gap-2.5 text-sm text-fg ${className}`}>
      <input
        type="checkbox"
        checked={choice.on}
        onChange={(e) => choice.setOn(e.target.checked)}
        className="h-4 w-4 cursor-pointer accent-accent"
      />
      Upscale
    </label>
  );
}
