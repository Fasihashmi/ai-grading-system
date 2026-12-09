# AI Code Assessor

This Next.js app evaluates student repositories from GitHub or a local folder on the teacher's computer. Local evaluations recursively inspect readable source, configuration, tests, documentation, imports, implementation symbols, task evidence, and basic risk signals. Generated output and dependency folders are skipped.

## Local workflow

```bash
npm install
npm run dev
```

Open `http://localhost:3000`, enter the absolute path to a repository under **Local repository workflow**, then run **Scan and grade**. The SQLite database is created at `data/assessments.db` on the same computer. Set `ASSESSOR_DB_PATH` to move it elsewhere. The `data/` directory is intentionally ignored by git because it contains teacher/student evaluation history.

1. How I Made It
I designed the system as a clean, full-stack web app so a teacher can use it directly in a browser without installing heavy desktop software:
Frontend & Backend in Next.js + TypeScript: I built the interface and API routes inside a single Next.js project using TypeScript for type safety and clean code structure. There are three simple input modes: /local for folders on a computer, /github for a single public GitHub link, and /bulk for grading an entire class list at once.
Static Code Inspection Engine: Rather than executing untrusted student code on the server, the assessor reads the repository structure and source files statically. It breaks the teacher's assignment prompt into specific checkpoints, searches across project files for matching implementation evidence, and calculates both a checkpoint pass list and an overall repository quality score.
Local History & Built-in Assistant: Every completed evaluation is saved locally so teachers can revisit Past results, download reports, or ask questions through a floating Ask assessor chatbot.
2. Difficulties I Faced & How I Solved Them
While building and testing the app, several real-world edge cases came up that required rethinking how the scanner handles code and external APIs:
1. Code split across multiple files was getting missed: In real projects, a single feature (like saving a reservation) is rarely in one file—it is split between a UI form, an API handler, and a database file. At first, checking files in isolation caused false negatives. I updated the evidence collector to gather and link supporting snippets across multiple files under the same checkpoint.
2. GitHub API rate limits and slow/hanging requests: Scanning GitHub repositories without authentication hits a strict 60-request-per-hour limit, and slow network responses could freeze the UI. I added a 12-second timeout on GitHub requests, clearer error messages (distinguishing missing/private repos from rate limits), and support for a server-side GITHUB_TOKEN that raises the limit to 5,000 requests/hour without ever exposing the token to the browser.
3. Preventing fake scores on wrong submissions: I had to make sure the tool would not give random partial credit if a student submitted the wrong project. When I tested a community garden app against an unrelated lunar-rover assignment prompt, I tuned the grading logic so it clearly flags the task as not found and assigns N/A (0/100) instead of a misleading grade.
4. Explaining the difference between task pass and overall code quality: On my community garden test project, all 4 assignment checkpoints passed, yet the overall repository score was 47.2/100 (F). I separated the checkpoint checklist from the overall heuristic score in the report so a teacher can clearly see when a student met every functional requirement even if the repository lacked extra documentation or tests.
3. What Makes It Better Than Other Code-Grading Tools
Feature	Typical Automated Graders	AI Code Assessor
Safety & Setup	Run student code inside heavy Docker containers that are slow and risky if code has infinite loops or malicious scripts.	Uses fast static inspection—never executes untrusted student code on the host machine.
Grading Transparency	Give a single black-box pass/fail number without showing why points were lost.	Cites exact file paths and code snippets for every checkpoint so teachers can verify the evidence in seconds.
Student Privacy	Send full student repositories to external third-party AI APIs during follow-up queries.	The Ask assessor chatbot searches only saved local grading history—student code is never sent externally.
Flexible Workflow	Force students to push to one specific platform or rigid folder template.	Supports local folders (/local), single GitHub repos (/github), and whole-class batch lists (/bulk) in one place.
4. How I Tested & Verified Everything
Before finalizing this build, I verified both code quality and end-to-end functionality:
Positive Test (Community Garden Portal): Tested a full project with 4 checkpoints (bed booking with date validation, coordinator email approval/cancellation, weekly availability calendar, and SQLite persistence with conflict tests) at 75% strictness—all 4/4 checkpoints were confirmed with exact file citations.
Negative Test (Lunar-Rover Prompt): Tested the same project against an unrelated prompt—it cleanly returned N/A (0/100) rather than guessing a score.
Build & Health Checks: Passed ESLint and the optimized Next.js production build (including TypeScript checks), verified the Ask assessor chatbot against saved records, and tested live GitHub connectivity via GET /api?action=health.
Summary for Review: Because static analysis inspects code structure rather than running the program, AI Code Assessor is built to assist professors—saving hours of manual file searching while keeping the final grading decision in human hands.
