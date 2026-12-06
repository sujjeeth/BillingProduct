"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { money } from "@/lib/finance";
import {
  candidates,
  connections,
  connectionStates,
  disconnectionPreview,
  prepareConnection,
  providers,
  reconcile,
  statementLines,
  synchronize,
  type ConnectionState,
  type ImportedLine,
} from "@/services/bank-connections";
import { refreshSchool } from "@/services/school-operations";
import {
  Button,
  Choice,
  Drawer,
  Field,
  Load,
  Panel,
  Review,
  Submit,
  Table,
  Values,
  useResource,
} from "./shared";
export function BankConnections({ initial = false }: { initial?: boolean }) {
  const [open, set] = useState(initial);
  return (
    <>
      <Button onClick={() => set(true)}>Read-only bank connections</Button>
      {open && <Banking close={() => set(false)} />}
    </>
  );
}
function Banking({ close }: { close: () => void }) {
  const client = useQueryClient(),
    [scenario, simulate] = useState(""),
    [id, select] = useState(""),
    [view, show] = useState(""),
    [msg, note] = useState(""),
    [error, fail] = useState(""),
    [provider, providerSet] = useState(""),
    [consent, agree] = useState(false),
    [sync, setSync] = useState("completed"),
    [ref, done] = useState("");
  const q = useResource("banks", [scenario], () =>
      connections((scenario as ConnectionState) || undefined),
    ),
    banks = q.data || [],
    bank = banks.find((b) => b.id === id) || banks[0];
  const change = (v: string) => {
    show(v);
    fail("");
    note("");
    done("");
    agree(false);
  };
  async function action(fn: () => string) {
    try {
      const result = fn();
      await refreshSchool(client);
      note(result);
      fail("");
    } catch (e) {
      fail(e instanceof Error ? e.message : "Bank service unavailable.");
    }
  }
  return (
    <Drawer title="Read-only bank connections" close={close}>
      {!q.data ? (
        <Load error={q.error} retry={q.refetch} />
      ) : !bank ? (
        <p>No configured school bank accounts.</p>
      ) : (
        <>
          <div className="wf-grid">
            <Choice
              label="School bank account"
              options={banks.map((b) => b.name)}
              value={bank.name}
              onChange={(name) => {
                select(banks.find((b) => b.name === name)!.id);
                change("");
              }}
            />
            <Choice
              label="Development connection scenario"
              blank="Current fixture"
              options={[...connectionStates]}
              value={scenario}
              onChange={(s) => {
                simulate(s);
                change("");
              }}
            />
          </div>
          <Values
            items={[
              ["Bank", bank.name + " · " + bank.number],
              ["Account type", bank.type],
              ["Access", "Read-only statements and balances"],
              ["Connection status", bank.status],
              ["Consent", bank.consent],
              ["Last successful sync", bank.at || "Unavailable"],
            ]}
          />
          {[
            "Synchronization failed",
            "Stale data",
            "Service unavailable",
          ].includes(bank.status) && (
            <p role="status">
              Latest data unavailable. Last known observation ·{" "}
              {bank.at || "Unavailable"}
            </p>
          )}
          <div className="actions">
            <Button onClick={() => change("detail")}>
              View Connection Details
            </Button>
            <Button
              disabled={bank.consent === "Granted"}
              onClick={() => change("connect")}
            >
              Connect Bank Account
            </Button>
            <Button
              disabled={bank.consent !== "Granted" || !!scenario}
              onClick={() => change("sync")}
            >
              Sync Now
            </Button>
            <Button onClick={() => change("register")}>
              Reconcile Transactions
            </Button>
            <Button
              disabled={bank.consent !== "Granted" || !!scenario}
              onClick={() => change("disconnect")}
            >
              Disconnect Account
            </Button>
          </div>
          {view === "detail" && (
            <Panel title="Bank observation">
              <Values
                items={[
                  ["Account holder", bank.holder || "Unavailable"],
                  [
                    "Bank-reported balance",
                    bank.reported === null
                      ? "Unavailable"
                      : money(bank.reported),
                  ],
                  ["Bank observation", bank.at || "Unavailable"],
                  ["Software ledger balance", money(bank.ledger)],
                  ["Ledger effective date", bank.date],
                  [
                    "Difference",
                    bank.difference === null
                      ? "Unavailable · different or missing cutoffs"
                      : money(bank.difference),
                  ],
                  ["Consent expiry", bank.expires || "Unavailable"],
                  ["Unmatched transactions", String(bank.unmatched)],
                ]}
              />
            </Panel>
          )}
          {view === "connect" && (
            <Panel title="Connect a bank account">
              <p>
                Authorize read-only access to balances, references and statement
                entries through the bank’s secure provider.
              </p>
              <Choice
                label="Supported provider"
                blank="Choose provider"
                value={provider}
                onChange={providerSet}
                options={providers()}
              />
              <label className="wf-check">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => agree(e.target.checked)}
                />
                Prepare consent for read-only access
              </label>
              <Button
                disabled={!consent || !provider || !!msg}
                onClick={() =>
                  action(() => prepareConnection(bank.id, provider, consent))
                }
              >
                Continue to Secure Authorization
              </Button>
            </Panel>
          )}
          {view === "sync" && (
            <Panel title="Synchronize statements">
              <Choice
                label="Development sync response"
                value={sync}
                onChange={setSync}
                options={["completed", "processing", "failed"]}
              />
              <Button
                disabled={!!msg}
                onClick={() =>
                  action(
                    () =>
                      synchronize(
                        bank.id,
                        sync as "completed" | "processing" | "failed",
                      ).status + " · development response",
                  )
                }
              >
                Request synchronization
              </Button>
            </Panel>
          )}
          {view === "disconnect" &&
            (ref ? (
              <p role="status">{ref} · Pending independent authorization</p>
            ) : (
              <Panel title="Confirm disconnection">
                <Review p={disconnectionPreview(bank.id)} />
                <Submit
                  p={disconnectionPreview(bank.id)}
                  reason="Disconnect read-only bank feed"
                  onDone={done}
                />
                <Button onClick={() => change("")}>Cancel</Button>
              </Panel>
            ))}
          {view === "register" && <Statement account={bank.id} />}
          {msg && <p role="status">{msg}</p>}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </Drawer>
  );
}
function Statement({ account }: { account: string }) {
  const q = useResource("statements", [account], statementLines),
    [search, find] = useState(""),
    [state, filter] = useState(""),
    [side, setSide] = useState(""),
    [from, start] = useState(""),
    [to, end] = useState(""),
    [page, go] = useState(0),
    [line, detail] = useState<ImportedLine>();
  const shown = (q.data || []).filter(
    (l) =>
      l.account === account &&
      (!state || l.status === state) &&
      (!side || (side === "Debit" ? l.debit : l.credit) > 0) &&
      (!from || l.date >= from) &&
      (!to || l.date <= to) &&
      (l.description + " " + l.ref)
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const last = Math.max(0, Math.ceil(shown.length / 6) - 1),
    idx = Math.min(last, page);
  return (
    <Panel title="Bank transaction register">
      <div className="wf-grid">
        <Field title="Search statement">
          <input value={search} onChange={(e) => find(e.target.value)} />
        </Field>
        <Field title="From date">
          <input
            type="date"
            value={from}
            onChange={(e) => start(e.target.value)}
          />
        </Field>
        <Field title="To date">
          <input
            type="date"
            min={from}
            value={to}
            onChange={(e) => end(e.target.value)}
          />
        </Field>
        <Choice
          label="Transaction direction"
          blank="All"
          options={["Debit", "Credit"]}
          value={side}
          onChange={setSide}
        />
        <Choice
          label="Matching status"
          blank="All statuses"
          options={["Matched", "Unmatched", "Requires review", "Ignored"]}
          value={state}
          onChange={filter}
        />
      </div>
      {!q.data ? (
        <Load error={q.error} retry={q.refetch} />
      ) : (
        <Table
          headers={[
            "Date / value date",
            "Account",
            "Description",
            "Reference",
            "Debit",
            "Credit",
            "Matching status",
            "Actions",
          ]}
          rows={shown.slice(idx * 6, idx * 6 + 6).map((l) => [
            l.date + " / " + l.valueDate,
            account,
            l.description,
            l.ref,
            money(l.debit),
            money(l.credit),
            l.status + (l.reason ? " · " + l.reason : ""),
            <Button key={l.id} onClick={() => detail(l)}>
              Review {l.id}
            </Button>,
          ])}
        />
      )}
      <div className="actions">
        <Button disabled={!idx} onClick={() => go(idx - 1)}>
          Previous page
        </Button>
        <Button disabled={idx >= last} onClick={() => go(idx + 1)}>
          Next page
        </Button>
      </div>
      {line && <Match line={line} close={() => detail(undefined)} />}
    </Panel>
  );
}
function Match({ line, close }: { line: ImportedLine; close: () => void }) {
  const q = useResource("candidates", [line.id, String(line.version)], () =>
      candidates(line),
    ),
    [selected, pick] = useState(line.matched || ""),
    [notes, setNotes] = useState(""),
    [result, done] = useState(""),
    [error, fail] = useState(""),
    client = useQueryClient();
  async function submit(action: Parameters<typeof reconcile>[2]) {
    try {
      reconcile(line.id, line.version, action, selected, notes);
      done(action + " · development response recorded");
      await refreshSchool(client);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Request failed.");
    }
  }
  return (
    <Drawer title={"Reconcile " + line.id} close={close}>
      <Values
        items={[
          ["Original bank reference", line.ref],
          ["Description", line.description],
          ["Bank amount", money(line.credit || line.debit)],
          ["Status", line.status],
          ["Notes", line.reason || "None"],
        ]}
      />
      {!q.data ? (
        <Load error={q.error} retry={q.refetch} />
      ) : (
        <>
          <fieldset>
            <legend>Candidate financial records</legend>
            {q.data.map((c) => (
              <label key={c.id} className="wf-check">
                <input
                  type="radio"
                  name="candidate"
                  checked={selected === c.id}
                  onChange={() => pick(c.id)}
                />
                {c.ref} · {c.label} · {c.reason}{" "}
                <Link href={c.href}>Open related record</Link>
              </label>
            ))}
            {!q.data.length && <p>No candidates returned.</p>}
          </fieldset>
          <Link href={line.credit ? "/collect-fees" : "/expenditure"}>
            Open {line.credit ? "fee collection" : "expenditure register"}
          </Link>
          <Field title="Reconciliation notes">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
          {!result && (
            <div className="actions">
              {line.status === "Matched" ? (
                <Button
                  disabled={!notes.trim()}
                  onClick={() => submit("Request unmatch")}
                >
                  Request unmatch
                </Button>
              ) : (
                <Button
                  disabled={!selected}
                  onClick={() => submit("Confirm match")}
                >
                  Confirm match
                </Button>
              )}
              <Button
                disabled={!notes.trim()}
                onClick={() => submit("Mark for review")}
              >
                Mark for review
              </Button>
              <Button disabled={!notes.trim()} onClick={() => submit("Ignore")}>
                Ignore with reason
              </Button>
            </div>
          )}
          {result && <p role="status">{result}</p>}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </Drawer>
  );
}
