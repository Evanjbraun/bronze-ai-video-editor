---
name: create-video
description: Start here for any new video. Asks eight short kickoff questions, then makes the project and saves the answers as its brief.
---
# Create video

1. **Ask.** Send one message: just the list below. Skip questions the request already answered, and show those answers in one line above it so the user can correct them.

   1. What's this video for?
   2. Where will it be posted?
   3. How long should it run?
   4. What feeling should it leave?
   5. Any video to mimic?
   6. Where's your footage?
   7. Music: yours, mine, or none?
   8. Text on screen, or clean?

2. **Take the answers as given.** Short answers, "skip" and "you pick" are fine. No follow-ups yet; specifics go in plan.md later.

3. **Save them.** `./edit skill create-video <slug> --for "…" --post "…" --length "…" --feel "…" --mimic "…" --footage "…" --music "…" --text "…"`, leaving out skipped ones. It makes the project, writes `brief.md` and fills plan.md's goal and length. Re-run it to change an answer.

4. **Next:** `fast-start`; with a video to mimic, `reference` first.

The engine renders 1080x1920 only: if the answers point to landscape, say so before building.
