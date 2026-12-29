# Chess Journal

**What were you thinking?** Write down your thoughts on your own chess games, move by move. Then a coach shows you which ones were right.

It is a website that runs from a folder on your own computer. No account, nothing to install, and your notes stay with you.

![The coach answers a thought you wrote](pictures/coach.png)

## Get it
1. Click the green **Code** button at the top of this page, then **Download ZIP**.
2. **Unzip it first.** On Windows, right-click the file and choose **Extract All**. It does not work from inside the ZIP.
3. Open the folder and double-click **`index.html`**.
4. Type your Lichess name, or play the 2-minute guide first. It is always behind the **?** at the top right.

Use **Chrome** or **Edge** if you can. Automatic backups only work there. You need the internet to import games and to load the engine. Writing works without it.

## What it does
**Import** your games from Lichess, or paste any game as PGN.

![The home page](pictures/home.png)

**Write** what you were thinking at each move, before you see what the engine says.

![Writing about a move](pictures/write.png)

**Get answers from the coach.** It goes through your thoughts with you: which were right, which to correct, and why.

**Practise your own mistakes** until you find the better move, and learn to spot threats.

![Practising a mistake](pictures/practice.png)

**See your habits** across all your games, and what to work on next.

![Your skills and most common mistakes](pictures/progress.png)

**Save** each game as a document with your thoughts and the coach's feedback. One click puts it in your own folder, or you can make a PDF.

There is a playable guide inside, and the [manual](MANUAL.md) explains everything else.

![The playable guide](pictures/guide.png)

## Where are my notes?
In your browser, on your computer. They are not sent anywhere. If you clear your browser's data they are gone, so press **Choose a folder** when the home page reminds you. After that, everything you write is copied there by itself. If you choose a folder inside Google Drive or OneDrive, you have a copy online too.

If you put this project on GitHub yourself, never upload your `backups` folder. It holds everything you wrote.

## Good to know
- This project was **fully vibe-coded by Claude**, an AI. It can make mistakes, so question the coach too.
- The coach itself is not an AI. It follows fixed rules and uses the engine Stockfish. It only picks up on some English words in your notes.
- It is not made by or connected to Lichess.

## Credits and licence
Made by [ryzedoesgit](https://github.com/ryzedoesgit), with all the code written by Claude.

- **Code:** [MIT](LICENSE). Use it for whatever you like.
- **Chess pieces:** by Uray M. János ([Green Chess](https://greenchess.net/info.php?item=downloads)), based on the pieces from Wikipedia, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). See [chess_pieces/LICENSE.txt](chess_pieces/LICENSE.txt).
- **Fonts:** DM Sans, Montserrat and Young Serif, [SIL Open Font License](fonts/OFL.txt).
- **Engine:** [Stockfish](https://stockfishchess.org) 10, loaded from cdnjs when you use it. It is not part of this download.
