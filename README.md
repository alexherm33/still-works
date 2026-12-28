# Still Works?

A Chrome extension that shows whether a tutorial still works in the version of the software you use.

| Group | Applications |
|---|---|
| Coding | React, React Router, Next.js, Vue, Tailwind CSS, Bootstrap, TypeScript, JavaScript, HTML, CSS, Python, pandas, Django, Node.js, VS Code |
| Databases (SQL) | MySQL, PostgreSQL, SQL Server |
| Office | Excel, Word, PowerPoint, Outlook, Microsoft Teams, Google Sheets, Google Docs, Notion |
| 3D and games (off by default) | Blender, Unity, Unreal Engine, Godot |

| Website | What you get |
|---|---|
| YouTube | A badge under the video title, and the version next to search results |
| Stack Overflow | A badge above every answer |
| Reddit | A badge on the post, and on a reply only when something in it changed |
| Any other page, such as a blog or course | Click the extension's icon to check the page you have open |

The badge gives one of four answers: *Still works*, *Some steps probably changed*, *Mostly outdated* or *Not enough information*. Click it to see why, with the exact spots, comments, links to the official source and, for many coding changes, the old and new code.

Is a tutorial outdated? Then the panel has a link such as *Find React Router 8 tutorials*. It opens a YouTube search for your version and the subject of the tutorial, for example "React Router 8 build a menu 2026". The words are shown beside the link, and nothing goes to YouTube until you click it.

No badge? Click the extension's icon. It says why, for example because a Stack Overflow question is only about PHP, and lets you choose an application to check the page anyway.

There is no account, server or tracking. Everything runs in your browser.

## Install

