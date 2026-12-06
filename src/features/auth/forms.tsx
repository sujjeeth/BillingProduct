"use client";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useId,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRoundCheck,
} from "lucide-react";
import {
  auth,
  challengeActive,
  demoAccount,
  development,
  expiry,
  type AuthOutcome,
  type SetupKind,
} from "./service";
export type Screen =
  | "login"
  | "forgot-password"
  | "reset-password"
  | "accept-invitation"
  | "verify";
const email = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .pipe(z.email("Enter a valid email address."));
const password = z.string().min(1, "Enter your password.");
const login = z.object({ email, password }),
  recovery = z.object({ email }),
  setup = z
    .object({
      password: z.string().min(12, "Use at least 12 characters."),
      confirm: password,
    })
    .refine((v) => v.password === v.confirm, {
      path: ["confirm"],
      message: "Passwords must match.",
    }),
  factor = z.object({
    code: z.string().regex(/^\d{6}$/, "Enter the six-digit code."),
  });
const rememberedKey = "greenwood-accountant-email";
function readRemembered() {
  try {
    return localStorage.getItem(rememberedKey) || "";
  } catch {
    return "";
  }
}
function remember(value: string) {
  try {
    if (value) localStorage.setItem(rememberedKey, value);
    else localStorage.removeItem(rememberedKey);
  } catch {}
}
const messages: Record<
  Exclude<AuthOutcome, "signed-in" | "verification">,
  string
