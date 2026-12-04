"use client";

import { ArrowUp, Check, ChevronDown, Keyboard, LoaderCircle, Mic, MicOff, Minus, Plus, Square, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { applyAssistantActionAction, runAssistantToolAction } from "@/app/buyer/assistant/actions";
import { SnapshotCard } from "@/components/buyer/assistant/snapshot-card";
import type { ApplyResult, ProposalAction } from "@/lib/assistant/snapshots";
import { fillCartsFromVoiceAction, startBuyerVoiceAction } from "@/app/buyer/voice/actions";
import { Button, ForwardArrow } from "@/components/ui/button";
import { useHoldRepeat } from "@/components/ui/use-hold-repeat";
import { PRODUCT_UNITS, type ProductUnit } from "@/lib/catalog/units";
import { isOrderableQuantity, milliToInput, stepDown, stepUp } from "@/lib/quantity";
import { cn } from "@/lib/utils";
import { type LiveOrderLine } from "@/lib/voice/live";
import { useLiveVoice, type LiveSession, type LiveTurn, type LookupRunner } from "@/lib/voice/use-live-voice";
import type { VoiceRef } from "@/lib/voice/order-parse";

type Separator = "." | ",";

export type VoiceSupplier = { name: string; count: number };

type View = "talk" | "review";
export type VoiceLine = LiveOrderLine & { qty: number | null; unitOk: boolean };

/**
 * Where the assistant gets its session and where its lines go. The buyer's own is the default (their orderable products, their carts).
 * The admin test page passes a made-up catalogue and a "nothing is stored" fill, so the same interface can be tried without a buyer.
 */
export type VoiceAdapter = {
  start: () => Promise<{ ok: true; session: LiveSession; refs: Record<string, VoiceRef> } | { ok: false; error: string }>;
  fill: (lines: { productId: string; qtyMilli: number; phrase?: string }[]) => Promise<{ ok: true; skipped: string[] } | { ok: false; error: string }>;
  /** After a clean finish, or "to cart": the buyer goes to the cart, the test page just closes. */
  finish: () => void;
  /** Lookups for the assistant. Without it the assistant has no lookup tools (the admin test page). */
  lookup?: LookupRunner;
  /** Confirm on a proposal card. Without it the buyer's own is used when there is no adapter, and cards cannot be confirmed otherwise. */
  apply?: (action: ProposalAction) => Promise<ApplyResult>;
};

const KNOWN_ERRORS = ["startFailed", "connectionLost", "rate_limited", "not_configured", "no_products", "pending", "invalid"];

/**
 * The full-screen voice assistant. Two views in one dialog: talking (a caption, what was captured, the microphone) and the review
 * of the proposed order. The assistant only proposes; the lines go into the carts and the buyer sends each one through the normal
 * checkout. Layout rule: one column, one rhythm (8px steps), one accent colour, and the same dock in every state.
 */
/** How the assistant was opened: with a typed or tapped command to start from, or straight into listening. */
export type VoiceLaunch = { text?: string; mic?: boolean };

/** A command from outside (the dock, the command bar, a chip). A new `id` is a new command, even with the same words. */
export type AssistantCommand = VoiceLaunch & { id: number };
export type AssistantStatus = { phase: "idle" | "connecting" | "live"; speaking: boolean };

export function VoiceAssistant({
  suppliers,
  onClose,
  adapter,
  launch,
  command,
  onStatus,
  role = "buyer",
}: {
  suppliers: VoiceSupplier[];
  onClose: () => void;
  adapter?: VoiceAdapter;
  launch?: VoiceLaunch;
  command?: AssistantCommand | null;
  onStatus?: (status: AssistantStatus) => void;
  role?: "buyer" | "supplier";
}) {
  const tu = useTranslations("unitNames");
  const locale = useLocale();
  const router = useRouter();
  const separator: Separator = locale === "en" ? "." : ",";
  const unitLabel = (code: string | null) => (code && (PRODUCT_UNITS as readonly string[]).includes(code) ? tu(code as ProductUnit) : (code ?? ""));

  const [refs, setRefs] = useState<Record<string, VoiceRef>>({});
  const use: VoiceAdapter = adapter ?? {
    start: async () => {
      const session = await startBuyerVoiceAction();
      return session.ok ? { ok: true, session, refs: session.refs } : { ok: false, error: session.error };
    },
    fill: (list) => fillCartsFromVoiceAction({ lines: list }),
    finish: () => {
      router.push("/buyer/cart");
      onClose();
    },
  };
  // The assistant knows products by short ids (`p1`); a lookup returns real ids, so they are swapped for the short ones here and
  // dropped when the product is not in this session's catalogue (it can then be opened on screen, not ordered by voice).
  const refsRef = useRef<Record<string, VoiceRef>>({});
  const buyerLookup: LookupRunner = async (name, args) => {
    // A change proposal names its product by the short id; the server wants the real one.
    if (name === "propose_cart_change" && args && typeof args === "object") {
      const given = (args as { product_id?: unknown }).product_id;
      const real = typeof given === "string" ? refsRef.current[given]?.productId : undefined;
      if (real) args = { ...(args as object), product_id: real };
    }
    const result = await runAssistantToolAction({ name, args });
    if (!result.ok) return result;
    const model = result.forModel as { results?: { uuid?: string; id?: string | null; orderable_by_voice?: boolean }[] };
    if (Array.isArray(model.results)) {
      const alias = new Map(Object.entries(refsRef.current).map(([short, ref]) => [ref.productId, short]));
      for (const r of model.results) {
        // In the catalogue: its short id (also valid for set_order). Otherwise the real id, which only the propose tools accept.
        r.id = (r.uuid ? alias.get(r.uuid) : undefined) ?? r.uuid ?? null;
        delete r.uuid;
      }
    }
    return result;
  };
  const voice = useLiveVoice(async () => {
    const started = await use.start();
    if (!started.ok) return { ok: false, error: started.error };
    setRefs(started.refs);
    refsRef.current = started.refs;
    return { ok: true, session: started.session };
  }, adapter ? adapter.lookup : buyerLookup);

  // Opened from the command bar: a typed or tapped command is sent at once (no microphone permission), a mic tap starts listening.
  const launched = useRef(false);
  useEffect(() => {
    if (launched.current || !launch) return;
    launched.current = true;
    if (launch.text) {
      micOn.current = false;
      void voice.start({ mic: false });
      voice.sendText(launch.text);
    } else if (launch.mic) void voice.start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A command from the dock or a chip while the assistant is already mounted (its session and thread outlive the panel).
  const micOn = useRef(true);
  const lastCommand = useRef<number | null>(null);
  useEffect(() => {
    if (!command || lastCommand.current === command.id) return;
    lastCommand.current = command.id;
    if (command.text) {
      if (voice.phase === "idle") {
        micOn.current = false;
        void voice.start({ mic: false });
      }
      voice.sendText(command.text);
    } else if (command.mic) startMic();
  }, [command?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    onStatus?.({ phase: voice.phase === "live" ? "live" : voice.phase === "connecting" ? "connecting" : "idle", speaking: voice.speaking });
  }, [voice.phase, voice.speaking]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The microphone on. A session opened by typing has none, so it is closed and a listening one takes its place (the thread stays). */
  function startMic() {
    if (voice.phase === "live" && !micOn.current) voice.stop();
    if (voice.phase === "live" && micOn.current) return;
    micOn.current = true;
    void voice.start();
  }

  const [view, setView] = useState<View>("talk");
  const [lines, setLines] = useState<VoiceLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [fillError, setFillError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[] | null>(null);

  const live = voice.phase === "live";
  const connecting = voice.phase === "connecting";
  const blocked = voice.error === "micDenied";
  const errorKey = voice.error && !blocked ? (KNOWN_ERRORS.includes(voice.error) ? voice.error : "unknown") : null;

  function finish() {
    const captured = voice.order;
    voice.stop();
    if (captured.length === 0) return;
    setLines(captured.map((l) => ({ ...l, qty: l.quantityMilli, unitOk: l.unitCheck !== "mismatch" })));
    setSkipped(null);
    setFillError(null);
    setView("review");
  }

  async function confirm() {
    setBusy(true);
    setFillError(null);
    const result = await use.fill(lines.filter((l) => l.qty !== null).map((l) => ({ productId: refs[l.productId].productId, qtyMilli: l.qty as number, phrase: l.spokenName ?? undefined })));
    setBusy(false);
    if (!result.ok) return setFillError(KNOWN_ERRORS.includes(result.error) ? result.error : "unknown");
    if (result.skipped.length === 0) done();
    else setSkipped(result.skipped);
  }

  /** After the lines went into the carts: go where the adapter says, and leave the review behind (the thread stays). */
  function done() {
    use.finish();
    setView("talk");
    setLines([]);
  }

  if (view === "review") {
    return (
      <VoiceReview
        lines={lines}
        setLines={setLines}
        refs={refs}
        busy={busy}
        skipped={skipped}
        errorKey={fillError}
        onConfirm={() => void confirm()}
        onToCart={done}
        onClose={onClose}
        unitLabel={unitLabel}
        separator={separator}
      />
    );
  }

  return (
    <TalkView
      suppliers={suppliers}
      role={role}
      connecting={connecting}
      live={live}
      speaking={voice.speaking}
      turns={voice.turns}
      order={voice.order}
      levels={voice.levels}
      blocked={blocked}
      errorKey={errorKey}
      onStart={startMic}
      micOn={live && micOn.current}
      onInterrupt={voice.interrupt}
      onTypeInstead={() => {
        voice.clearError();
        micOn.current = false;
        void voice.start({ mic: false });
      }}
      onChoose={(label) => {
        if (voice.phase === "idle") {
          micOn.current = false;
          void voice.start({ mic: false });
        }
        voice.sendText(label);
      }}
      onApply={adapter ? adapter.apply : applyAssistantActionAction}
      onSendText={(text) => {
        // Typing needs no microphone: a session started by a typed line asks for no permission.
        if (voice.phase === "idle") {
          micOn.current = false;
          void voice.start({ mic: false });
        }
        voice.sendText(text);
      }}
      onRetry={() => {
        voice.clearError();
        startMic();
      }}
      onFinish={finish}
      onClose={onClose}
      unitLabel={unitLabel}
      separator={separator}
    />
  );
}

type TalkProps = {
  suppliers: VoiceSupplier[];
  role?: "buyer" | "supplier";
  connecting: boolean;
  live: boolean;
  speaking: boolean;
  turns: LiveTurn[];
  order: LiveOrderLine[];
  levels: number[];
  blocked: boolean;
  errorKey: string | null;
  onStart: () => void;
  /** The microphone is in use (a typing-only session does not count): the speak button is then off. */
  micOn?: boolean;
  /** Cuts the assistant off while it is speaking. */
  onInterrupt?: () => void;
  /** From the "microphone is off" screen: carry on by typing instead. */
  onTypeInstead?: () => void;
  /** A command typed instead of spoken. Without it the Type button is not shown. */
  onSendText?: (text: string) => void;
  /** A button on a "choices" card was tapped: the label goes to the assistant as what the buyer said. */
  onChoose?: (label: string) => void;
  /** Confirm on a proposal card. Without it proposal cards cannot be confirmed (the admin test page has none). */
  onApply?: (action: ProposalAction) => Promise<ApplyResult>;
  onRetry: () => void;
  onFinish: () => void;
  onClose: () => void;
  unitLabel: (code: string | null) => string;
  separator: Separator;
};

/** The talking view, as plain props so a fixture can render it without a microphone or a socket. */
export function TalkView({ suppliers, role = "buyer", connecting, live, speaking, turns, order, levels, blocked, errorKey, onStart, micOn = live, onInterrupt, onTypeInstead, onSendText, onChoose, onApply, onRetry, onFinish, onClose, unitLabel, separator }: TalkProps) {
  const t = useTranslations("buyer.voice");
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const scroller = useRef<HTMLDivElement>(null);

  // Whatever the assistant shows is brought into view: a card is scrolled to its top (so it is read from the start, even when it is
  // tall), plain text and everything else to the bottom. Reduced motion jumps instead of gliding.
  const lastView = turns[turns.length - 1]?.view ?? turns[turns.length - 2]?.view;
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const bottom = el.scrollHeight - el.clientHeight;
    const cards = el.querySelectorAll<HTMLElement>("[data-card]");
    const card = lastView ? cards[cards.length - 1] : undefined;
    const top = card ? Math.max(0, card.offsetTop - 8) : bottom;
    el.scrollTo({ top: Math.max(0, Math.min(top, bottom)), behavior });
  }, [turns, order.length, typing, lastView]);
  const flagged = order.filter((l) => l.unitCheck === "mismatch" || l.quantityMilli === null).length;
  const shown = turns.slice(-14);
  const lastIndex = shown.findLastIndex((x) => !x.view);

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-end px-4 pt-3 [padding-top:max(0.75rem,env(safe-area-inset-top))]">
        <IconButton label={t("collapse")} onClick={onClose}>
          <ChevronDown aria-hidden />
        </IconButton>
      </header>

      <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-2">
        {blocked ? (
          <Blocked onRetry={onRetry} onTypeInstead={onTypeInstead ? () => { onTypeInstead(); setTyping(true); } : undefined} onClose={onClose} />
        ) : !live && !connecting && turns.length === 0 ? (
          <Intro suppliers={suppliers} role={role} />
        ) : (
          <div className="space-y-8">
            <div aria-live="polite" className="space-y-3">
              {shown.length === 0 ? <p className="text-xl text-muted-foreground">{t("listening")}</p> : null}
              {shown.map((turn, i) =>
                turn.view ? (
                  <div key={turns.length - shown.length + i} data-card>
                    <SnapshotCard view={turn.view} onChoose={onChoose} onApply={onApply} />
                  </div>
                ) : (
                <p
                  key={turns.length - shown.length + i}
                  className={cn(
                    "text-balance text-xl leading-snug",
                    i === lastIndex ? "font-semibold text-foreground" : "font-normal text-muted-foreground",
                    turn.who === "assistant" && i === lastIndex && "text-brand",
                  )}
                >
                  {turn.text}
                </p>
                ),
              )}
            </div>
            <Ledger lines={order} unitLabel={unitLabel} separator={separator} />
            {flagged > 0 ? (
              <p role="status" className="mt-3 flex items-start gap-2 rounded-2xl bg-[var(--status-amber-bg)] px-4 py-3 text-sm text-[var(--status-amber-fg)]">
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                {t("proposalFlagged", { count: flagged })}
              </p>
            ) : null}
          </div>
        )}
        {errorKey ? (
          <p role="alert" className="mt-6 flex items-start gap-2 text-sm text-destructive">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t(`errors.${errorKey}`)}
          </p>
        ) : null}
      </div>

      {!blocked ? (
        <footer className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
          {order.length > 0 ? (
            <div className="mb-3 space-y-2">
              <Button className="w-full" size="lg" onClick={onFinish}>
                {t("reviewCart")}
                <ForwardArrow />
              </Button>
              <p className="text-center text-sm text-muted-foreground">{t("proposalNote")}</p>
            </div>
          ) : null}
          {typing && onSendText ? (
            <form
              className="mb-2 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.trim()) return;
                onSendText(draft);
                setDraft("");
              }}
            >
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={300}
                placeholder={t("textPlaceholder")}
                aria-label={t("textPlaceholder")}
                className="min-h-12 min-w-0 flex-1 rounded-full border border-input bg-surface px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
              />
              <button type="submit" aria-label={t("textSend")} className={cn(ringButton, "size-12 bg-brand text-brand-foreground")}>
                <ArrowUp aria-hidden />
              </button>
            </form>
          ) : null}
          <div style={{ viewTransitionName: "assistant-bar" }} className="flex items-center gap-2">
            {onSendText ? (
              <button type="button" onClick={() => setTyping((v) => !v)} aria-label={t("text")} aria-pressed={typing} className={cn(ringButton, typing && "border-brand text-brand")}>
                <Keyboard aria-hidden />
              </button>
            ) : (
              <Link href="/buyer/search" onClick={onClose} aria-label={t("text")} className={ringButton}>
                <Keyboard aria-hidden />
              </Link>
            )}
            <StatePill
              levels={levels}
              connecting={connecting}
              live={live}
              micOn={micOn}
              speaking={speaking}
              onStart={onStart}
              label={connecting ? t("connecting") : speaking ? t("answering") : micOn ? t("listening") : live ? t("textOnly") : t("speak")}
              speakLabel={t("speak")}
            />
            {speaking && onInterrupt ? (
              <button type="button" onClick={onInterrupt} aria-label={t("stop")} className={ringButton}>
                <Square aria-hidden className="size-5 fill-current" />
              </button>
            ) : live && order.length === 0 ? (
              <button type="button" onClick={onFinish} aria-label={t("finish")} className={ringButton}>
                <Check aria-hidden />
              </button>
            ) : (
              <span aria-hidden className="size-14 shrink-0" />
            )}
          </div>
        </footer>
      ) : null}
    </div>
  );
}

