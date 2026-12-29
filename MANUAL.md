# Chess Journal: the full manual

Everything the site can do, and where to change things. For how to install it, see the [README](README.md).

**The home page** opens first, and clicking **Chess Journal** at the top left brings you back to it. It shows your 3 newest imported games, how many of your moves in them you have written about, how many games you have, the next mistakes to practise, and your 2 newest takeaways. **Light** and **Dark** at the top right change the whole site. **Change name**, under your name, is for when you use another Lichess account. The games you already have stay as they are.

**The first time**, it asks for your Lichess name, shows the player it found, and brings in your newest games. No password is needed. If you don't use Lichess, it lets you paste a game as PGN instead.

**The ? at the top right** opens the guide: one tiny game that you play through in six steps. It opens at the step that belongs to the page you are on. Nothing you do in it is saved.

## How it works
1. **Import a game.** Get your latest games, or paste any Lichess game link.
2. **Analyse it.** A new game first plays itself in about 20 seconds and stops where you thought the longest (or at your captures, if there was no clock). **Skip** ends it, and **Watch again** repeats it. Then you write your first impression.
   - After that, write your thoughts one move at a time. Press **Enter** to save and go on (**Shift+Enter** for a new line). Each answer unlocks the next move, and a label on its own counts as an answer. In the list of moves, gold down the side means written and blue is where you are.
   - Pick as many labels as fit. Only “Calculated it” and “Went on feel” switch each other off. The old labels Rushed, Nervous and Overconfident are now one: **Rushed or nervous**. Your old notes keep their own word, and are counted with it.
   - **Was your opponent threatening you?** Tick or cross. After a tick you can say what it was. This is extra, so on its own it does not unlock the next move. The coach checks your answer on the board.
   - **Show engine** compares your thoughts with Stockfish. It stays hidden until you ask, so your own thoughts come first.
   - **Key moments** asks about 6 to 8 moves instead of all of them. Some are mistakes and some are good moves, so being asked gives nothing away.
   - When a game is finished, it shows the opening to play next time, if one on its list fits.
3. **The coach review** comes once every move is written. The coach goes through your thoughts one at a time: it shows what you wrote, asks you a question, and only answers when you press **Show me**. Then it says whether it was a good move, whether you were close, or what to correct, and why. When the reason is too deep to see on the board, it says so. **Hard to spot** marks mistakes that players at your level usually don’t see either, such as a checkmate six moves away. They still count. In 108 test games, 22% of players found the best answer to moves like these, and 47% to other mistakes.
   - At the end you choose **what you are taking away**: one of three suggestions from this game, or your own words. Click a suggestion and the board shows where it cost you the most. If you skip the review, you choose it before the document.
   - Leave whenever you like with **Leave review**. Your place is saved, and nothing you wrote is ever changed.
   - If you change a thought after its review, the coach looks at that one again.
   - It is optional. A long game is kept to 10 thoughts: your biggest mistakes, and a few you got right.
   - The coach follows rules and Stockfish's numbers. It is not an AI, so it picks up on a few words in your notes (fork, capture, not sure...) but does not read them like a person would.
4. **Compile**, in the menu after Progress, opens the document page. The first part is only your own thoughts. The coach's feedback starts on a page of its own, with the habit to work on and your takeaway at the top. The page is light or dark like the site, until you use the **Dark page** switch. Choose what goes in, then press **Save in my folder**. One click puts it in your `backups` folder as a web page, which opens in any browser and works without the internet. If you change the document later, the button says **Save the new version** and replaces the old copy. The small links under it make a PDF or a text file instead.

**The folder** at the top right lists the documents you saved in your `backups` folder, newest first. Click one to read it in a big window over the page. The arrows at the top go to your other documents, and **Close** puts it back in the folder. PDFs open there too. **Open the folder** opens a Windows window inside that folder. It is the window for choosing a file, because websites are not allowed to open File Explorer. **Save in my folder** on the document page puts documents there. A PDF shows up too, if you save it in the `backups` folder yourself. At the bottom you can see the last backup, download a backup, restore one, or press **Stop using this folder**. That deletes nothing.

