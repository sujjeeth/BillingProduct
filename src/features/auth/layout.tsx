"use client";
import { useState, type ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CircleHelp,
  GraduationCap,
  ReceiptText,
  ShieldCheck,
  WalletCards,
  X,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { ThemeToggle } from "@/components/theme";
import "./login.css";
function Brand() {
  return (
    <div className="auth-brand">
      <span>
        <GraduationCap size={29} />
      </span>
      <div>
        <b>Greenwood School</b>
        <small>Financial Management Software</small>
      </div>
    </div>
  );
}
function Illustration() {
  return (
    <figure
      className="auth-figure"
      aria-label="Sample financial dashboard with fictional figures"
    >
      <figcaption>
        <span>
          <WalletCards size={16} /> Financial overview
        </span>
        <small>Sample data</small>
      </figcaption>
      <div className="auth-metrics">
        <div>
          <small>
            <ArrowDownLeft size={13} />
            Fee collections
          </small>
          <b>₹1,84,500</b>
          <svg viewBox="0 0 168 32" preserveAspectRatio="none" aria-hidden>
            <path d="M1 28 L13 26 L23 27 L36 20 L50 21 L65 14 L78 17 L90 11 L102 14 L115 8 L128 10 L142 4 L152 6 L167 1" />
          </svg>
        </div>
        <div>
          <small>
            <ArrowUpRight size={13} />
            Outstanding fees
          </small>
          <b>₹42,600</b>
          <div className="auth-bars" aria-hidden>
            {[
              88, 81, 92, 69, 75, 59, 64, 51, 54, 41, 45, 31, 36, 23, 27, 16,
            ].map((h, i) => (
              <i key={i} style={{ height: h + "%" }} />
            ))}
          </div>
        </div>
      </div>
      <div className="auth-record">
        <span>
          <ReceiptText size={17} />
        </span>
        <div>
          <b>Fee receipt recorded</b>
          <small>Sample receipt · REC-0186</small>
        </div>
        <em>
          <Check size={12} /> Recorded
        </em>
      </div>
    </figure>
  );
}
export function AuthLayout({ children }: { children: ReactNode }) {
  const [info, setInfo] = useState("");
  return (
    <main className="auth-layout">
      <aside className="auth-story">
        <Brand />
        <div className="auth-story-inner">
          <div className="auth-audience">
            <i /> Built for school accountants
          </div>
          <h2>
            Every rupee.
            <br />
            Every record.
            <br />
            <em>Accounted for.</em>
          </h2>
          <p>
            Manage school finances with clarity, confidence and complete
            control.
          </p>
          <Illustration />
        </div>
      </aside>
      <section className="auth-stage">
        <div className="auth-stage-top">
          <div className="auth-mobile-brand">
            <Brand />
          </div>
          <ThemeToggle />
        </div>
        <div className="auth-content">{children}</div>
        <footer>
          <button onClick={() => setInfo("Privacy Policy")}>
            <ShieldCheck size={14} />
            Privacy Policy
          </button>
          <span />
          <button onClick={() => setInfo("Need assistance?")}>
            <CircleHelp size={14} />
            Need assistance?
          </button>
        </footer>
      </section>
      <Dialog.Root
        open={!!info}
        onOpenChange={(open) => {
          if (!open) setInfo("");
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="scrim" />
          <Dialog.Content className="dialog auth-help">
            <Dialog.Title>{info}</Dialog.Title>
            <Dialog.Description>
              {info === "Privacy Policy"
                ? "A published privacy policy is unavailable in this preview. Remember my email saves only the email address on this browser. Clear it by unchecking the option."
                : "Contact the school administrator who issued your accountant invitation. Ask them to check your enrollment or issue a fresh link."}
            </Dialog.Description>
            <Dialog.Close aria-label="Close" className="icon-btn">
              <X size={18} />
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </main>
  );
}
