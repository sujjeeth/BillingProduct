"use client";

import { ThemeProvider as NextThemeProvider, useTheme } from "next-themes";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { Sun, Moon, Monitor, Check } from "lucide-react";
import { Toaster } from "sonner";
import { useSyncExternalStore, type ReactNode } from "react";
const actorId = process.env.NEXT_PUBLIC_DEMO_STAFF_ID || "GW-U001";
const subscribe = () => () => {};
const choices = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "system", label: "System", icon: Monitor },
] as const;
export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemeProvider
      attribute="data-theme"
      defaultTheme="light"
      storageKey={
        actorId === "GW-U001"
          ? "gw-appearance"
          : "gw-appearance-greenwood-demo-" + actorId
      }
      enableSystem
    >
      {children}
    </NextThemeProvider>
  );
}
export function ThemeToggle() {
  const { theme, setTheme } = useTheme(),
    mounted = useSyncExternalStore(
      subscribe,
      () => true,
      () => false,
    );
  const current =
    choices.find((option) => option.id === (mounted ? theme : "light")) ??
    choices[0];
  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        className="icon-btn appearance"
        aria-label="Change appearance"
        title="Change appearance"
      >
        <current.icon key={current.id} size={18} />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          className="popover appearance-menu"
          align="end"
          sideOffset={7}
        >
          <Dropdown.RadioGroup value={current.id} onValueChange={setTheme}>
            {choices.map((choice) => (
              <Dropdown.RadioItem key={choice.id} value={choice.id}>
                <choice.icon size={15} />
                {choice.label}
                <Dropdown.ItemIndicator>
                  <Check size={15} />
                </Dropdown.ItemIndicator>
              </Dropdown.RadioItem>
            ))}
          </Dropdown.RadioGroup>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
export function WorkspaceToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      position="bottom-right"
      richColors
      closeButton
      theme={resolvedTheme === "dark" ? "dark" : "light"}
    />
  );
}
