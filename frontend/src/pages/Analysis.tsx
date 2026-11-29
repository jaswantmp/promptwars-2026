import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Check, CircleCheck, FileSearch, LoaderCircle, RotateCcw } from "lucide-react";
import type { OfferRecord, SampleKey, UploadMeta } from "@/lib/types";
import { DEMO_UPLOAD_NOTE, SAMPLE_CHOICES, SAMPLE_DESCRIPTIONS, SAMPLES } from "@/lib/samples";
import { formatINR } from "@/lib/format";
import { useDemo } from "@/state/DemoStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Notice, PageHeader, Panel } from "@/components/og/Primitives";
import { FileDrop } from "@/components/og/FileDrop";
import { FindingCard } from "@/components/og/FindingCard";
import { ComparisonBadge, IssuerBadge, RiskBadge } from "@/components/og/StatusBadge";
import { cn } from "@/lib/utils";

const STEPS = ["Reading document", "Extracting fields", "Checking compensation", "Comparing related records", "Preparing findings"];
const ACCEPT = "application/pdf,image/*";

export default function Analysis() {
  const { actions } = useDemo();
  const navigate = useNavigate();
  const [file, setFile] = useState<UploadMeta | null>(null);
  const [sample, setSample] = useState<SampleKey>("genuine");
  const [sender, setSender] = useState("");
  const [emailText, setEmailText] = useState("");
  const [step, setStep] = useState<number | null>(null);
  const [result, setResult] = useState<OfferRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const committed = useRef(false);

  const running = step !== null && step < STEPS.length;

  useEffect(() => {
    if (step === null) return;
    if (step < STEPS.length) {
      const t = window.setTimeout(() => setStep((s) => (s === null ? s : s + 1)), 450);
      return () => window.clearTimeout(t);
    }
    if (!committed.current) {
      committed.current = true;
      void actions
        .analyzeOffer({ sampleKey: file ? "genuine" : sample, file, senderEmail: sender, emailText })
        .then((record) => {
          setResult(record);
          setErrorMsg(null);
          toast.success(`Analysis complete — ${record.id} created`);
        })
        .catch((err) => {
          setStep(null);
          const msg = err instanceof Error ? err.message : "Failed to analyze offer.";
          setErrorMsg(msg);
          toast.error(msg);
        });
    }
  }, [step, actions, file, sample, sender, emailText]);

  const addFile = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (!(f.type === "application/pdf" || f.type.startsWith("image/") || /\.(pdf|png|jpe?g|webp|heic)$/i.test(f.name))) {
      toast.error("Please choose a PDF or image file.");
      return;
    }
    setFile({ name: f.name, type: f.type, size: f.size });
    setSample("genuine");
  };

  const run = () => {
    committed.current = false;
    setErrorMsg(null);
    setResult(null);
    setStep(0);
  };

  const reset = () => {
    setStep(null);
    setErrorMsg(null);
    setResult(null);
    setFile(null);
    setSender("");
    setEmailText("");
  };

  return (
    <div>
      <PageHeader
        eyebrow="Verify"
        title="Offer Analysis"
        description="Upload an offer letter or choose a synthetic sample. Rules-based checks, simulated AI-style analysis and deterministic comparison produce an Offer Trust Record."
      />
      <Notice tone="amber" className="mb-6" testId="analysis-simulation-notice">
        This frontend-only prototype does not parse PDFs or run AI. Every result comes from deterministic logic over synthetic sample documents. Uploaded files are mapped to the Genuine Offer sample; only the filename, type and size are used.
      </Notice>

      {errorMsg && (
        <Notice tone="red" className="mb-4" testId="analysis-error-notice">
          {errorMsg}
        </Notice>
      )}
      <div className="grid gap-6 xl:grid-cols-5">
        <div className="space-y-6 xl:col-span-3">
          <Panel title="1. Offer document" description="PDF or image files (upload UI only)">
            <FileDrop
              testId="offer-upload"
              files={file ? [file] : []}
              accept={ACCEPT}
              hint="PDF, PNG, JPG or WEBP"
              onAdd={addFile}
              onRemove={() => setFile(null)}
            />
            {file && (
              <Notice tone="blue" className="mt-3" testId="upload-mapping-note">
                {DEMO_UPLOAD_NOTE}
              </Notice>
            )}
          </Panel>

          <Panel title="2. Or choose a sample document" description="Each sample produces its own deterministic analysis">
            <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
              {SAMPLE_CHOICES.map((k) => {
                const active = !file && sample === k;
                return (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={!!file || running}
                    data-testid={`sample-option-${k}`}
                    onClick={() => setSample(k)}
                    className={cn(
                      "rounded-md border px-3.5 py-3 text-left transition-[border-color,background-color] duration-150 disabled:cursor-not-allowed disabled:opacity-50",
                      active ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600" : "border-slate-200 bg-white hover:border-slate-300",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{SAMPLES[k].label}</span>
                      {active && <Check className="size-4 text-blue-700" />}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">{SAMPLE_DESCRIPTIONS[k]}</span>
                  </button>
                );
              })}
            </div>
            {file && <p className="mt-2 text-xs text-slate-500">Sample selection is disabled while a file is attached — the file is mapped to the Genuine Offer sample.</p>}
          </Panel>

          <Panel title="3. Optional context" description="Sender address and email text are scanned by the same rules">
            <div className="grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="sender">Sender email or domain</Label>
                <Input id="sender" data-testid="analysis-sender-input" value={sender} onChange={(e) => setSender(e.target.value)} placeholder="e.g. hr@northstar.example" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="email-text">Email text</Label>
                <Textarea id="email-text" data-testid="analysis-email-text" value={emailText} onChange={(e) => setEmailText(e.target.value)} rows={3} placeholder="Paste the message that came with the offer (optional)" />
              </div>
            </div>
          </Panel>
        </div>

        <div className="xl:col-span-2">
          <Panel title="Analysis" className="xl:sticky xl:top-28" testId="analysis-result-panel">
            {step === null ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-600">
                  Ready to analyse: <span className="font-semibold text-slate-900">{file ? file.name : SAMPLES[sample].label}</span>
                </p>
                <Button className="w-full" data-testid="run-analysis-button" onClick={run}>
                  <FileSearch className="size-4" /> Run analysis
                </Button>
              </div>
            ) : (
              <div className="space-y-5">
                <ol data-testid="analysis-progress" className="space-y-2">
                  {STEPS.map((s, i) => {
                    const done = step > i;
                    const active = step === i;
                    return (
                      <li key={s} data-testid={`analysis-step-${i}`} className="flex items-center gap-2.5 text-sm">
                        <span className={cn("flex size-6 items-center justify-center rounded-full border", done ? "border-green-600 bg-green-600 text-white" : active ? "border-blue-600 text-blue-700" : "border-slate-300 text-slate-400")}>
                          {done ? <Check className="size-3.5" /> : active ? <LoaderCircle className="size-3.5 animate-spin" /> : <span className="text-[11px]">{i + 1}</span>}
                        </span>
                        <span className={done || active ? "font-medium text-slate-900" : "text-slate-400"}>{s}</span>
                      </li>
                    );
                  })}
                </ol>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full bg-blue-700 transition-[width] duration-500 ease-out" style={{ width: `${(Math.min(step, STEPS.length) / STEPS.length) * 100}%` }} />
                </div>
                {result && (
                  <div data-testid="analysis-result" className="space-y-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-green-800">
                      <CircleCheck className="size-4" /> {result.id} created
                    </div>
                    {result.demoNote && <Notice tone="blue" testId="analysis-demo-note">{result.demoNote}</Notice>}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-md border border-slate-200 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Issuer status</p>
                        <div className="mt-1.5"><IssuerBadge status={result.issuerStatus} testId="result-issuer-badge" /></div>
                      </div>
                      <div className="rounded-md border border-slate-200 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">AI risk</p>
                        <div className="mt-1.5"><RiskBadge level={result.aiRisk} testId="result-risk-badge" /></div>
                      </div>
                    </div>
                    <p className="text-sm text-slate-700">
                      {result.fields.offerId} · {result.fields.company} · {result.fields.candidate} · CTC {formatINR(result.fields.ctc)}
                    </p>
                    {result.comparisons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {result.comparisons.map((c) => (
                          <ComparisonBadge key={c.relatedRecordId} kind={c.kind} />
                        ))}
                      </div>
                    )}
                    <div className="space-y-2">
                      {result.findings.filter((f) => f.severity !== "Info").slice(0, 3).map((f) => (
                        <FindingCard key={f.id} finding={f} />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button data-testid="open-trust-record-button" onClick={() => navigate(`/offers/${result.id}`)}>
                        Open Offer Trust Record
                      </Button>
                      <Button variant="outline" data-testid="analyse-another-button" onClick={reset}>
                        <RotateCcw className="size-4" /> Analyse another
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