const ringButton =
  "inline-flex size-14 items-center justify-center rounded-full border border-input bg-surface text-foreground transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand active:scale-95 motion-reduce:active:scale-100 [&_svg]:size-5";

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={cn(ringButton, "size-11")}>
      {children}
    </button>
  );
}

/**
 * The middle of the bottom bar, like Gemini's: one wide pill that shows what the assistant is doing. Listening draws the level of your
 * voice, answering draws moving bars, and when nothing is running it is the "speak" button. The state is also read out through its label.
 */
function StatePill({
  levels,
  connecting,
  live,
  micOn,
  speaking,
  onStart,
  label,
  speakLabel,
}: {
  levels: number[];
  connecting: boolean;
  live: boolean;
  micOn: boolean;
  speaking: boolean;
  onStart: () => void;
  label: string;
  speakLabel: string;
}) {
  const bars = levels.slice(-28);
  return (
    <button
      type="button"
      onClick={onStart}
      disabled={micOn || connecting}
      aria-label={micOn || connecting ? label : speakLabel}
      className={cn(
        "relative flex h-14 min-w-0 flex-1 items-center justify-center gap-3 overflow-hidden rounded-full border px-4 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-default",
        micOn || speaking ? "border-brand/40 bg-brand-soft text-brand" : "border-input bg-brand text-brand-foreground",
      )}
    >
      <span role="status" className="sr-only">{label}</span>
      {connecting ? (
        <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
      ) : speaking ? (
        <span aria-hidden className="flex h-8 items-center gap-1">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <span key={i} className="w-1 animate-pulse rounded-full bg-brand motion-reduce:animate-none" style={{ height: `${10 + ((i * 7) % 5) * 5}px`, animationDelay: `${i * 90}ms` }} />
          ))}
        </span>
      ) : micOn ? (
        <span aria-hidden className="flex h-8 w-full items-center justify-between">
          {bars.map((level, i) => (
            <span key={i} className="w-[3px] rounded-full bg-brand" style={{ height: `${Math.max(3, Math.round(level * 32))}px` }} />
          ))}
        </span>
      ) : (
        <>
          <Mic aria-hidden className="size-5 shrink-0" />
          <span className="truncate font-semibold">{live ? label : speakLabel}</span>
        </>
      )}
    </button>
  );
}