**Chose the wrong folder?** Press **Change folder** at the top of that list. Your documents are copied to the new folder. Nothing is deleted from the old one, so you can delete its `backups` folder yourself.

**Practice** puts you back in front of your own mistakes and asks for a better move. Each one starts as a pawn and is promoted when you get it right first time. It comes back after 1, 3 and then 7 days, and is mastered when it becomes a queen. Only finished games are used. You get 10 a day, starting with the ones that are coming back, and you can always ask for 10 more. It shows what you thought at the time, and afterwards what to remember.

- **Nothing left for today?** It suggests what to do next, with the reason: your weakest skill, an opening, and a game to analyse.
- **Good moves are never mistakes.** If you were still clearly winning after a move (80% or more), it is not in Practice, even if something was better. A big miss like that becomes an optional **bonus** instead: your move and the engine's, side by side.
- **Looks dangerous, isn't yet.** A dashed yellow arrow is a threat that would lose them material. It also shows the move that would make it real, when the site can check that on the board. Solid red arrows are real. The coach review shows these too.

**Spot the threat** is the second tab on Practice. It shows a position from one of your finished games, right after your opponent moved, and you play **their** next move. Sometimes there is no threat, and then you say so. You get 5 a day, and **Do 5 more** gives another set.

- Only your first try counts. With a hint it gets a blue dash, which is between right and wrong.
- Stockfish picks the positions. There is a threat when something of yours can be taken (or you can be checkmated) and skipping your turn would really cost you. It starts with threats you missed. The ones you get wrong come back after 3 days.
- Finding a new set takes a few seconds and needs the internet.

**Progress** shows five skills, worked out from your finished games: Opening, Middlegame, Endgame, Threats and Chances. Click one to see what it means. It picks the weakest to work on next. Beside it are your mistakes in three tabs. **Patterns** is a pie chart of the kinds you repeat. **Time** and **State of mind** are bars, where red is the share of moves that went wrong. Bars with fewer than 5 moves are faded, because that is too few to judge. Click a slice, a bar or a skill to see the moves behind it, and to practise them one after another. **Gold** shows how far you have mastered them: around a slice, at the bottom of a red bar, and as a line above a list. Point at a move to see its position on a small board. 

**The Archive** is the drop-down at the bottom of Progress. Search your notes there, or click a chess idea such as capture, pin or fork. “capture 4 of 11” means Stockfish’s best move was a capture 11 times, and you wrote about capturing on 4 of those moves. Your own notes about it come first, then the moves where only Stockfish had the idea. It knows similar words, so “capture” also finds “take” and “trade”. The numbers use finished games only, and not writing about an idea does not always mean you missed it.

## Where your notes are kept
In the browser you use, on this computer. Clearing that browser's site data deletes them, so turn on **automatic backup** (Chrome or Edge). The home page reminds you with **Keep your notes safe** until you have chosen a folder. **Later** hides that for 3 days. You can also do it on the Games page. You choose a folder once, and every change is then copied into a `backups` folder inside it:

- `chess-journal-latest.json` is always the newest copy.
- `chess-journal-2026-12-26.json` is one copy per day. The last 14 days are kept.

A small "Backed up" note shows at the top left when it saves, at most once every 3 minutes. If a backup fails, a message stays under the menu until it is fixed.

If a game in a backup is damaged, only that game is left out. The rest comes back.

**To get your notes back:** choose the same folder again and say yes when it offers, or press **Restore** in the folder and pick one of those files. That works in any browser or on another computer.

A backup on the same computer does not help if the computer breaks. Choosing a folder inside OneDrive, Google Drive or Dropbox puts a copy online too.

