# PeerProof
PeerProof solves a recurring problem in classrooms: giving students a way to peer review each other's work, comment, and highlight issues, without handing the job off to an AI tool. When reviews are written by an LLM, students stop learning from the process and instructors can no longer trust the feedback. PeerProof brings that trust back.

It works in three steps:

 - **The instructor creates an assignment.** This can be a coding assignment, a written response, or anything the instructor would like.
 - **The student uploads their assignment** to the student portal. PeerProof protects each submission so that it stays clear to human readers but is much harder to paste into an AI tool.
 - **A reviewer, another student, completes the review,** highlighting issues directly in the work and replying with comments.

Overall, PeerProof creates a more secure pipeline for instructors to trust their students' reviews. Student reviewers objectively review and give honest feedback, and both the reviewer and the author learn more overall.

## Installation

You'll need Docker Desktop installed and running.

```bash
git clone https://github.com/HapticLazier2/Peer-Review-Web-Application.git
cd Peer-Review-Web-Application
```
Edit .env.example and include your own passwords that are unique to yourself. PeerProof Password will carry over all accounts in Peerproof
```bash
cp .env.example .env
```

(On Windows use `copy .env.example .env`.) Open `.env` and change the password and secret key to your own values. This file stays on your machine and is never committed.

## Getting Started

```bash
docker compose up --build
```

The first build takes a few minutes. Once you see `Demo data loaded`, go to **http://localhost:5173**.

The app sets up its database and loads a demo class on its own, so there's nothing else to run. Everyone uses the password `peerproof-demo`:

- **psmith** is the instructor. Try creating an assignment, or open **Reviews** on Lab 2 to see who reviewed whom.
- **jsmith** is a student with a bit of everything: a review to start, feedback to read on Lab 1, and Lab 3 still open for uploads.
- **akim**, **jlee** and **spatel** are other students in the class.

To stop it, use `docker compose down`. Add `-v` to wipe the data and start fresh next time.

If you want the Django admin page, make an account with `docker compose exec api python manage.py createsuperuser` and go to http://localhost:8000/admin/.

## Running the Tests

```bash
docker compose exec api python manage.py test core
```

The tests cover the normal workflows and the misuse cases: lockouts, 403s when you try to open someone else's work, rejected uploads, anonymity, and so on. They also run automatically on GitHub every time I push.

## Security

Each misuser story from my design has a protection behind it:

- After 5 wrong passwords, the account is locked for 15 minutes.
- Students can only open their own work, or work they've been assigned to review. Anything else gets a 403, even if they change the ID in the URL.
- Instructor pages check the user's role on the server, not just in the page.
- Uploads must be small text files with an allowed extension. Anything else is rejected, including programs renamed to `.py`.
- Reviewers only ever get a scrambled copy of the code that looks normal on screen but pastes as garbage, so it's harder to feed into ChatGPT.
- Authors see "Reviewer 1" and "Reviewer 2", never names. Only the instructor sees who reviewed whom.
- Comments are always shown as plain text, so typing a `<script>` tag does nothing.
- A review can't be submitted without at least one comment on highlighted lines.

**What it doesn't stop:** a student can still screenshot the code or retype it, so the scrambling makes AI use harder, not impossible. The login lockout also resets if the server restarts, and only text-based code files can be uploaded for now.

## Changes Since Milestone 1

I cut grading of reviews and email notifications to keep the project doable in the time I had. The stories, mockups and diagrams in [docs](docs/README.md) were updated to match.

## License

The MIT License (MIT). Copyright (c) 2026 Leonard Meredith. See [LICENSE](LICENSE).