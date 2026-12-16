---
name: review-pack
description: Pack every review still into the fewest images to open (required pairs, sheets, seams, phone, MP4 vs snapshot). Use for the mandatory frame review.
---
# Review pack

1. `./edit frames <p> "<extra times>"`. First, last and punchline frames are added automatically. Also include scene midpoints, ±1 frame around every cut (t±0.0333), exact hit frames (F/30) and every state swap.
2. `./edit hf <p> snapshot --review --output frames/review`
3. `./edit skill review-pack <p>` prints about 15 images to open (in `.tmp/review-pack/<p>`):
   - `req-*`: required frames, full size, two per image
   - `all-*`: every still in time order, 24 per sheet
   - `seams-*`: every cut, −0.2 to +0.2 s
   - `review-phone-*`: legibility at 360 px
   - `compare-*` (after render): snapshot vs decoded MP4
4. Open every image. Note each problem as `t · where · problem → fix`. Fix, redo steps 1–3, then run `./edit reviewed <p>`.

Iterating on one overlay? `skill review-pack <p> --zoom X:Y:W:H --times "a,b"` puts that region of each still on one sheet.

Look for overprinted swaps, text or stamps over faces, an empty lower frame, unread lines, and hits off their frame.