## Changing things
| To change | Look in |
|---|---|
| Your player name | **Change name** on the home page |
| The labels, how many games the list shows, the step of 5 games | the top of `js/app.js` |
| How fast the pieces move | the Speed slider under the board. For the normal speed, `SLIDE` and `PAUSE` at the top of `js/app.js` |
| How many thoughts one coach review covers | `REVIEW_MAX` at the top of `js/review.js` |
| When a bar stops being faded (5 moves) | `FEW` in `js/charts.js` |
| Colours (light and dark), and the font for what you type | the top of `style.css` |
| How many games and practice moves the home page shows | the top of `js/home.js` |
| How often the "Backed up" note shows, and how long you can undo a deleted game | `TELL_EVERY` and `UNDO` in `js/app.js` |
| Volume | hover over the speaker at the top right and drag the slider that drops down. Click the speaker to mute |
| The moving board in the background | `--see` at the top of `style.css` is how visible it is, and `40s` in `#backdrop` is how slow |
| How slowly everything slides | `--glide` at the top of `style.css`, and `GLIDE` near the top of `js/app.js` (keep them the same) |
| Board colours | the top of `js/board.js` |
| The pieces | replace a PNG in `chess_pieces/`, keeping its name. Saved documents use the copies in `js/paper.js` |
| How long **Later** hides the backup reminder (3 days) | `LATER` in `js/keep.js` |
| When a move counts as clearly winning (80%) | `CLEAR` in `js/engine.js` |
| How many mistakes you practise a day (10) | `DAILY` in `js/learn.js` |
| How many threats you spot a day (5) | `SPOT_DAILY` at the top of `js/spot.js` |
| How often the run through a new game stops, and for how long | `GLANCE` in `js/app.js` |
| How many games Progress compares (your newest 10 with the 10 before) | `RECENT` in `js/learn.js`. It only shows a change that luck would rarely make |
| How strict Stockfish is about mistakes | `FAIR` in `js/store.js`. Stockfish 10 gives bigger numbers than Lichess, so they are multiplied by 0.85 |
| Engine strength | `DEPTH` in `js/engine.js` |

## What each file does
| File | Job |
|---|---|
| `js/chess.js` | The rules of chess: legal moves, reading moves and PGN |
| `js/store.js` | Saves, loads, backs up |
| `js/backup.js` | Copies everything into a folder on your computer, by itself |
| `js/folder.js` | The folder at the top right: the list of saved documents, and how it gets sucked back in |
| `js/keep.js` | **Save in my folder**, and the backup reminder on the home page |
| `js/paper.js` | What a saved document needs to look right on its own: its styles, the fonts and the pieces |
| `js/reader.js` | The window that shows a saved document |
| `js/lichess.js` | Fetches games from Lichess and reads game links |
| `js/engine.js` | Runs Stockfish and decides what counts as a mistake |
| `js/coach.js` | Explains a move in words, by playing out Stockfish's moves and checking what gets taken, forked, pinned or left undefended |
| `js/review.js` | The coach review: what it says about each thought, its screen, and its page in the document |
| `js/threats.js` | Threats that look real but are not: finds them, checks them on the board and plays them out |
| `js/learn.js` | Picks key moments, decides what to practise and when, finds patterns, picks the game worth analysing next |
| `js/practice.js` | The Practice screen |
| `js/spot.js` | Spot the threat: finds the positions, its screen and how you did |
| `js/openings.js` | The openings to learn: the list, the Lichess links, and which one fits a game |
| `js/lesson.js` | "Explain it further": the step-by-step lesson about one move |
| `js/sound.js` | Makes the sound effects |
| `js/board.js` | Draws the board and animates the moves |
| `js/report.js` | Builds the compiled document |
| `js/charts.js` | Draws the pie charts and the red bars |
| `js/peek.js` | The small board that shows when you point at a move |
| `js/welcome.js` | The first screen, and changing your name |
| `js/guide.js` | The guide behind the ?: its tiny game, the six steps and what the coach says in it |
| `js/home.js` | The home page |
| `js/progress.js` | The Progress page |
| `js/app.js` | The other screens, the list of moves and the locks |
| `fonts/` | DM Sans, Montserrat and Young Serif (the big headings), all free to use (licence included) |

Getting games and loading the engine need an internet connection. Everything else works offline.

## Credits
Made by [ryzedoesgit](https://github.com/ryzedoesgit) and fully vibe-coded by Claude, an AI. It can make mistakes. The chess pieces are by Uray M. János ([Green Chess](https://greenchess.net/info.php?item=downloads)), based on the pieces from Wikipedia, under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The engine is [Stockfish](https://stockfishchess.org).
