# Editing the "Am I eligible?" page

The whole page is one file: `index.html`. Open it in any plain text editor
(Notepad, TextEdit in plain-text mode, or GitHub's pencil icon).

All wording, email addresses, links, the benefit year and the deadline are in
the block marked **EDIT HERE** at the top of the file. You do not need to
touch anything below the line that says "STAFF DO NOT NEED TO EDIT BELOW THIS LINE".

## Every January

Change `benefitYear: 2026` to the new year, e.g. `benefitYear: 2027`.
The deadline ("January 31" of the next year) and every mention of the year
update automatically. Only fill in `deadlineOverride` if the deadline is not
January 31.

## Rules for safe edits

- Change only the text between the quotation marks.
- Keep every quotation mark, comma and bracket in place.
- Inside text, use an apostrophe (') or curly quotes (“ ”), never a straight double quote (").
- `{year}`, `{deadline}`, `{ccEmail}`, `{hgsuEmail}` are filled in automatically.

## Check your change

Save, then double-click `index.html` to open it in a browser and click through
each answer. If the page is blank, a quotation mark or comma was probably
removed: undo your last edit.

If any setting still contains the word `TODO`, the page shows a red
"Setup needed" box at the top. That box is the reminder to finish setup before publishing.

## Privacy

The page makes no network requests and stores nothing. Text a student types
goes only into an email that opens in their own email program.
