require("dotenv").config({ override: true });

const express = require("express");
const cors = require("cors");
const { GraphQLClient, gql } = require("graphql-request");

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 4000;

const hasura = new GraphQLClient(
  process.env.HASURA_GRAPHQL_ENDPOINT,
  {
    headers: {
      "x-hasura-admin-secret": process.env.HASURA_ADMIN_SECRET,
    },
  }
);

const ADMIN_USER_ID =
  "54d16e72-c13f-41ed-9872-2c30986a4b26";

// ==================================================
// HEALTH
// ==================================================

app.get("/", (req, res) => {
  res.json({
    message: "AI Agent Workflow Builder backend is running",
  });
});

// ==================================================
// HASURA HEALTH
// ==================================================

app.get("/api/health/hasura", async (req, res) => {
  try {
    const query = gql`
      query TestHasura {
        workflows {
          id
          name
          description
          active
        }
      }
    `;

    const data = await hasura.request(query);

    res.json({
      success: true,
      workflows: data.workflows,
    });
  } catch (error) {
    console.error("Hasura error:", error);

    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// ==================================================
// GET WORKFLOW STEPS
// ==================================================

app.get("/api/workflows/:workflowId/steps", async (req, res) => {
  try {
    const { workflowId } = req.params;

    const query = gql`
      query GetWorkflowSteps($workflowId: uuid!) {
        workflow_steps(
          where: {
            workflow_id: {
              _eq: $workflowId
            }
          }
          order_by: {
            position: asc
          }
        ) {
          id
          workflow_id
          name
          position
          type
          config
        }
      }
    `;

    const data = await hasura.request(query, {
      workflowId,
    });

    res.json({
      success: true,
      steps: data.workflow_steps,
    });
  } catch (error) {
    console.error("Steps error:", error);

    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// ==================================================
// RUN WORKFLOW
// ==================================================

app.post("/api/workflows/:workflowId/run", async (req, res) => {
  const workflowId = req.params.workflowId;
  const input = req.body?.input || {};

  try {
    // ----------------------------------------------
    // Get workflow
    // ----------------------------------------------

    const workflowQuery = gql`
      query GetWorkflow($id: uuid!) {
        workflows_by_pk(id: $id) {
          id
          name
          description
          active
          org_id
        }
      }
    `;

    const workflowData = await hasura.request(workflowQuery, {
      id: workflowId,
    });

    const workflow = workflowData.workflows_by_pk;

    if (!workflow) {
      return res.status(404).json({
        success: false,
        error: "Workflow not found",
      });
    }

    if (!workflow.active) {
      return res.status(400).json({
        success: false,
        error: "Workflow is inactive",
      });
    }

    // ----------------------------------------------
    // Get steps
    // ----------------------------------------------

    const stepsQuery = gql`
      query GetWorkflowSteps($workflowId: uuid!) {
        workflow_steps(
          where: {
            workflow_id: {
              _eq: $workflowId
            }
          }
          order_by: {
            position: asc
          }
        ) {
          id
          workflow_id
          name
          position
          type
          config
        }
      }
    `;

    const stepsData = await hasura.request(stepsQuery, {
      workflowId,
    });

    const steps = stepsData.workflow_steps;

    if (!steps.length) {
      return res.status(400).json({
        success: false,
        error: "Workflow has no steps",
      });
    }

    // ----------------------------------------------
    // Create workflow run
    // ----------------------------------------------

    const startedAt = new Date().toISOString();

    const createRunMutation = gql`
      mutation CreateWorkflowRun(
        $workflowId: uuid!
        $orgId: uuid!
        $triggeredBy: uuid!
        $input: jsonb
        $startedAt: timestamptz!
      ) {
        insert_workflow_runs_one(
          object: {
            workflow_id: $workflowId
            org_id: $orgId
            triggered_by: $triggeredBy
            trigger_type: "manual"
            status: "running"
            input: $input
            started_at: $startedAt
          }
        ) {
          id
          status
          workflow_id
        }
      }
    `;

    const runData = await hasura.request(createRunMutation, {
      workflowId,
      orgId: workflow.org_id,
      triggeredBy: ADMIN_USER_ID,
      input,
      startedAt,
    });

    const workflowRun =
      runData.insert_workflow_runs_one;

    const results = [];

    // ----------------------------------------------
    // Execute steps
    // ----------------------------------------------

    for (const step of steps) {
      let stepStatus = "running";
      let output = {};
      let errorMessage = null;

      const stepStartedAt =
        new Date().toISOString();

      // Create step run
      const createStepRunMutation = gql`
        mutation CreateStepRun(
          $runId: uuid!
          $stepId: uuid!
          $input: jsonb
          $startedAt: timestamptz!
        ) {
          insert_step_runs_one(
            object: {
              workflow_run_id: $runId
              workflow_step_id: $stepId
              status: "running"
              input: $input
              attempt_count: 1
              started_at: $startedAt
            }
          ) {
            id
            status
          }
        }
      `;

      const stepRunData = await hasura.request(
        createStepRunMutation,
        {
          runId: workflowRun.id,
          stepId: step.id,
          input,
          startedAt: stepStartedAt,
        }
      );

      const stepRunId =
        stepRunData.insert_step_runs_one.id;

      // --------------------------------------------
      // Execute step
      // --------------------------------------------

      try {
        if (step.type === "llm_call") {
          output = {
            message:
              "This is a demo AI response generated by the workflow engine.",
            input,
            model: "demo-llm",
          };

          stepStatus = "completed";
        }

        else if (step.type === "http_request") {
          const response = await fetch(
            "https://jsonplaceholder.typicode.com/todos/1"
          );

          if (!response.ok) {
            throw new Error(
              `HTTP request failed with status ${response.status}`
            );
          }

          const data = await response.json();

          output = {
            statusCode: response.status,
            data,
          };

          stepStatus = "completed";
        }

        else if (step.type === "conditional_branch") {
          const previousStep =
            results[results.length - 1];

          const condition =
            previousStep &&
            previousStep.status === "completed";

          output = {
            condition,
            branch: condition
              ? "true"
              : "false",
            evaluatedFrom:
              previousStep?.name || null,
          };

          stepStatus = "completed";
        }

        else if (step.type === "approval_gate") {
          output = {
            message:
              "Manager approval required",
            approved: false,
          };

          stepStatus = "paused";
        }

        else {
          throw new Error(
            `Unsupported step type: ${step.type}`
          );
        }
      } catch (stepError) {
        stepStatus = "failed";
        errorMessage = stepError.message;
      }

      const completedAt =
        new Date().toISOString();

      // Update step run
      const updateStepRunMutation = gql`
        mutation UpdateStepRun(
          $id: uuid!
          $status: String!
          $output: jsonb
          $error: String
          $completedAt: timestamptz!
        ) {
          update_step_runs_by_pk(
            pk_columns: {
              id: $id
            }
            _set: {
              status: $status
              output: $output
              error: $error
              completed_at: $completedAt
            }
          ) {
            id
            status
          }
        }
      `;

      await hasura.request(
        updateStepRunMutation,
        {
          id: stepRunId,
          status: stepStatus,
          output,
          error: errorMessage,
          completedAt,
        }
      );

      results.push({
        stepId: step.id,
        name: step.name,
        position: step.position,
        type: step.type,
        status: stepStatus,
        output,
        error: errorMessage,
      });

      if (stepStatus === "paused") {
        break;
      }

      if (stepStatus === "failed") {
        break;
      }
    }

    // ----------------------------------------------
    // Final workflow status
    // ----------------------------------------------

    let finalStatus = "completed";

    if (
      results.some(
        step => step.status === "failed"
      )
    ) {
      finalStatus = "failed";
    }

    if (
      results.some(
        step => step.status === "paused"
      )
    ) {
      finalStatus = "paused";
    }

    const completedAt =
      new Date().toISOString();

    // ----------------------------------------------
    // Update workflow run
    // ----------------------------------------------

    const updateRunMutation = gql`
      mutation UpdateWorkflowRun(
        $id: uuid!
        $status: String!
        $output: jsonb
        $completedAt: timestamptz!
      ) {
        update_workflow_runs_by_pk(
          pk_columns: {
            id: $id
          }
          _set: {
            status: $status
            output: $output
            completed_at: $completedAt
          }
        ) {
          id
          status
        }
      }
    `;

    await hasura.request(
      updateRunMutation,
      {
        id: workflowRun.id,
        status: finalStatus,
        output: results,
        completedAt,
      }
    );

    res.json({
      success: true,
      workflowRunId: workflowRun.id,
      workflowId,
      workflow: workflow.name,
      status: finalStatus,
      steps: results,
    });

  } catch (error) {
    console.error(
      "Workflow execution error:",
      error
    );

    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// ==================================================
// APPROVE WORKFLOW
// ==================================================

app.post(
  "/api/workflow-runs/:runId/approve",
  async (req, res) => {
    const { runId } = req.params;

    try {
      const now = new Date().toISOString();

      const stepQuery = gql`
        query GetApprovalStep($runId: uuid!) {
          step_runs(
            where: {
              workflow_run_id: {
                _eq: $runId
              }
              status: {
                _eq: "paused"
              }
            }
            order_by: {
              created_at: asc
            }
            limit: 1
          ) {
            id
            workflow_step_id
            status
          }
        }
      `;

      const stepData =
        await hasura.request(
          stepQuery,
          { runId }
        );

      const approvalStep =
        stepData.step_runs[0];

      if (!approvalStep) {
        return res.status(404).json({
          success: false,
          error:
            "No paused approval step found",
        });
      }

      const updateStep = gql`
        mutation ApproveStep(
          $id: uuid!
          $output: jsonb
          $completedAt: timestamptz!
          $approvedBy: uuid!
        ) {
          update_step_runs_by_pk(
            pk_columns: {
              id: $id
            }
            _set: {
              status: "completed"
              output: $output
              completed_at: $completedAt
              approved_by: $approvedBy
              approved_at: $completedAt
            }
          ) {
            id
            status
          }
        }
      `;

      await hasura.request(
        updateStep,
        {
          id: approvalStep.id,
          output: {
            approved: true,
            message:
              "Manager approved the workflow",
          },
          completedAt: now,
          approvedBy: ADMIN_USER_ID,
        }
      );

      const updateWorkflow = gql`
        mutation CompleteWorkflow(
          $id: uuid!
          $completedAt: timestamptz!
        ) {
          update_workflow_runs_by_pk(
            pk_columns: {
              id: $id
            }
            _set: {
              status: "completed"
              completed_at: $completedAt
            }
          ) {
            id
            status
          }
        }
      `;

      const workflowData =
        await hasura.request(
          updateWorkflow,
          {
            id: runId,
            completedAt: now,
          }
        );

      res.json({
        success: true,
        message:
          "Workflow approved successfully",
        workflowRun:
          workflowData
            .update_workflow_runs_by_pk,
      });

    } catch (error) {
      console.error(
        "Approval error:",
        error
      );

      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

// ==================================================
// REJECT WORKFLOW
// ==================================================

app.post(
  "/api/workflow-runs/:runId/reject",
  async (req, res) => {
    const { runId } = req.params;

    try {
      const now = new Date().toISOString();

      const stepQuery = gql`
        query GetApprovalStep($runId: uuid!) {
          step_runs(
            where: {
              workflow_run_id: {
                _eq: $runId
              }
              status: {
                _eq: "paused"
              }
            }
            limit: 1
          ) {
            id
          }
        }
      `;

      const stepData =
        await hasura.request(
          stepQuery,
          { runId }
        );

      const approvalStep =
        stepData.step_runs[0];

      if (!approvalStep) {
        return res.status(404).json({
          success: false,
          error:
            "No paused approval step found",
        });
      }

      const updateStep = gql`
        mutation RejectStep(
          $id: uuid!
          $output: jsonb
          $completedAt: timestamptz!
        ) {
          update_step_runs_by_pk(
            pk_columns: {
              id: $id
            }
            _set: {
              status: "failed"
              output: $output
              completed_at: $completedAt
            }
          ) {
            id
            status
          }
        }
      `;

      await hasura.request(
        updateStep,
        {
          id: approvalStep.id,
          output: {
            approved: false,
            message:
              "Manager rejected the workflow",
          },
          completedAt: now,
        }
      );

      const updateWorkflow = gql`
        mutation FailWorkflow(
          $id: uuid!
          $completedAt: timestamptz!
        ) {
          update_workflow_runs_by_pk(
            pk_columns: {
              id: $id
            }
            _set: {
              status: "failed"
              completed_at: $completedAt
            }
          ) {
            id
            status
          }
        }
      `;

      const workflowData =
        await hasura.request(
          updateWorkflow,
          {
            id: runId,
            completedAt: now,
          }
        );

      res.json({
        success: true,
        message:
          "Workflow rejected",
        workflowRun:
          workflowData
            .update_workflow_runs_by_pk,
      });

    } catch (error) {
      console.error(
        "Rejection error:",
        error
      );

      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

// ==================================================
// START SERVER
// ==================================================

app.listen(PORT, () => {
  console.log(
    `Backend running on http://localhost:${PORT}`
  );
});