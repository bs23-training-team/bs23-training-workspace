"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Card, Loading } from "@/components/ui/ui";
import { api, ApiError, assessmentError, intakePath, type Assessment, type Recommendation, type Report, type Retake, type SubmittedAnswer } from "../api";

type ResultVersion = { id: string; version: number };

const MAX_GENERATE_TITLE_LENGTH = 100;

// The title is passed to the course page as a query parameter, so it is trimmed and
// encoded. A title that is missing or too long does not become a link.
function courseGenerateHref(title: string | null) {
  const trimmed = (title ?? "").trim();
  if (!trimmed || trimmed.length > MAX_GENERATE_TITLE_LENGTH) return null;
  return `/pm/courses?generate=${encodeURIComponent(trimmed)}`;
}

type Grade = {
  marksObtained: number;
  totalMarks: number;
  questions?: { questionId: string; position: number; marks: number; marksAwarded: number }[];
};

async function readIfReady<T>(path: string) {
  try { return await api<T>(path); }
  catch (error) {
    if (!(error instanceof ApiError) || error.status !== 409) throw error;
  }
}

export function LatestResults({ assessment }: { assessment: Assessment }) {
  const [latest, setLatest] = useState<ResultVersion | null>();
  const [showPrevious, setShowPrevious] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void api<ResultVersion | null | undefined>(intakePath(assessment.id) + "/latest-result")
      .then((result) => { if (active) setLatest(result ?? null); })
      .catch((cause) => { if (active) setError(assessmentError(cause)); });
    return () => { active = false; };
  }, [assessment.id]);
  const submitted = assessment.status === "SUBMITTED";
  const previous = latest && latest.id !== assessment.id ? latest : null;
  const target = submitted && !showPrevious ? assessment : latest;
  return <>
    {error && <Alert tone="red">{error}</Alert>}
    {submitted && previous && <Button variant="secondary" onClick={() => setShowPrevious(value => !value)}>
      {showPrevious ? "View current result" : "View previous graded result"}
    </Button>}
    {target ? <Results key={target.id} attempt={target} current={submitted && target.id === assessment.id} />
      : latest === undefined && !error ? <Loading label="Loading assessment results…" />
      : !error && <Alert tone="blue">Submit the assessment to see your results.</Alert>}
  </>;
}

export function PmAssessmentResults({ assessment }: { assessment: Assessment }) {
  return <Results key={assessment.id} attempt={assessment} current manager canGenerate />;
}