function Intro({ suppliers, role }: { suppliers: VoiceSupplier[]; role: "buyer" | "supplier" }) {
  const t = useTranslations("buyer.voice");
  const examples = t.raw(role === "supplier" ? "supplierExamples" : "examples") as string[];
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h2 className="text-balance text-[1.75rem] font-semibold leading-tight">{role === "supplier" ? t("supplierTitle") : t("title")}</h2>
        <p className="text-base text-muted-foreground">{role === "supplier" ? t("supplierLead") : t("lead")}</p>
      </div>
      {role === "buyer" ? <section aria-labelledby="voice-suppliers" className="glass px-4 py-1">
        <h3 id="voice-suppliers" className="sr-only">{t("suppliersTitle")}</h3>
        <ul>
          {suppliers.map((s) => (
            <li key={s.name} className="flex items-baseline justify-between gap-4 py-3">
              <span className="min-w-0 font-semibold">{s.name}</span>
              <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{t("productCount", { count: s.count })}</span>
            </li>
          ))}
        </ul>
      </section> : null}
      <section aria-labelledby="voice-examples" className="glass px-4 py-1">
        <h3 id="voice-examples" className="sr-only">{t("examplesTitle")}</h3>
        <ul>
          {examples.map((e) => (
            <li key={e} className="py-2.5 text-muted-foreground">{e}</li>
          ))}
        </ul>
      </section>
      <p className="text-sm text-muted-foreground">{t("privacy")}</p>
    </div>
  );
}

