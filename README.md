# AI Code Assessor

AI Code Assessor helps teachers review student code submissions from a local folder or GitHub repository. It statically inspects project files, matches repository evidence to assignment requirements, and produces an explainable assessment. It does **not** execute student code.

## What it does

- **Evaluate a local repository** on the machine running the app.
- **Evaluate a GitHub repository** from its URL.
- **Run bulk evaluations** for a class list.
- **Inspect assignment requirements** and show supporting evidence from repository files.
- **Compare task completion with repository quality** so the checklist and quality score remain distinct.
- **Save evaluation history locally**, revisit past results, download reports, and ask questions about saved evaluations.

## Quick start

### Requirements

- Node.js and npm
- GitHub access for evaluations that use GitHub repositories

### Install and run

```bash
git clone https://github.com/Fasihashmi/ai-grading-system.git
cd ai-grading-system
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Choose a workflow, provide an assignment prompt, then submit the repository or class list for evaluation.

### Production build

```bash
npm run lint
npm run build
npm start
```

## Workflows

| Workflow | Use it for |
| --- | --- |
| Local repository | Scan a folder accessible to the machine running the app. Enter its absolute path. |
| GitHub repository | Evaluate a repository using its GitHub URL. |
| Bulk evaluation | Evaluate multiple submissions from a class list. |
| History | Reopen saved evaluations and download reports. |

For a local scan, open **Local repository workflow**, enter the repository's absolute path, and select **Scan and grade**. The path is resolved by the server, not by the browser; run the app on a machine that can access the folder.

## How assessment works

The assessor reads project files and gathers implementation evidence related to the assignment prompt. Evidence can come from multiple files, and reports include file paths and relevant snippets to support review. The result separates assignment checkpoint status from an overall repository-quality score. If the repository does not appear to match the assignment, the assessor can report the task as not found rather than present an ordinary score.

This is a review aid, not a substitute for instructor judgment. Static inspection cannot establish that an application runs correctly, and heuristic quality scores should be interpreted alongside the cited evidence.

## Configuration

Create a `.env.local` file in the project root if you need to change the database location or configure GitHub API access:

```dotenv
ASSESSOR_DB_PATH=data/assessments.db
GITHUB_TOKEN=your_github_token
```

- `ASSESSOR_DB_PATH` sets the SQLite database path. By default, evaluation history is stored in `data/assessments.db`.
- `GITHUB_TOKEN` is optional and can provide authenticated GitHub API access to reduce rate-limit issues. Keep it server-side; do not commit it or expose it in browser code.

The `data/` directory is ignored by Git because it can contain evaluation history.

## Safety and data handling

- Student source is inspected statically; the assessor does not run submitted programs.
- Local repository access is from the computer or server running this app. Only run it in a trusted environment, and avoid exposing a locally hosted instance to untrusted users.
- Evaluation history is stored in the configured SQLite database on the app host. Protect that database appropriately, especially when it contains student work or grades.
- GitHub evaluations require the app host to access GitHub. Keep any configured token private and use only the access it needs.

## Tech stack

- Next.js and React
- TypeScript
- SQLite via `better-sqlite3`
- Tailwind CSS

## Development commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm run lint` | Run ESLint. |
| `npm run build` | Create a production build. |
| `npm start` | Start the production server. |
