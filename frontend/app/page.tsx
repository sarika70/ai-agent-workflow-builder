"use client";

import { useEffect, useState } from "react";

const API_URL = "http://localhost:4000";

type Step = {
  id: string;
  name: string;
  position: number;
  type: string;
  status?: string;
  output?: any;
};

type Workflow = {
  id: string;
  name: string;
  description: string;
  active: boolean;
};

export default function Home() {
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<any>(null);
  const [input, setInput] = useState("Hello AI");
  const [error, setError] = useState("");

  useEffect(() => {
    loadWorkflow();
  }, []);

  async function loadWorkflow() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API_URL}/api/health/hasura`);
      const data = await response.json();

      if (!data.success || !data.workflows?.length) {
        throw new Error("No workflows found");
      }

      const currentWorkflow = data.workflows[0];
      setWorkflow(currentWorkflow);

      const stepsResponse = await fetch(
        `${API_URL}/api/workflows/${currentWorkflow.id}/steps`
      );

      if (stepsResponse.ok) {
        const stepsData = await stepsResponse.json();
        setSteps(stepsData.steps || stepsData.workflow_steps || []);
      }
    } catch (err: any) {
      setError(err.message || "Unable to load workflow");
    } finally {
      setLoading(false);
    }
  }

  async function runWorkflow() {
    if (!workflow) return;

    try {
      setRunning(true);
      setError("");
      setRunResult(null);

      const response = await fetch(
        `${API_URL}/api/workflows/${workflow.id}/run`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            input: {
              message: input,
            },
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Workflow execution failed");
      }

      setRunResult(data);

      if (data.steps) {
        setSteps(
          data.steps.map((step: any) => ({
            id: step.stepId,
            name: step.name,
            position: step.position,
            type: step.type,
            status: step.status,
            output: step.output,
          }))
        );
      }
    } catch (err: any) {
      setError(err.message || "Workflow execution failed");
    } finally {
      setRunning(false);
    }
  }

  async function approveWorkflow() {
    if (!runResult?.workflowRunId) return;

    try {
      const response = await fetch(
        `${API_URL}/api/workflow-runs/${runResult.workflowRunId}/approve`,
        {
          method: "POST",
        }
      );

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || "Approval failed");
      }

      setRunResult((previous: any) => ({
        ...previous,
        status: "completed",
        approvalMessage: data.message,
      }));

      setSteps((previous) =>
        previous.map((step) =>
          step.type === "approval_gate"
            ? {
                ...step,
                status: "completed",
                output: {
                  approved: true,
                  message: "Manager approved the workflow",
                },
              }
            : step
        )
      );
    } catch (err: any) {
      setError(err.message || "Approval failed");
    }
  }

  function getStepIcon(type: string) {
    switch (type) {
      case "llm_call":
        return "🧠";
      case "http_request":
        return "🌐";
      case "conditional_branch":
        return "🔀";
      case "approval_gate":
        return "👤";
      default:
        return "⚙️";
    }
  }

  function getStatusClass(status?: string) {
    if (status === "completed") return "status completed";
    if (status === "paused") return "status paused";
    if (status === "running") return "status running";
    return "status pending";
  }

  if (loading) {
    return (
      <main className="page">
        <div className="loading">Loading workflow...</div>
      </main>
    );
  }

  return (
    <main className="page">
      <header className="topbar">
        <div>
          <div className="brand">⚡ AI Agent Workflow Builder</div>
          <div className="subtitle">
            Design, execute and monitor intelligent workflows
          </div>
        </div>

        <div className="connection">
          <span className="dot"></span>
          Backend Connected
        </div>
      </header>

      <section className="container">
        {error && <div className="error">{error}</div>}

        <div className="hero">
          <div>
            <div className="eyebrow">WORKFLOW AUTOMATION</div>

            <h1>{workflow?.name || "AI Demo Workflow"}</h1>

            <p>
              {workflow?.description ||
                "Build and execute AI-powered workflows with multiple steps."}
            </p>
          </div>

          <div className="activeBadge">
            <span></span>
            {workflow?.active ? "Active" : "Inactive"}
          </div>
        </div>

        <div className="workspace">
          <section className="workflowPanel">
            <div className="panelHeader">
              <div>
                <h2>Workflow Steps</h2>
                <p>{steps.length} steps in this workflow</p>
              </div>

              <button className="secondaryButton" onClick={loadWorkflow}>
                ↻ Refresh
              </button>
            </div>

            <div className="steps">
              {steps.length === 0 ? (
                <div className="empty">
                  No steps found for this workflow.
                </div>
              ) : (
                steps.map((step, index) => (
                  <div key={step.id || index}>
                    <div className="stepCard">
                      <div className="stepNumber">{step.position}</div>

                      <div className="stepIcon">
                        {getStepIcon(step.type)}
                      </div>

                      <div className="stepContent">
                        <h3>{step.name}</h3>
                        <p>{step.type}</p>

                        {step.output && (
                          <details>
                            <summary>View output</summary>
                            <pre>
                              {JSON.stringify(step.output, null, 2)}
                            </pre>
                          </details>
                        )}
                      </div>

                      <div className={getStatusClass(step.status)}>
                        {step.status || "READY"}
                      </div>
                    </div>

                    {index < steps.length - 1 && (
                      <div className="connector">↓</div>
                    )}
                  </div>
                ))
              )}
            </div>

            <button
              className="addButton"
              onClick={() =>
                alert(
                  "Step builder will be added next. The current workflow is connected to Hasura."
                )
              }
            >
              ＋ Add Step
            </button>
          </section>

          <aside className="controlPanel">
            <div className="panelHeader">
              <div>
                <h2>Run Workflow</h2>
                <p>Execute the workflow with custom input</p>
              </div>
            </div>

            <label>Input Message</label>

            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Enter a message..."
            />

            <button
              className="runButton"
              onClick={runWorkflow}
              disabled={running}
            >
              {running ? "Running..." : "▶ Run Workflow"}
            </button>

            {runResult && (
              <div className="resultBox">
                <div className="resultHeader">
                  <strong>Execution Result</strong>

                  <span
                    className={
                      runResult.status === "completed"
                        ? "status completed"
                        : "status paused"
                    }
                  >
                    {runResult.status}
                  </span>
                </div>

                <div className="resultRow">
                  <span>Workflow</span>
                  <strong>{runResult.workflow || workflow?.name}</strong>
                </div>

                <div className="resultRow">
                  <span>Run ID</span>
                  <code>{runResult.workflowRunId}</code>
                </div>

                {runResult.status === "paused" && (
                  <button
                    className="approveButton"
                    onClick={approveWorkflow}
                  >
                    ✓ Approve Workflow
                  </button>
                )}

                {runResult.status === "completed" && (
                  <div className="successMessage">
                    ✓ Workflow completed successfully
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      </section>

      <style jsx global>{`
        * {
          box-sizing: border-box;
        }

        body {
          margin: 0;
          font-family:
            Arial,
            Helvetica,
            sans-serif;
          background: #f5f7fb;
          color: #172033;
        }

        button,
        textarea {
          font-family: inherit;
        }

        .page {
          min-height: 100vh;
        }

        .topbar {
          min-height: 78px;
          padding: 18px 6%;
          background: #111827;
          color: white;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .brand {
          font-size: 21px;
          font-weight: 700;
        }

        .subtitle {
          margin-top: 5px;
          color: #aeb8ca;
          font-size: 13px;
        }

        .connection {
          padding: 9px 14px;
          border: 1px solid #374151;
          border-radius: 999px;
          font-size: 13px;
          color: #d1fae5;
        }

        .dot {
          display: inline-block;
          width: 8px;
          height: 8px;
          margin-right: 7px;
          border-radius: 50%;
          background: #22c55e;
        }

        .container {
          width: min(1200px, 92%);
          margin: 35px auto;
        }

        .hero {
          background: white;
          border: 1px solid #e4e8f0;
          border-radius: 18px;
          padding: 30px;
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          box-shadow: 0 5px 20px rgba(20, 30, 50, 0.04);
        }

        .eyebrow {
          color: #4f46e5;
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 1px;
          margin-bottom: 8px;
        }

        .hero h1 {
          margin: 0;
          font-size: 32px;
        }

        .hero p {
          color: #667085;
          margin: 9px 0 0;
        }

        .activeBadge {
          background: #ecfdf3;
          color: #087443;
          padding: 8px 13px;
          border-radius: 999px;
          font-size: 13px;
          font-weight: 600;
        }

        .activeBadge span {
          display: inline-block;
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #12b76a;
          margin-right: 6px;
        }

        .workspace {
          display: grid;
          grid-template-columns: 1.7fr 1fr;
          gap: 22px;
          margin-top: 22px;
        }

        .workflowPanel,
        .controlPanel {
          background: white;
          border: 1px solid #e4e8f0;
          border-radius: 18px;
          padding: 24px;
          box-shadow: 0 5px 20px rgba(20, 30, 50, 0.04);
        }

        .panelHeader {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 22px;
        }

        .panelHeader h2 {
          margin: 0;
          font-size: 19px;
        }

        .panelHeader p {
          margin: 5px 0 0;
          color: #7b8496;
          font-size: 13px;
        }

        .secondaryButton {
          border: 1px solid #d7dce5;
          background: white;
          border-radius: 8px;
          padding: 9px 13px;
          cursor: pointer;
        }

        .steps {
          padding-top: 3px;
        }

        .stepCard {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 17px;
          border: 1px solid #e5e9f0;
          border-radius: 13px;
          background: #fcfdff;
        }

        .stepNumber {
          width: 30px;
          height: 30px;
          border-radius: 50%;
          display: flex;
          justify-content: center;
          align-items: center;
          background: #eef2ff;
          color: #4338ca;
          font-weight: 700;
          font-size: 13px;
        }

        .stepIcon {
          font-size: 25px;
        }

        .stepContent {
          flex: 1;
        }

        .stepContent h3 {
          margin: 0;
          font-size: 15px;
        }

        .stepContent p {
          margin: 5px 0 0;
          color: #7b8496;
          font-size: 12px;
        }

        .status {
          padding: 6px 9px;
          border-radius: 999px;
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          white-space: nowrap;
        }

        .completed {
          background: #ecfdf3;
          color: #087443;
        }

        .paused {
          background: #fff7ed;
          color: #c2410c;
        }

        .running {
          background: #eff6ff;
          color: #1d4ed8;
        }

        .pending {
          background: #f2f4f7;
          color: #667085;
        }

        .connector {
          text-align: center;
          color: #98a2b3;
          font-size: 21px;
          height: 30px;
          padding-top: 3px;
        }

        .addButton {
          width: 100%;
          margin-top: 20px;
          padding: 12px;
          background: white;
          border: 1px dashed #aeb8ca;
          border-radius: 10px;
          color: #4f46e5;
          font-weight: 600;
          cursor: pointer;
        }

        .controlPanel label {
          display: block;
          font-size: 13px;
          font-weight: 600;
          margin-bottom: 8px;
        }

        textarea {
          width: 100%;
          min-height: 110px;
          resize: vertical;
          border: 1px solid #d9dee8;
          border-radius: 10px;
          padding: 12px;
          font-size: 14px;
          outline: none;
        }

        textarea:focus {
          border-color: #6366f1;
        }

        .runButton {
          width: 100%;
          margin-top: 12px;
          padding: 13px;
          border: 0;
          border-radius: 10px;
          background: #4f46e5;
          color: white;
          font-weight: 700;
          cursor: pointer;
        }

        .runButton:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .resultBox {
          margin-top: 20px;
          padding: 16px;
          border: 1px solid #e3e7ee;
          border-radius: 12px;
          background: #fafbfc;
        }

        .resultHeader {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 14px;
        }

        .resultRow {
          margin-top: 10px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          font-size: 12px;
        }

        .resultRow span {
          color: #667085;
        }

        code {
          font-size: 10px;
          word-break: break-all;
        }

        .approveButton {
          width: 100%;
          margin-top: 15px;
          padding: 12px;
          border: 0;
          border-radius: 9px;
          background: #16a34a;
          color: white;
          font-weight: 700;
          cursor: pointer;
        }

        .successMessage {
          margin-top: 15px;
          padding: 11px;
          border-radius: 8px;
          background: #ecfdf3;
          color: #087443;
          font-size: 13px;
          font-weight: 600;
        }

        details {
          margin-top: 10px;
        }

        summary {
          color: #4f46e5;
          cursor: pointer;
          font-size: 12px;
        }

        pre {
          margin-top: 8px;
          padding: 10px;
          overflow: auto;
          max-height: 180px;
          background: #f3f4f6;
          border-radius: 7px;
          font-size: 10px;
        }

        .error {
          background: #fef2f2;
          color: #b42318;
          border: 1px solid #fecdca;
          padding: 12px 15px;
          border-radius: 10px;
          margin-bottom: 20px;
        }

        .loading {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
        }

        .empty {
          padding: 30px;
          text-align: center;
          color: #667085;
          border: 1px dashed #d0d5dd;
          border-radius: 10px;
        }

        @media (max-width: 800px) {
          .workspace {
            grid-template-columns: 1fr;
          }

          .hero {
            flex-direction: column;
            gap: 18px;
          }

          .topbar {
            gap: 15px;
            flex-direction: column;
            align-items: flex-start;
          }
        }
      `}</style>
    </main>
  );
}