> = {
  invalid: "Unable to sign in. Check your credentials and try again.",
  unavailable: "Authentication service unavailable. Please try again later.",
  restricted: "Account access unavailable. Contact your school administrator.",
  suspended: "Account access is suspended. Contact your school administrator.",
  pending:
    "Your accountant invitation is pending. Check with your school administrator.",
};
function Header({
  title,
  detail,
  icon: Icon = ShieldCheck,
}: {
  title: string;
  detail: string;
  icon?: typeof ShieldCheck;
}) {
  return (
    <header className="auth-head">
      <span className="auth-shield">
        <Icon size={26} strokeWidth={1.7} />
      </span>
      <h1>{title}</h1>
      <p>{detail}</p>
    </header>
  );
}
function Input({
  label,
  field,
  error,
  kind = "text",
  autoComplete,
  placeholder,
  extra,
}: {
  label: string;
  field: UseFormRegisterReturn;
  error?: string;
  kind?: string;
  autoComplete?: string;
  placeholder?: string;
  extra?: React.ReactNode;
}) {
  const id = useId(),
    [show, set] = useState(false),
    secret = kind === "password",
    Icon = kind === "email" ? Mail : secret ? LockKeyhole : Fingerprint;
  return (
    <div className="auth-field">
      <div className="auth-label">
        <label htmlFor={id}>{label}</label>
        {extra}
      </div>
      <div className="auth-input" data-error={!!error}>
        <Icon size={18} />
        <input
          {...field}
          id={id}
          type={secret && show ? "text" : kind}
          autoComplete={autoComplete}
          placeholder={placeholder}
          inputMode={
            kind === "email"
              ? "email"
              : autoComplete === "one-time-code"
                ? "numeric"
                : undefined
          }
          autoCapitalize="none"
          spellCheck={false}
          required
          aria-invalid={!!error}
          aria-describedby={error ? id + "-err" : undefined}
        />
        {secret && (
          <button
            type="button"
            aria-label={(show ? "Hide " : "Show ") + label.toLowerCase()}
            aria-pressed={show}
            onClick={() => set(!show)}
          >
            {show ? (
              <EyeOff key="hide" size={18} />
            ) : (
              <Eye key="show" size={18} />
            )}
          </button>
        )}
      </div>
      {error && (
        <small id={id + "-err"} role="alert">
          {error}
        </small>
      )}
    </div>
  );
}
function Submit({
  label,
  busy,
  done = false,
}: {
  label: string;
  busy: boolean;
  done?: boolean;
}) {
  return (
    <button
      className="auth-submit"
      disabled={busy || done}
      type="submit"
      aria-busy={busy}
    >
      <span aria-live="polite">
        {done
          ? "Signed in"
          : busy
            ? label === "Sign in"
              ? "Signing in…"
              : "Processing…"
            : label}
      </span>
      {done ? (
        <Check />
      ) : busy ? (
        <LoaderCircle className="auth-spinner" />
      ) : (
        <ArrowRight />
      )}
    </button>
  );
}
function ErrorMessage({ value }: { value: string }) {
  return value ? (
    <p className="auth-error" role="alert">
      {value}
    </p>
  ) : null;
}
function Back() {
  return (
    <Link href="/login" className="auth-back">
      <ArrowLeft size={15} />
      Back to sign in
    </Link>
  );
}
function AccountantLogin() {
  const router = useRouter(),
    params = useSearchParams(),
    [keep, setKeep] = useState(() => Boolean(readRemembered())),
    [result, setResult] = useState(""),
    [done, setDone] = useState(false),
    pending = useRef(false);
  const {
    register,
    handleSubmit,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof login>>({
    resolver: zodResolver(login),
    defaultValues: { email: readRemembered(), password: "" },
  });
  useEffect(() => {
    if (expiry() > Date.now()) router.replace("/dashboard");
  }, [router]);
  return (
    <>
      <Header
        title="Welcome back."
        detail="Sign in to your accountant workspace."
      />
      <form
        noValidate
        onSubmit={(event) =>
          handleSubmit(async (v) => {
            if (pending.current) return;
            pending.current = true;
            setResult("");
            try {
              const outcome = await auth.signIn(v.email, v.password);
              resetField("password");
              if (outcome === "signed-in" || outcome === "verification") {
                remember(keep ? v.email : "");
                if (outcome === "signed-in") setDone(true);
                router.replace(
                  outcome === "signed-in" ? "/dashboard" : "/verify",
                );
                return;
              }
              setResult(messages[outcome]);
            } catch {
              setResult("Unable to connect. Please try again.");
            } finally {
              pending.current = false;
            }
          })(event)
        }
      >
        <Input
          label="Email address"
          kind="email"
          field={register("email")}
          error={errors.email?.message}
          autoComplete="username"
          placeholder="accountant@school.example"
        />
        <Input
          label="Password"
          kind="password"
          field={register("password")}
          error={errors.password?.message}
          autoComplete="current-password"
          placeholder="Enter your password"
          extra={<Link href="/forgot-password">Forgot password?</Link>}
        />
        <label className="auth-remember">
          <input
            type="checkbox"
            checked={keep}
            onChange={(e) => {
              setKeep(e.target.checked);
              if (!e.target.checked) remember("");
            }}
          />
          Remember my email
        </label>
        {params.get("state") === "expired" && !result && (
          <p role="status" className="auth-notice">
            Your session expired. Sign in again to continue.
          </p>
        )}
        <ErrorMessage value={result} />
        <Submit label="Sign in" busy={isSubmitting} done={done} />
      </form>
      <div className="auth-only">
        <LockKeyhole size={13} />
        For authorized school accountants only.
      </div>
      {development && demoAccount ? (
        <details className="auth-demo">
          <summary>Development demo credentials</summary>
          <p>Use the fictional accountant account in this local preview.</p>
          <code>{demoAccount.email}</code>
          <code>{demoAccount.password}</code>
        </details>
      ) : (
        <p className="auth-provider">
          Preview mode · Authentication provider unavailable.
        </p>
      )}
    </>
  );
}
function Forgot() {
  const [sent, send] = useState(false),
    [err, fail] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof recovery>>({ resolver: zodResolver(recovery) });
  return (
    <>
      <Header
        title={sent ? "Request received." : "Forgot your password?"}
        detail={
          sent
            ? "If an eligible account exists for this email, password recovery instructions will be sent."
            : "Enter your registered email address to request a password reset link."
        }
        icon={sent ? Mail : KeyRound}
      />
      {sent ? (
        <p className="auth-notice">
          Development demonstration. No email was sent.
        </p>
      ) : (
        <form
          noValidate
          onSubmit={handleSubmit(async (v) => {
            try {
              if (await auth.requestRecovery(v.email)) send(true);
              else fail(messages.unavailable);
            } catch {
              fail("Unable to connect. Please try again.");
            }
          })}
        >
          <Input
            label="Email address"
            kind="email"
            field={register("email")}
            error={errors.email?.message}
            autoComplete="email"
            placeholder="accountant@school.example"
          />
          <ErrorMessage value={err} />
          <Submit label="Send reset link" busy={isSubmitting} />
        </form>
      )}
      <Back />
    </>
  );
}
function Setup({ kind }: { kind: SetupKind }) {
  const [state, setState] = useState<
      ReturnType<typeof auth.setupState> | "checking" | "complete"
    >(() => auth.setupState(kind)),
    [err, fail] = useState("");
  const invite = kind === "invitation";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof setup>>({ resolver: zodResolver(setup) });
  if (state !== "ready") {
    const name = invite ? "Invitation" : "Recovery link";
    return (
      <>
        <Header
          icon={invite ? UserRoundCheck : KeyRound}
          title={
            state === "checking"
              ? "Checking link…"
              : state === "complete"
                ? "Demo setup complete."
                : name +
                  " " +
                  (state === "invalid" ? "unavailable" : state) +
                  "."
          }
          detail={
            state === "complete"
              ? "The demonstration is complete. The fictional sign-in password remains the same."
              : invite
                ? "Ask your school administrator for a current accountant invitation."
                : "Request a new recovery link using your registered email address."
          }
        />
        {!invite && state !== "complete" && (
          <Link href="/forgot-password">Request a reset link</Link>
        )}
        <Back />
      </>
    );
  }
  return (
    <>
      <Header
        icon={invite ? UserRoundCheck : KeyRound}
        title={invite ? "Accept your invitation." : "Reset your password."}
        detail={
          invite
            ? "Set up your invited accountant account."
            : "Choose a new password for your accountant account."
        }
      />
      {invite && (
        <div className="auth-notice">
          <b>Greenwood School</b>
          <br />
          {demoAccount?.email} · Accountant
        </div>
      )}
      <p className="auth-guidance">
        Demo policy · Use at least 12 characters.
      </p>
      <form
        noValidate
        onSubmit={handleSubmit(async (v) => {
          try {
            if (await auth.completeSetup(kind, v.password)) {
              reset();
              setState("complete");
            } else setState(auth.setupState(kind));
          } catch {
            fail(messages.unavailable);
          }
        })}
      >
        <Input
          kind="password"
          label="New password"
          field={register("password")}
          autoComplete="new-password"
          error={errors.password?.message}
        />
        <Input
          kind="password"
          label="Confirm password"
          field={register("confirm")}
          autoComplete="new-password"
          error={errors.confirm?.message}
        />
        <ErrorMessage value={err} />
        <Submit
          label={invite ? "Accept invitation" : "Reset password"}
          busy={isSubmitting}
        />
      </form>
      <Back />
    </>
  );
}
function Verify() {
  const router = useRouter(),
    [ready, setReady] = useState(challengeActive),
    [err, fail] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof factor>>({ resolver: zodResolver(factor) });
  return (
    <>
      <Header
        icon={Fingerprint}
        title={ready ? "Verify your sign-in." : "Verification unavailable."}
        detail={
          ready
            ? "Enter the code for this development verification challenge."
            : "Sign in to start a new verification challenge."
        }
      />
      {ready && (
        <form
          noValidate
          onSubmit={handleSubmit(async (v) => {
            try {
              const result = await auth.verify(v.code);
              if (result === "signed-in") router.replace("/dashboard");
              else if (!challengeActive()) setReady(false);
              else fail("Unable to verify. Check the code and try again.");
            } catch {
              fail(messages.unavailable);
            }
          })}
        >
          <Input
            field={register("code")}
            label="Verification code"
            autoComplete="one-time-code"
            error={errors.code?.message}
          />
          <p className="auth-guidance">
            Development fixture · 246810. No code was sent.
          </p>
          <ErrorMessage value={err} />
          <Submit label="Verify" busy={isSubmitting} />
        </form>
      )}
      <Back />
    </>
  );
}
const subscribeMount = () => () => {};
export function AuthForm({ screen }: { screen: Screen }) {
  const reduce = useReducedMotion(),
    mounted = useSyncExternalStore(
      subscribeMount,
      () => true,
      () => false,
    );
  if (!mounted)
    return <div aria-busy="true" aria-label="Loading sign-in form" />;
  return (
    <motion.div
      className="auth-form-inner"
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.25, ease: "easeOut" }}
    >
      {screen === "login" ? (
        <AccountantLogin />
      ) : screen === "forgot-password" ? (
        <Forgot />
      ) : screen === "verify" ? (
        <Verify />
      ) : (
        <Setup kind={screen === "reset-password" ? "recovery" : "invitation"} />
      )}
    </motion.div>
  );
}