function Results({ attempt, current, manager = false, canGenerate = false }: { attempt: ResultVersion; current: boolean; manager?: boolean; canGenerate?: boolean }) {
  const base = intakePath(attempt.id);
  const [grade, setGrade] = useState<Grade>();
  const [report, setReport] = useState<Report>();
  const [suggestions, setSuggestions] = useState<Recommendation[]>();
  const [retakes, setRetakes] = useState<Retake[]>([]);
  const [submittedAnswers, setSubmittedAnswers] = useState<SubmittedAnswer[]>();
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const running = useRef(false);
  useEffect(() => {
    let active = true;
    void Promise.all([
      readIfReady<Grade>(base + (manager ? "/skill-results" : "/grade")).then(value => { if (active) setGrade(value); }),
      readIfReady<{ analysis: Report }>(base + "/skill-analysis").then(value => { if (active) setReport(value?.analysis); }),
      readIfReady<{ recommendations: Recommendation[] }>(base + "/recommendations").then(value => { if (active) setSuggestions(value?.recommendations); }),
      current && !manager ? api<Retake[]>("assessment/retakes").then(value => { if (active) setRetakes(value); }) : undefined,
      manager ? api<{ questions: SubmittedAnswer[] }>(base + "/submitted-answers").then(value => { if (active) setSubmittedAnswers(value.questions); }) : undefined,
    ]).catch(cause => { if (active) setError(assessmentError(cause)); });
    return () => { active = false; };
  }, [base, current, manager]);

  async function run(label: string, work: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setPending(label);
    setError("");
    try { await work(); }
    catch (cause) { setError(assessmentError(cause)); }
    finally { running.current = false; setPending(""); }
  }

  function generate() {
    return run("Preparing results…", async () => {
      if (!grade && !manager) setGrade(await api<Grade>(base + "/grade", "POST"));
      if (!report) setReport((await api<{ analysis: Report }>(base + "/skill-analysis", "POST")).analysis);
      if (!suggestions) {
        setPending("Preparing course suggestions…");
        setSuggestions((await api<{ recommendations: Recommendation[] }>(base + "/recommendations", "POST")).recommendations);
      }
    });
  }

  const retakePending = retakes.some(item => item.status === "PENDING" || item.status === "APPROVED");
  return <div className="space-y-4">
    {error && <Alert tone="red">{error}</Alert>}
    <Card title={attempt.version > 1 ? `Retake ${attempt.version - 1} results` : "Assessment results"}>
      {(grade ?? report) && <p className="text-3xl font-bold">{(grade ?? report)?.marksObtained} / {(grade ?? report)?.totalMarks}</p>}
      {grade?.questions && !manager && <ol className="my-4 space-y-1">{grade.questions.map(question =>
        <li key={question.questionId}>Question {question.position} · {question.marksAwarded} / {question.marks} marks</li>)}</ol>}
      {report && ([["Strengths", report.strengths], ["Practice", report.practice], ["Not assessed", report.notAssessed]] as const)
        .filter(([, skills]) => skills.length > 0)
        .map(([label, skills]) => <section key={label} className="my-4">
          <h3 className="font-semibold">{label}</h3>
          <ul className="space-y-2">{skills.map(skill => <li key={skill.skillId} className="rounded-lg bg-slate-50 p-3">
            <strong>{skill.name}</strong>{skill.percentage !== null && ` · ${skill.percentage}%`}<p>{skill.comment}</p>
          </li>)}</ul>
        </section>)}
      {manager && !grade && !report && <p className="text-sm text-muted">Waiting for grading.</p>}
      {current && (!manager || grade || report) && (!grade || !report || !suggestions) && <Button disabled={!!pending} onClick={() => void generate()}>
        {pending || (report ? "Generate course suggestions" : "Generate results")}
      </Button>}
    </Card>
    {submittedAnswers && <Card title="Questions and submitted answers">
      {submittedAnswers.map(item => <article key={item.questionId} className="mb-3 rounded-lg border border-line p-3">
        <div className="flex justify-between gap-3">
          <h3 className="font-semibold">Question {item.position}</h3>
          <p>{item.marksAwarded ?? "Pending"} / {item.marks} marks</p>
        </div>
        <p className="whitespace-pre-wrap">{item.question}</p>
        <p className="mt-2 font-medium">Submitted answer</p>
        <p className="whitespace-pre-wrap">{item.skipped ? "Skipped" : item.submittedAnswer ?? "Answer unavailable"}</p>
      </article>)}
    </Card>}
    {suggestions && <Card title="Course suggestions">
      {suggestions.map(item => {
        // Only a PM can start the generation, and only a course proposal has no course yet.
        const generateHref = canGenerate && item.courseId === null ? courseGenerateHref(item.title) : null;
        return <div key={item.id} className="mb-2 rounded-lg bg-slate-50 p-3">
          <h3 className="font-semibold">{generateHref
            ? <Link href={generateHref} className="cursor-pointer underline underline-offset-2 hover:text-brand-600">{item.title}</Link>
            : item.title}</h3><p>{item.skill} · {item.courseId ? "In catalog" : "Course proposal"}</p><p>{item.reason}</p>
          {generateHref && <p className="mt-1 text-xs text-muted">Generate this course</p>}
        </div>;
      })}
    </Card>}
    {!manager && current && grade && <Card title="Retake">
      <Button variant="secondary" disabled={!!pending || retakePending} onClick={() => void run("Requesting retake…", async () => {
        await api(base + "/retake", "POST");
        setRetakes(await api<Retake[]>("assessment/retakes"));
      })}>{retakePending ? "Retake request pending" : "Request retake"}</Button>
      {retakes.length > 0 && <p className="mt-2 text-sm">Latest request: {retakes[0].status === "USED" ? "Approved" : retakes[0].status.toLowerCase()}</p>}
    </Card>}
  </div>;
}
