"use client";
import { schoolConfig } from "@/config/settings";
import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Skeleton } from "./skeleton";
import { ApiError } from "@/lib/api";
import {
  CalendarDays,
  ChevronDown,
  X,
  Inbox,
  AlertCircle,
  type LucideIcon,
} from "lucide-react";
import { useId, useRef, type ComponentProps, type ReactNode } from "react";
import { useWorkspace } from "@/components/providers";
import { monthLabel, type Year } from "@/lib/finance";
const variants = cva("btn", {
  variants: {
    variant: { default: "primary", outline: "btn-outline", ghost: "ghost" },
  },
  defaultVariants: { variant: "outline" },
});
export function Button({
  className,
  variant,
  ...props
}: ComponentProps<"button"> & VariantProps<typeof variants>) {
  return (
    <button
      type="button"
      className={cn(variants({ variant }), className)}
      {...props}
    />
  );
}
export function Modal({
  title,
  description,
  children,
  onClose,
  kind = "",
  hideTitle = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  kind?: string;
  hideTitle?: boolean;
}) {
  const descriptionId = useId();
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="scrim" />
        <Dialog.Content
          onOpenAutoFocus={() => {
            opener.current =
              document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
          }}
          onCloseAutoFocus={(event) => {
            if (opener.current?.isConnected) {
              event.preventDefault();
              opener.current.focus();
            }
          }}
          aria-describedby={description ? descriptionId : undefined}
          className={"dialog " + kind}
        >
          <div className={hideTitle ? "sr-only" : "dialog-head"}>
            <div>
              <Dialog.Title>{title}</Dialog.Title>
              {description && (
                <Dialog.Description id={descriptionId}>
                  {description}
                </Dialog.Description>
              )}
            </div>
            {!hideTitle && (
              <button
                aria-label="Close dialog"
                className="icon-btn"
                onClick={onClose}
              >
                <X size={18} />
              </button>
            )}
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Menu({
  trigger,
  items,
  label,
}: {
  trigger: ReactNode;
  items: { label: string; action: () => void }[];
  label?: string;
}) {
  return (
    <Dropdown.Root>
      <Dropdown.Trigger className="menu-trigger" aria-label={label}>
        {trigger}
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className="popover" align="end" sideOffset={6}>
          {items.map((item) => (
            <Dropdown.Item key={item.label} onSelect={item.action}>
              {item.label}
            </Dropdown.Item>
          ))}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
export function Select({
  label,
  children,
  icon: Icon,
  ...props
}: ComponentProps<"select"> & { label: string; icon?: LucideIcon }) {
  return (
    <span className={"select-wrap " + (Icon ? "with-icon" : "")}>
      {Icon && <Icon className="select-icon" size={15} />}
      <select aria-label={label} {...props}>
        {children}
      </select>
      <ChevronDown size={13} className="select-chevron" />
    </span>
  );
}
export function Periods() {
  const { month, year, setMonth, setYear } = useWorkspace();
  const months = Array.from(
    { length: 12 },
    (_, i) =>
      String(Number(year.slice(0, 4)) + (i >= 9 ? 1 : 0)) +
      "-" +
      String(((i + 3) % 12) + 1).padStart(2, "0"),
  );
  return (
    <div className="periods">
      <Select
        label="Reporting month"
        icon={CalendarDays}
        value={month}
        onChange={(e) => setMonth(e.target.value)}
      >
        {months.map((m) => (
          <option key={m} value={m}>
            {monthLabel(m, true)}
          </option>
        ))}
      </Select>
      <Select
        label="Academic year"
        value={year}
        onChange={(e) => setYear(e.target.value as Year)}
      >
        {schoolConfig()
          .academic.filter((y) => y.status !== "Draft")
          .map((y) => y.id)
          .map((y) => (
            <option key={y} value={y}>
              AY {y}
            </option>
          ))}
      </Select>
    </div>
  );
}
export function Stat({
  label,
  value,
  icon: Icon,
  tone = "blue",
  caption,
  onClick,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone?: string;
  caption?: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className="stat-top">
        <span className={"icon-tile " + tone}>
          <Icon size={19} strokeWidth={1.85} />
        </span>
        <span>{label}</span>
      </span>
      <strong>{value}</strong>
      {caption && <small>{caption}</small>}
    </>
  );
  return onClick ? (
    <button className="stat panel interactive" onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="stat panel">{content}</div>
  );
}
export function Badge({
  children,
  tone = "gray",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={"badge " + tone}>{children}</span>;
}
export function State({
  title,
  children,
  retry,
  error,
}: {
  title: string;
  children?: ReactNode;
  retry?: () => void;
  error?: Error | null;
}) {
  const Icon = retry ? AlertCircle : Inbox;
  const restricted =
    error instanceof ApiError && [401, 403].includes(error.status);
  return (
    <div className="empty" role={error ? "alert" : "status"}>
      <Icon size={27} />
      <h3>
        {restricted
          ? error.status === 401
            ? "Session expired"
            : "School access restricted"
          : title}
      </h3>
      {error && !restricted && title !== error.message && (
        <p>{error.message}</p>
      )}
      {children && <div>{children}</div>}
      {retry && <Button onClick={retry}>Try again</Button>}
    </div>
  );
}
export function Loading({
  layout = "table",
}: { layout?: "dashboard" | "table" } = {}) {
  return (
    <div
      role="status"
      aria-label="Loading financial records"
      className="loading"
    >
      <div className="stats" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="stat-skeleton" />
        ))}
      </div>
      {layout === "dashboard" ? (
        <div className="dashboard-grid">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="chart-skeleton" />
          ))}
        </div>
      ) : (
        <div className="panel table-skeleton">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="row-skeleton" />
          ))}
        </div>
      )}
    </div>
  );
}
