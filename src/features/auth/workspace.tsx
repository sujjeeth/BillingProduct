"use client";
import { Providers } from "@/components/providers";
import { Shell } from "@/components/layout/shell";
import type { ReactNode } from "react";
export default function Workspace({ children }: { children: ReactNode }) {
  return (
    <Providers>
      <Shell>{children}</Shell>
    </Providers>
  );
}