function Blocked({ onRetry, onTypeInstead, onClose }: { onRetry: () => void; onTypeInstead?: () => void; onClose: () => void }) {
  const t = useTranslations("buyer.voice");
  return (
    <div className="space-y-8">
      <MicOff aria-hidden className="size-8 text-destructive" />
      <div className="space-y-3">
        <h2 className="text-balance text-[2rem] font-semibold leading-tight">{t("blocked.title")}</h2>
        <p className="text-base text-muted-foreground">{t("blocked.body")}</p>
      </div>
      <ol className="list-decimal space-y-3 pl-6 marker:text-muted-foreground">
        <li>{t("blocked.step1")}</li>
        <li>{t("blocked.step2")}</li>
        <li>{t("blocked.step3")}</li>
      </ol>
      <div className="space-y-2">
        <Button type="button" size="lg" className="w-full" onClick={onRetry}>
          {t("blocked.retry")}
        </Button>
        {onTypeInstead ? (
          <Button type="button" variant="outline" size="lg" className="w-full" onClick={onTypeInstead}>
            {t("blocked.typeInstead")}
          </Button>
        ) : (
          <Button asChild variant="outline" size="lg" className="w-full">
            <Link href="/buyer/search" onClick={onClose}>{t("blocked.typeInstead")}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}

function groupBySupplier<T extends { supplierName: string | null }>(items: T[]): { name: string | null; items: T[] }[] {
  const groups: { name: string | null; items: T[] }[] = [];
  for (const item of items) {
    const group = groups.find((g) => g.name === item.supplierName);
    if (group) group.items.push(item);
    else groups.push({ name: item.supplierName, items: [item] });
  }
  return groups;
}

/** What has been captured so far; folded away by default so the caption keeps the screen. */
function Ledger({ lines, unitLabel, separator }: { lines: LiveOrderLine[]; unitLabel: (code: string | null) => string; separator: Separator }) {
  const t = useTranslations("buyer.voice");
  const [open, setOpen] = useState(true);
  const groups = useMemo(() => groupBySupplier(lines), [lines]);
  if (lines.length === 0) return null;
  return (
    <section className="glass px-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-sm font-semibold"
      >
        {t("captured", { count: lines.length })}
        <ChevronDown aria-hidden className={cn("size-4 transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      {open ? (
        <div className="space-y-4 pb-2 pt-1">
          {groups.map((g) => (
            <div key={g.name ?? ""}>
              {g.name ? <p className="text-sm text-muted-foreground">{g.name}</p> : null}
              <ul>
                {g.items.map((l) => (
                  <li key={l.productId} className="flex items-baseline justify-between gap-4 py-2">
                    <span className="min-w-0">{l.productName}</span>
                    <span className="shrink-0 tabular-nums">
                      {l.quantityMilli === null ? "?" : milliToInput(l.quantityMilli, separator)} {unitLabel(l.unitCheck === "mismatch" ? l.spokenUnit : l.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

type Issue = { text: string; fixLabel: string; fix: Partial<Pick<VoiceLine, "qty" | "unitOk">> };

/** The review: one pane per supplier, the unit beside the quantity, a problem shown under its own row, and a summary and button that say what is left. */
export function VoiceReview({
  lines,
  setLines,
  refs,
  busy,
  skipped,
  errorKey,
  onConfirm,
  onToCart,
  onClose,
  unitLabel,
  separator,
}: {
  lines: VoiceLine[];
  setLines: React.Dispatch<React.SetStateAction<VoiceLine[]>>;
  refs: Record<string, VoiceRef>;
  busy: boolean;
  skipped: string[] | null;
  errorKey: string | null;
  onConfirm: () => void;
  onToCart: () => void;
  onClose: () => void;
  unitLabel: (code: string | null) => string;
  separator: Separator;
}) {
  const t = useTranslations("buyer.voice");
  const groups = groupBySupplier(lines);

  const issueOf = (line: VoiceLine): Issue | null => {
    const ref = refs[line.productId];
    if (!ref) return null;
    const fix = (quantity: number) => t("review.fixUnit", { quantity: milliToInput(quantity, separator), unit: unitLabel(line.catalogUnit) });
    if (!line.unitOk) {
      return line.qty === null ? null : { text: t("review.unitMismatch"), fixLabel: fix(line.qty), fix: { unitOk: true } };
    }
    if (line.qty === null) return { text: t("review.needsQuantity"), fixLabel: fix(ref.minMilli), fix: { qty: ref.minMilli } };
    if (!isOrderableQuantity(line.qty, ref.minMilli, ref.stepMilli)) {
      const steps = Math.max(0, Math.round((line.qty - ref.minMilli) / ref.stepMilli));
      const nearest = ref.minMilli + steps * ref.stepMilli;
      return { text: t("review.badQuantity"), fixLabel: fix(nearest), fix: { qty: nearest } };
    }
    return null;
  };
  const patch = (id: string, change: Partial<VoiceLine> | null) =>
    setLines((all) => (change === null ? all.filter((l) => l.productId !== id) : all.map((l) => (l.productId === id ? { ...l, ...change } : l))));
  const open = lines.filter((l) => issueOf(l) !== null).length;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start justify-between gap-4 px-6 pt-6">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold leading-tight">{t("review.title")}</h2>
          {lines.length > 0 ? <p className="mt-1 text-sm text-muted-foreground">{t("review.meta", { suppliers: groups.length, count: lines.length })}</p> : null}
          {lines.length > 0 ? (
            open > 0 ? (
              <p role="status" className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-600/35 bg-amber-500/10 px-3 py-1 text-sm font-semibold text-amber-800 dark:border-amber-400/35 dark:text-amber-300">
                <TriangleAlert aria-hidden className="size-3.5" />
                {t("review.needFix", { count: open })}
              </p>
            ) : (
              <p role="status" className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-green-600/30 bg-green-500/10 px-3 py-1 text-sm font-semibold text-green-800 dark:border-green-400/30 dark:text-green-300">
                <Check aria-hidden className="size-3.5" />
                {t("review.ready")}
              </p>
            )
          ) : null}
        </div>
        <IconButton label={t("close")} onClick={onClose}>
          <X aria-hidden />
        </IconButton>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 pb-4 pt-4">
        {lines.length === 0 ? <p className="text-muted-foreground">{t("review.empty")}</p> : null}
        {groups.map((g) => (
          <section key={g.name ?? ""} aria-label={g.name ?? undefined} className="glass overflow-hidden">
            <div className="flex items-baseline justify-between gap-4 px-4 py-3">
              <h3 className="min-w-0 font-semibold">{g.name}</h3>
              <p className="shrink-0 text-sm tabular-nums text-muted-foreground">{t("review.linesOf", { count: g.items.length })}</p>
            </div>
            <ul>
              {g.items.map((line) => {
                const ref = refs[line.productId];
                const issue = issueOf(line);
                // While the unit is not settled the quantity is shown in the unit that was said.
                const shownUnit = line.unitOk ? line.catalogUnit : (line.spokenUnit ?? line.catalogUnit);
                return (
                  <li key={line.productId} className={cn(issue && "bg-destructive/5 shadow-[inset_3px_0_0_var(--destructive)]")}>
                    <div className="flex items-center gap-3 px-4 py-2.5">
                      <p className="min-w-0 flex-1 font-semibold leading-snug">{line.productName}</p>
                      <div className="flex shrink-0 items-center">
                        <Stepper
                          label={t("review.decrease", { name: line.productName })}
                          onClick={() => {
                            const next = line.qty === null || !ref ? 0 : stepDown(line.qty, ref.minMilli, ref.stepMilli);
                            patch(line.productId, next === 0 ? null : { qty: next });
                          }}
                          onRepeat={() => {
                            const next = line.qty === null || !ref ? 0 : stepDown(line.qty, ref.minMilli, ref.stepMilli);
                            patch(line.productId, next === 0 ? null : { qty: next });
                            return next > 0;
                          }}
                        >
                          <Minus aria-hidden />
                        </Stepper>
                        <span className="flex min-w-[4.5rem] flex-col items-center px-1 text-center font-semibold leading-tight tabular-nums">
                          {line.qty === null ? "?" : milliToInput(line.qty, separator)}
                          <small className="text-sm font-normal text-muted-foreground">{unitLabel(shownUnit)}</small>
                        </span>
                        <Stepper
                          label={t("review.increase", { name: line.productName })}
                          onClick={() => ref && patch(line.productId, { qty: stepUp(line.qty ?? 0, ref.minMilli, ref.stepMilli), unitOk: true })}
                          onRepeat={() => {
                            if (!ref) return false;
                            patch(line.productId, { qty: stepUp(line.qty ?? 0, ref.minMilli, ref.stepMilli), unitOk: true });
                            return true;
                          }}
                        >
                          <Plus aria-hidden />
                        </Stepper>
                      </div>
                    </div>
                    {issue ? (
                      <div role="alert" className="flex items-center justify-between gap-3 px-4 pb-2.5 text-sm text-destructive">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <TriangleAlert aria-hidden className="size-3.5 shrink-0" />
                          {issue.text}
                        </span>
                        <button
                          type="button"
                          onClick={() => patch(line.productId, issue.fix)}
                          className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border border-input bg-[var(--glass-strong)] px-3 font-semibold text-foreground hover:bg-muted"
                        >
                          {issue.fixLabel}
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <footer className="space-y-2 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2">
        {errorKey ? (
          <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t(`errors.${errorKey}`)}
          </p>
        ) : null}
        {skipped ? (
          <div className="space-y-3">
            <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t("review.skipped", { names: skipped.join(", ") })}
            </p>
            <Button type="button" size="lg" className="w-full" onClick={onToCart}>
              {t("review.toCart")}
            </Button>
          </div>
        ) : (
          <>
            <Button type="button" size="lg" className="w-full" loading={busy} onClick={onConfirm} disabled={lines.length === 0 || open > 0}>
              {t("review.confirm")}
              {open === 0 && lines.length > 0 ? <span className="font-normal opacity-70">· {lines.length}</span> : null}
              <ForwardArrow />
            </Button>
            <p className="text-center text-sm text-muted-foreground">{open > 0 ? t("review.fixFirst") : t("review.confirmNote")}</p>
          </>
        )}
      </footer>
    </div>
  );
}

function Stepper({ label, onClick, onRepeat, children }: { label: string; onClick: () => void; onRepeat: () => boolean; children: React.ReactNode }) {
  // The tap area is 44px; the visible circle is 34px so a row stays slim. Holding the button repeats the step.
  const { swallowClick, ...hold } = useHoldRepeat(onRepeat);
  return (
    <button
      type="button"
      onClick={() => {
        if (swallowClick()) return;
        onClick();
      }}
      {...hold}
      aria-label={label}
      className="group inline-flex size-11 select-none items-center [-webkit-touch-callout:none] justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand [&_svg]:size-4"
    >
      <span className="grid size-[34px] place-items-center rounded-full border border-input bg-[var(--glass-strong)] transition-transform group-hover:bg-muted group-active:scale-95 motion-reduce:group-active:scale-100">
        {children}
      </span>
    </button>
  );
}