Still Works? is in the [Chrome Web Store](https://chromewebstore.google.com/detail/jpdeifekajlklmojembghoneedaoacod).

## Load it from this folder

For trying out a change before it is in the store. You need [Node.js](https://nodejs.org/) 22.18 or newer to build it.

1. In this folder, run `npm install` and then `npm run build`.
2. Open `chrome://extensions` and switch on **Developer mode**.
3. Click **Load unpacked** and choose the folder `dist/extension`.
4. The options page opens. Choose your applications and versions. Until you do, it uses the latest stable version in the data file.

After changing code or data, run `npm run build` again, press the reload arrow on `chrome://extensions`, and reload the tabs you have open. A tab that you forget says so itself: the next video, or a click on the icon, shows a button to reload that page. To open the options later, right-click the icon and choose **Options**.

## Set your versions

Choose them in the options, or choose a file of your project there. A `package.json` sets React, React Router, Next.js, Vue, Tailwind CSS, Bootstrap and TypeScript, and a `requirements.txt` sets Django and pandas. For `Django>=4.2,<5.0` it takes the newest version that fits, because that is what pip installs. The file is read in the options page and is not stored or sent anywhere. A version that cannot be read, such as `workspace:*`, is reported and left as it was.

## Permissions

| Permission | Why |
|---|---|
| Access to `www.youtube.com` | Reads the open video's title, description, tags, transcript and loaded comments, and the titles and dates in search results, and shows the answers. It covers the whole site because YouTube moves between pages without reloading. |
| Access to `stackoverflow.com/questions` | Reads the open question and its answers, and shows a badge above each answer. |
| Access to `www.reddit.com` | Reads the open post and its loaded replies. It covers the whole site for the same reason as YouTube. |
| `activeTab` | Clicking the icon gives access to the tab you are looking at, until you leave that page. This is why it needs no permission for all websites. |
| `scripting` | Needed to start the check in that tab after the click. |
| `storage` | Remembers your versions and earlier YouTube results on this computer. |
| `localhost` and `127.0.0.1` (optional) | Only requested when you switch on a local AI model. |

YouTube videos, YouTube search results, Stack Overflow and Reddit can each be switched off in the options.

## How the answer is decided

It looks for the tutorial's version in the title, then the description, then the transcript or text. If none is named, it looks for a version in the code itself, such as `bootstrap@4.5.2` in a link or `django==4.2` in a command, and in the tags of a Stack Overflow question, such as `bootstrap-4`. After that it estimates one from the date. Then it takes the changes released **after** that version, up to yours, and searches the transcript or text for them. The title of a video counts too.

VS Code, Microsoft Teams, Google Sheets, Google Docs and Notion update themselves, so there is no version to compare. For those, the date of the tutorial takes its place.

Outlook for Windows exists twice: the Outlook that comes with Office and Microsoft 365, and *New Outlook*. Choose *New Outlook* in the options if you use that one.

**JavaScript, HTML and CSS** have no versions to compare, and browsers keep running most old code. So everything outdated on the list counts, whatever the date of the tutorial. Things that browsers still accept are shown and counted in the badge, such as `Still works  JavaScript, 2 outdated`, but do not change the answer. Things that were removed do, by the same rules as below. A question about jQuery, Angular, Svelte or another framework with its own versions gets no badge for the bare language.

**Old versions that stayed in use.** People kept writing Python 2, Vue 2, Bootstrap 3 and 4 and old Django code for years after the next version came out. So when only the date is known, code that no longer works in the newer version counts for more than the date: a text from 2022 with `data-toggle` was made for Bootstrap 4. That does not apply when the text shows the new way too.

**SQL** is different in every database, so there is a list per database. For a video that only says "SQL", the database that is clearly named most in the transcript is used. If there is none, and for a question that only says "SQL", there is no badge: click the icon and choose the database.

Every change has a severity: `breaking` (removed or replaced), `moved` (somewhere else, or works differently) or `minor` (renamed, or being phased out). Mentioning the same change twice counts once. The first rule that fits wins:

1. **No version and no date**: *Not enough information*. If the text does mention something from the change list, the answer is *Some steps probably changed* with low confidence.
2. **Mostly outdated**: at least 3 `breaking` changes are mentioned, or 2 if two different commenters also report problems.
3. **Some steps probably changed**: at least 1 `breaking` or `moved` match, or 3 `minor` ones, or two commenters who report problems, or the tutorial is from before a full redesign (`baseline` in the data, such as Blender 2.80).
4. **Still works**: the versions are the same, or everything was read and nothing above applied. Tutorials from before the first release in the data file are the exception: if nothing is found there, the answer is rule 5.
5. **Not enough information**: anything else, such as a version difference without a transcript.

A tutorial can also name a version that came out after the list was made, such as Python 3.16 while the list ends at 3.15. Nothing is known about that version, so the answer is *Not enough information*, unless rule 3 finds new things that your own older version does not have. `beyondList` in `src/core/versions.ts` decides what counts: only the next few numbers, and never a year, because “Excel 2027” is more often a course from 2027 than a version.

The search for a newer tutorial is made in `src/core/newer.ts`. It takes the title without the application, its version and words such as "full course", and replaces an old name by the new one: `useHistory` becomes `useNavigate`. The year is added when you use the newest version, because that brings recent videos to the top. For a Reddit post or a text pasted on the website, only the application and version are used.

A version gap alone can never give *Mostly outdated*.

**Confidence** starts high and drops one level for each of these: only a series is named ("Python 3"), several versions are named, the transcript is missing or unreadable, or the page was edited more than half a year after it was published. An estimated version always means low. *Still works* because nothing was found is medium at most.

**Any other page** is recognised by its title, then its address, then the application that the text itself is clearly about. Menus and lists of links are not read. The date comes from the page's own data, a date near the title, or the address. A remark such as "introduced in Next.js 9.3" or "if you have Excel 365" does not count as the version of the article.

**Written tutorials** that show both the old and the new way count as up to date for that change.

**Several applications in one tutorial.** React, React Router, Next.js, Vue, Tailwind CSS, Bootstrap, Django and Node.js are often used together, as are Python, pandas and Django, the Microsoft apps and the Google apps. Another application is checked too when it is named in the title, tags or description, or at least twice in the text. It has its own part in the panel. It can raise the answer to *Some steps probably changed*, but never to *Mostly outdated*. A single mention in passing does not count. Vue is not checked next to React, or Bootstrap next to Tailwind CSS: tags often name them all, but a tutorial is about one of them.

**Other languages.** Names from code are the same everywhere, so for the coding languages, libraries and databases on the list they are also searched in transcripts that are not in English. What is found counts. If nothing is found, the answer is *Not enough information*, because that proves nothing.

**Old lists.** Every list has the date on which it was last checked, and the panel shows it. After half a year the panel warns you, and *Still works* gets a lower confidence.

**Search results** show versions only, such as `React ~18 → 19`, because the transcript is not available there. `~` means estimated. "2 years ago" can be anything between two and three years, so sometimes two versions are shown.

**Tutorials newer than your version** are checked on the new names instead, and never get *Mostly outdated*.

**Comments** only count if they report a problem and also name a newer version or a change from the list.

The rules are in `src/core/verdict.ts`. If you change them, raise `RULES_VERSION` there so old results are thrown away.

## Add or edit changes

Each application has a folder in `data/`. An entry in `changes.json` looks like this:

```json
{
  "id": "next-export-14",
  "version": "14",
  "area": "Commands",
  "severity": "breaking",
  "change": "The next export command was removed.",
  "old": "next export",
  "new": "output: 'export' in next.config.js",
  "keywords": ["next export"],
  "excludes": ["output: 'export'"],
  "source": "https://nextjs.org/docs/app/guides/upgrading/version-14",
  "quote": "The next export command has been removed in favor of output: 'export' config."
}
```

- `quote` must be copied exactly from the source page. `npm run check-sources` downloads every page and fails if a sentence is not there.
- `keywords` are what a tutorial from **before** the change would say. Add likely caption mistakes. `…` stands for anything within the same brackets: `resample(…how=` finds `resample('D', how='sum')`.
- `example` is optional: `before` and `after` with code copied from the source page, and `url` when it comes from another official page. `npm run check-sources` confirms this code too.
- `spoken` is optional: how automatic captions write a name, such as "cell padding" for `cellpadding`. In a text those are ordinary words, so they only count in videos.
- `common` is optional: other applications use these names too, such as Tailwind CSS with `ml-4`. They count as usual, but do not decide what a loose piece of code is about.
- Optional: `newKeywords` (for tutorials newer than the user's version), `requires` and `excludes` (words that must or must not be nearby), `baseline` (affects every older tutorial) and `also` (a second source).

**New release:** run `npm run check-releases` to see which lists are behind. Add the release to `releases` in `app.json`, update `latestStable`, add its changes, and set `checked` to the day on which you compared the list with the official pages.

**New application:** create `data/<id>/app.json` and `changes.json`, and add it to `src/data.ts`. The options page and the website's change list pick it up automatically, and the website gets a page for it. The lists of names in this README and in `website/` are written by hand.

These settings in `app.json` are optional:

| Setting | Meaning |
|---|---|
| `offByDefault` | Off until the user switches it on. |
| `continuous` | The application updates itself. `since` is the first month to compare and `checked` the month the list was last checked. Changes use months as versions, such as `"2023-09"`. Update `checked` whenever you review the list. |
| `codeNames` | The list has names from code, so it is also used for transcripts in other languages. |
| `npm` | Names of the package in `package.json`. |
| `pip` | Names of the package in `requirements.txt`. |
| `versionLinks` | Addresses with the version right after them, such as `docs.djangoproject.com/en/`. |
| `living` | A language without versions, such as CSS. Its changes have no `version`, and it has no `releases`. |
| `family` | A shared name that says too little by itself, with its Stack Overflow tags: "SQL" for the databases. `others` are members without a list, such as Oracle. |
| `floor` | Versions that are not listed count as the closest listed one below: React 18.2 is 18. |
| `rolling` | A subscription edition that is always the newest, such as Excel 365. |
| `editions` | Versions with a name instead of a number, such as New Outlook, with the phrases in a title that mean them. |
| `legacy` | Old versions that people kept using, oldest first, recognised by their code: `raw_input` means Python 2. `unless` has names that only newer texts use, and `until` is the day from which the signs no longer count. |
| `detect.topics` | Stack Overflow tags and subreddits about this application. |
| `detect.partOf` | The applications it is used inside. React Router is part of React, so a title that names both is about React Router, and so is a text that names React Router at least half as often as React. |
| `detect.subject` | People follow whole courses about it. "Python Django Course" is about Django, while "React Course with React Router" is about React. |
| `detect.lowercase` | The name is written in small letters, such as pandas, so a capital says nothing. |
| `detect.stack` | One word or several. Applications with the same word here are checked together when a tutorial uses several of them. |
| `detect.rivals` | Applications that do the same job, such as Vue and React. They are not checked next to each other. |
| `detect.code` | Names in code that only this application has. They recognise a loose piece of code on the website, and a title such as "useHistory and Redirect hooks in React", which is about React Router. |
| `detect.notWith` | Frameworks with their own versions. When the title or tags name one, this application is left out. |
| `detect.bareVersions` | Accept a version in a title without the name in front of it. |

**New website:** everything that depends on how a website is built is in one file per site: `src/youtube/`, `src/sites/stackoverflow.ts` and `src/sites/reddit.ts`. Other pages are read by `src/sites/article.ts`. For a new automatic site, write a reader like those, use it in `src/posts.ts`, add a switch in `src/settings.ts` and `src/options/`, and add the address to `manifest.json`.

## Optional: a local AI model

Off by default, and only used for YouTube. It repairs names that the captions misheard and finds spoken version numbers. It cannot add changes: every answer must match both the captions and the data file, and matches from the model alone never lead to *Mostly outdated*. If it does not respond, you simply get the normal answer.

| Program | Address |
|---|---|
| Ollama | `http://localhost:11434/v1` |
| LM Studio | `http://localhost:1234/v1` |

Ollama refuses browser extensions by default. Set the environment variable `OLLAMA_ORIGINS=chrome-extension://*` and restart Ollama.

## Tests

| Command | What it does |
|---|---|
| `npm test` | Unit tests for versions, detection, matching, verdicts, cache, AI checks and strange input |
| `npm run typecheck` | TypeScript check |
| `npm run check-sources` | Confirms every quote and code example on the official pages |
| `npm run check-releases` | Shows which lists are behind on the newest releases. GitHub does this every Monday and makes an issue for every new version; see `.github/workflows/releases.yml`. The lists that say “by hand” have no page that a program can read, so look at those yourself now and then |
| `npm run test:browser` | Runs the built extension in your Chrome on real YouTube videos and search results, a Stack Overflow question and articles, and on copies of the page structure of YouTube, Stack Overflow and Reddit |
| `node tests/browser/robust.mjs` | Part of `test:browser`: strict and right-to-left pages, pictures and data files, huge pages, full or damaged storage, quick clicking, two options tabs, and a local model that points to another address. `EXTENSION=folder` tests another build |
| `npm run test:websites` | Clicks the icon on about 325 real pages of 249 websites and checks the panel and the application it names. `PART=1/3` does a third. Websites change and it visits all of them, so use it sparingly |
| `node tests/browser/try.mjs VIDEO_ID` | Prints what the extension says about a video |

## Website

`npm run build` also writes the website to `dist/website`. It is a static folder that you can put on any web host, or open directly with `index.html`. Every push to `main` publishes it with GitHub Pages; see `.github/workflows/website.yml`.

Under *Your own text*, visitors can paste an article, a transcript or some code and get the same answer as in the extension, without installing it. `website/paste.ts` reads the text and recognizes the application; the rest is the code from `src/core`. The text stays in the browser: it is not sent or saved.

A colour on the page always means an answer: red for mostly outdated, yellow for some steps, green for still works, blue for not enough information. They are `data-answer` in `website/site.css`. Only the yellow of the logo is not an answer. The page is black, so whatever is bright is switched on: the answer is drawn on a wall of small lights (`website/board.ts`), and the first film lights the space around it (`website/light.ts`). The light behind the other films changes colour with the answer in the film; the moments are in `SHOWS` in `website/films.ts`, so check them after making the films again.

The films and pictures show the real extension on example pages from `scripts/media/pages.mjs`, which were written for the website. The pages are dark, like the website, and the extension follows by itself. After a change in how the extension looks, make them again with `npm run build && npm run media`, and commit `website/media`.

Every application has its own page, such as `react-router.html`, with its whole change list. People who search for something that changed can arrive there. `website/app-pages.ts` makes these pages while building, together with `sitemap.xml` and `robots.txt`, so they follow the lists by themselves.

The number of visits is at [dash.cloudflare.com](https://dash.cloudflare.com) under *Web analytics*. `build.mjs` puts the counter on every page. The website checks do not count as visits: they block it, and look at what it would send.

`website/policies.html` is the page with the privacy policy, the terms and the copyright, and the footer of every page names the owner; the pages per application use the footer of this one. It describes what the code does: change it, and its date, when the extension starts to read, keep or send something else.

On wide screens the first film starts at a desk. That room and the person are one still picture made with AI, `scripts/media/desk.png`, and the page says so. `scripts/media/desk.mjs` makes it move and puts `lesson-wide.mp4` on the laptop. `ONLY=desk npm run media` makes only that film again.

## Chrome Web Store

`npm run store` builds the extension and puts it in `store/still-works-VERSION.zip`, the file for the [Developer Dashboard](https://chrome.google.com/webstore/devconsole). Open `store/index.html` for the text of every field there, with a button to copy it. Every new upload needs a higher `version` in `manifest.json` and `package.json`, and that page names the file, so change it there too.

`npm run store:pictures` makes the screenshots and promotional pictures again. Like the films, they show the real extension on our own example pages.

## Known limitations

- The list covers common changes, not every one. Google Docs, Google Sheets, Notion and Microsoft Teams have shorter lists than most, because fewer of their changes could be confirmed on an official page.
- Outlook means the program for Windows. Outlook on the web, on a Mac and on a phone have no list.
- JavaScript, HTML, CSS and SQL rarely remove anything, so most tutorials and answers about them get *Still works*. For the databases that says little about speed or safety.
- The MySQL list starts at 5.5 (2010), because no official page about older removals could be opened. Older MySQL answers get *Not enough information* when nothing is found. Oracle's public copy of the manual is the source, because dev.mysql.com refuses automated checks.
- Oracle Database, SQLite and MariaDB have no list.
- About 20 websites refused the automated check, among them Medium, Real Python and DataCamp. The extension was not tested there.
- A page without a date or a version gets *Not enough information* when nothing on the list is mentioned. Much official documentation is like that.
- Other packages in a tutorial, such as Redux or Express, have their own versions and are not checked.
- In-between releases of React, React Router, Next.js, Vue, Tailwind CSS, Bootstrap and Node.js count as the closest version on the list. Vue 2.7 counts as Vue 2, and Bootstrap 5.2 as Bootstrap 5.
- The pandas list starts at 0.16 (2015) and the Django list at 1.4 (2012). Other Python packages, such as NumPy, Matplotlib, Flask and Django REST framework, have no list.
- Only what is **said** in a video or **written** on a page can be matched, not what is only shown in the picture.
- Menu names are English, so videos about office apps in other languages are not checked. The panel says so.
- Python, Node.js and the databases have few or no code examples, because their official pages mostly describe changes in words.
- It reads the transcript by opening YouTube's own transcript panel out of sight, because YouTube's caption files come back empty when requested directly.
- YouTube, Stack Overflow and Reddit change their pages regularly. When a badge stops appearing, look in the files listed under *New website*.
- YouTube sometimes stops automated browsers too, after many visits. The checks on real videos fail then; `tests/browser/update.mjs` uses a copy of the page structure and still works.
- Stack Overflow often stops automated browsers. The browser check visits one real question and skips it when that happens; the rest is tested on a copy of the page structure, signed out.
- The Reddit reader was tested on a copy of Reddit's structure, because Reddit blocks automated browsers. Old Reddit (`old.reddit.com`) is not supported.
- On course sites it reads the text on the page, so open the course's own transcript first. Udemy and Coursera lessons need a login and were not tested.
- Only the English Stack Overflow is supported, not the other Stack Exchange sites. There, click the icon.
- Only comments and replies that are already loaded are read.
- Release lists have a first version, such as React 15, Python 2.7, Excel 2010 or Blender 2.70. A few in-between releases are grouped with a neighbour; see `aliases` in `app.json`.
- A video needs a title that sounds like a lesson. That is recognised in English and Dutch, so tutorials with a title in another language may get no badge. Click the icon to check them anyway.
- Shorts, embedded videos and `m.youtube.com` are not supported.
