\# AI Agent Workflow Builder



An AI-powered workflow automation system that allows users to execute multi-step workflows containing AI processing, HTTP requests, conditional branching, and approval gates.



\##  Features



\- Workflow visualization

\- Multi-step workflow execution

\- AI/LLM workflow step

\- HTTP API request step

\- Conditional branching

\- Manager approval gate

\- Workflow execution status tracking

\- Hasura GraphQL integration

\- PostgreSQL database

\- REST API backend

\- Next.js frontend

\- Real-time workflow results

\- Workflow run history



\##  Architecture



```text

┌─────────────────────────────┐

│       Next.js Frontend      │

│        localhost:3000       │

└──────────────┬──────────────┘

&#x20;              │ REST API

&#x20;              ▼

┌─────────────────────────────┐

│      Node.js + Express      │

│        localhost:4000       │

└──────────────┬──────────────┘

&#x20;              │ GraphQL

&#x20;              ▼

┌─────────────────────────────┐

│          Hasura             │

│       GraphQL Engine        │

└──────────────┬──────────────┘

&#x20;              │

&#x20;              ▼

┌─────────────────────────────┐

│        PostgreSQL           │

│        Database             │

└─────────────────────────────┘

🔄 Example Workflow



The demo workflow contains four steps:



Generate AI Response

&#x20;       ↓

Fetch API Data

&#x20;       ↓

Check AI Result

&#x20;       ↓

Manager Approval

Step 1 — Generate AI Response



Processes the user's input and generates an AI response.



Step 2 — Fetch API Data



Makes an HTTP request to retrieve external API data.



Step 3 — Conditional Branch



Evaluates the workflow result and determines the next branch.



Step 4 — Manager Approval



Pauses the workflow until approval is provided.



🛠️ Technologies

Frontend

Next.js

React

TypeScript

Tailwind CSS

Backend

Node.js

Express.js

GraphQL Request

REST APIs

dotenv

Database \& Backend Services

PostgreSQL

Hasura GraphQL

Nhost

Development Tools

Git

GitHub

VS Code

npm

Nodemon

"# ai-agent-workflow-builder" 
