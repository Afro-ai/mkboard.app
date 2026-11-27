import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Circle, Cpu, Loader2, MinusCircle, Play, Send, Sparkles } from "lucide-react";
import { SCENE_JOB_CATEGORIES, type SceneJob, type SceneJobCategory, type SceneJobGpu } from "../../../shared";
import type { Translator } from "../i18n";

// ── Jobs: the control surface inside MkBoard ──────────────────────────────────
// Pick a category and type a topic; the main process drafts the scene skeleton,
// probes the NVIDIA host, builds the storyboard, and validates it. Every step is
// reported here, errors included, and the Tailscale mirror reads the same store.
type Props = {
  t: Translator;
  onOpenProject: (projectId: string) => void;
};

const STATE_PILL: Record<SceneJob["state"], string> = {
  queued: "jobs-pill queued",
  running: "jobs-pill running",
  done: "jobs-pill done",
  error: "jobs-pill error"
};

function StepIcon({ state }: { state: SceneJob["steps"][number]["state"] }) {
  if (state === "done") return <CheckCircle2 className="jobs-step-icon done" aria-hidden="true" />;
  if (state === "running") return <Loader2 className="jobs-step-icon running" aria-hidden="true" />;
  if (state === "error") return <AlertCircle className="jobs-step-icon error" aria-hidden="true" />;
  if (state === "skipped") return <MinusCircle className="jobs-step-icon skipped" aria-hidden="true" />;
  return <Circle className="jobs-step-icon" aria-hidden="true" />;
}

export function JobsScreen({ t, onOpenProject }: Props) {
  const [jobs, setJobs] = useState<SceneJob[]>([]);
  const [gpu, setGpu] = useState<SceneJobGpu | null>(null);
  const [topic, setTopic] = useState("");
  const [category, setCategory] = useState<SceneJobCategory>(
    () => (localStorage.getItem("mkboard.jobs.category") as SceneJobCategory) || "listening"
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const snapshot = await window.mkboard.listSceneJobs();
      setJobs(snapshot.jobs);
      if (snapshot.gpu) setGpu(snapshot.gpu);
    } catch (nextError) {
      setError(String((nextError as Error)?.message ?? nextError));
    }
  }, []);

  // The GPU probe can take a few seconds when a host is off: never let it hold the list.
  const probeGpu = useCallback(async () => {
    try {
      setGpu(await window.mkboard.probeSceneGpu());
    } catch {
      setGpu(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
    void probeGpu();
    const off = window.mkboard.onSceneJobsChanged((next) => setJobs(next));
    // The GPU probe is cheap but not free: check it on a slow beat while the screen is open.
    const timer = setInterval(() => void refresh(), 10000);
    const gpuTimer = setInterval(() => void probeGpu(), 60000);
    return () => {
      off();
      clearInterval(timer);
      clearInterval(gpuTimer);
    };
  }, [refresh]);

  async function start() {
    const trimmed = topic.trim();
    if (!trimmed) return;
    setBusy(true);
    setError("");
    try {
      const snapshot = await window.mkboard.addSceneJob({ topic: trimmed, category });
      setJobs(snapshot.jobs);
      setTopic("");
    } catch (nextError) {
      setError(String((nextError as Error)?.message ?? nextError));
    } finally {
      setBusy(false);
    }
  }

  async function runNow(jobId: string) {
    setBusy(true);
    try {
      const snapshot = await window.mkboard.runSceneJob(jobId);
      setJobs(snapshot.jobs);
      if (snapshot.gpu) setGpu(snapshot.gpu);
    } catch (nextError) {
      setError(String((nextError as Error)?.message ?? nextError));
    } finally {
      setBusy(false);
    }
  }

  function pickCategory(next: SceneJobCategory) {
    setCategory(next);
    localStorage.setItem("mkboard.jobs.category", next);
  }

  return (
    <section className="jobs-screen" aria-label={t("jobs.title")}>
      <header className="jobs-head">
        <div>
          <h1>{t("jobs.title")}</h1>
          <p className="jobs-sub">{t("jobs.subtitle")}</p>
        </div>
        <span className={gpu ? "jobs-gpu on" : "jobs-gpu"}>
          <Cpu aria-hidden="true" />
          {gpu ? `${t("jobs.gpuKnown")} · ${gpu.name}` : t("jobs.gpuNone")}
        </span>
      </header>

      <div className="jobs-compose">
        <input
          className="jobs-topic"
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void start();
          }}
          placeholder={t("jobs.topicPlaceholder")}
          aria-label={t("jobs.topicPlaceholder")}
        />
        <div className="jobs-chips" role="group" aria-label={t("jobs.subtitle")}>
          {SCENE_JOB_CATEGORIES.map((value) => (
            <button
              key={value}
              type="button"
              className={value === category ? "jobs-chip active" : "jobs-chip"}
              onClick={() => pickCategory(value)}
            >
              {value.replace("_", " · ")}
            </button>
          ))}
        </div>
        <button className="jobs-start" type="button" onClick={() => void start()} disabled={busy || !topic.trim()}>
          <Send aria-hidden="true" />
          {t("jobs.start")}
        </button>
      </div>

      {error ? (
        <p className="jobs-error" role="alert">
          <AlertCircle aria-hidden="true" />
          {error}
        </p>
      ) : null}

      <div className="jobs-list">
        {jobs.length === 0 ? (
          <p className="jobs-empty">
            <Sparkles aria-hidden="true" />
            {t("jobs.empty")}
          </p>
        ) : (
          jobs.map((job) => (
            <article key={job.id} className={`jobs-card ${job.state}`}>
              <div className="jobs-card-top">
                <strong>{job.topic}</strong>
                <span className={STATE_PILL[job.state]}>{job.state}</span>
                <span className="jobs-cat">{job.category.replace("_", " · ")}</span>
                <span className="jobs-time">
                  {new Date(job.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
              <div className="jobs-steps">
                {job.steps.map((step) => (
                  <div key={step.name} className={`jobs-step ${step.state}`}>
                    <span className="jobs-step-name">
                      <StepIcon state={step.state} />
                      {t(`jobs.step.${step.name}` as never)}
                    </span>
                    <small>{step.detail || step.state}</small>
                  </div>
                ))}
              </div>
              {job.gpu ? <span className="jobs-gpu-badge">GPU · {job.gpu.name}</span> : null}
              {job.error ? (
                <pre className="jobs-error-block">{job.error}</pre>
              ) : null}
              <div className="jobs-card-actions">
                {job.projectId ? (
                  <button type="button" className="jobs-link" onClick={() => onOpenProject(job.projectId!)}>
                    {t("jobs.openStoryboard")}
                  </button>
                ) : null}
                {job.state === "error" || job.state === "done" ? (
                  <button type="button" className="jobs-retry" onClick={() => void runNow(job.id)} disabled={busy}>
                    <Play aria-hidden="true" />
                    {t("jobs.retry")}
                  </button>
                ) : null}
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
