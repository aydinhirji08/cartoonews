# Cartoonews website

Plain HTML, CSS and JavaScript. Nothing to install or build.

## See it on your computer

    python3 -m http.server 8000

Then open http://localhost:8000. Opening index.html directly will not work, because the comics load from separate files.

## Where things are

| To change | Edit |
|---|---|
| One comic's title, quiz, guess or sources | `comics/<id>.json` |
| Order of comics in Free Learn | `comics/list.json` |
| Courses, chapters and planned cartoons | `courses.json` |
| Collectible characters, course crews and everything they say | `characters.json` |
| Colours and layout | `css/style.css` (computer layout is at the bottom) |
| How the site behaves | `js/app.js` |
| Pictures | `img/<id>-0.jpg`, `img/<id>-1.jpg` and so on |

Each comic has its own file, so two people can work on two comics without clashing.

## Add a comic from a PDF

    pip install pymupdf pillow numpy
    python3 tools/add_comic.py "Enigma.pdf" --id enigma --title "Enigma"

Add `--split` if each page holds several panels. Then:

1. Look at every new picture in `img/`.
2. Fill in `sources` and `quiz` in `comics/enigma.json`. Copy the shape from `comics/mince.json`. `answer` counts from 0. `beforePanel` counts from 1.
3. To put it on a WWII map, replace a planned title in `courses.json` with `"@enigma"`. For another topic, add its id to that topic's `comics` list, like Modern World.
4. Optional: add `links` in the comic's file so readers can open the sources. See `comics/stink.json`.
5. Optional: `recap` adds a "Now you know" card before the quiz, `note` says what is invented, and `alt` describes each panel for screen readers. See `comics/truck.json`.

## Characters

- **Collectibles.** Finishing a comic and its quiz unlocks its character. A perfect quiz turns it gold. Not every comic has one. To add one, put the comic's id under `collect` in `characters.json` and save a see-through picture as `img/star-<id>.webp` (400 by 480).
- **Course crews.** `courses` in `characters.json` says who belongs to which course. Each crew member needs `img/crew-<id>-happy.webp` and `img/crew-<id>-cross.webp`. In their lines, `{left}` becomes the number of unread comics and `{next}` the next title.

## Working together

1. Make a branch for your change.
2. Open a pull request and have one other person look at it.
3. For a new comic, that person also checks the facts against the sources.

## Not real yet

Friends, the leaderboard, starting points and streaks are sample data. Progress is saved only in each person's browser. Real accounts need a database.
