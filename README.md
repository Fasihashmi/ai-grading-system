# AI Code Assessor

This Next.js app evaluates student repositories from GitHub or a local folder on the teacher's computer. Local evaluations recursively inspect readable source, configuration, tests, documentation, imports, implementation symbols, task evidence, and basic risk signals. Generated output and dependency folders are skipped.

## Local workflow

```bash
npm install
npm run dev
```

Open `http://localhost:3000`, enter the absolute path to a repository under **Local repository workflow**, then run **Scan and grade**. The SQLite database is created at `data/assessments.db` on the same computer. Set `ASSESSOR_DB_PATH` to move it elsewhere. The `data/` directory is intentionally ignored by git because it contains teacher/student evaluation history.

## n8n integration

The app supports both directions of n8n automation:

- Configure an n8n webhook URL in the workflow panel. Completed local scans POST `{ event: "evaluation.completed", evaluationId, result }` to it.
- Configure an n8n HTTP Request node to POST to `/api/n8n/webhook` with `{ "repositoryPath": "C:\\path\\to\\repo", "userTask": "the rubric" }`. Set `N8N_WEBHOOK_TOKEN` in the app environment and send the same value in the `x-n8n-token` header to protect inbound automation.

The saved history is available at `GET /api/evaluations`. Settings are stored locally through `GET/POST /api/settings`.

GitHub evaluation remains available through the original profile/repository form and is also saved to the same history database.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
