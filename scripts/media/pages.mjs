// The pages in the films and pictures on the website. Everything on them was written for that; none of it comes from a real website.
// They have the element names that the extension looks for, so what you see on them is the real extension.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clock = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
const BASE = `*{box-sizing:border-box}body{margin:0;background:#fff;color:#0f0f0f;font:14px/1.5 Roboto,Arial,sans-serif}
html[dark] body{background:#0f0f0f;color:#f1f1f1}h1{margin:0;font-size:20px;line-height:1.3;font-weight:700}p{margin:0}
::-webkit-scrollbar{display:none}code,pre{font-family:Consolas,monospace}`;

/* ---------- a video lesson ---------- */

export const LESSONS = {
  router: {
    title: 'React Router tutorial: pages and links', by: 'Example lessons', date: '2020-04-16', length: 560, tags: ['react router', 'react tutorial'],
    list: ['Your first component', 'Lists and keys', 'Pages and links', 'Forms', 'Loading data'], now: 2,
    said: [[0, 'hi and welcome in this lesson we give our app a few pages'], [24, 'we install react router version 5 with npm install react-router-dom'], [66, 'our app already has a home page and an about page'],
      [130, 'around the routes we put a switch so only one page is shown'], [135, 'so import Switch from react-router-dom and write <Switch>'], [185, 'every route gets a path and component={Home}'], [262, 'now click on a link and the page changes without loading'],
      [340, 'after the form is sent we go home with useHistory and history.push'], [435, 'if you are not logged in we use <Redirect to="/login" />'], [520, 'and that is it in the next lesson we make the form']],
    slides: [
      [0, 'App.jsx', 'export default function App() {\n  return (\n    <main>\n      <h1>My shop</h1>\n    </main>\n  );\n}', 4],
      [130, 'App.jsx', '<Router>\n  <Switch>\n    <Route path="/about" component={About} />\n    <Route path="/" component={Home} />\n  </Switch>\n</Router>', 2],
      [340, 'ContactForm.jsx', 'const history = useHistory();\n\nfunction send(event) {\n  event.preventDefault();\n  history.push(\'/\');\n}', 5],
    ],
  },
  excel: {
    title: 'Excel 2013: a sales report your manager can read', by: 'Example lessons', date: '2014-02-11', length: 470, tags: ['excel', 'excel tutorial'],
    list: ['Sort and filter', 'A sales report', 'Charts', 'Printing'], now: 1,
    said: [[0, 'in this lesson for Excel 2013 we make a report of the sales of each month'], [52, 'open the export with the text import wizard and choose comma'], [138, 'we join the first and the last name with the concatenate function'], [220, 'for the total you type the formula and press control shift enter'],
      [303, 'right click the cell and choose insert comment for your manager'], [389, 'on the review tab you choose share workbook so you can both work in it'], [440, 'and then you print it on one page']],
    slides: [[0, 'Sales.xlsx', [['', 'A', 'B', 'C', 'D'], ['1', 'Name', 'January', 'February', 'Total'], ['2', 'Ann Peeters', '1 240', '1 310', '2 550'], ['3', 'Tom Maes', '980', '1 105', '2 085'], ['4', 'Lina Claes', '1 460', '1 390', '2 850'], ['5', 'Together', '3 680', '3 805', '7 485']], 0]],
  },
};

const screen = (content, mark) => (typeof content === 'string'
  ? `<pre>${content.split('\n').map((l, i) => `<span${i + 1 === mark ? ' class="at"' : ''}><i>${i + 1}</i>${esc(l) || ' '}</span>`).join('')}</pre>`
  : `<table>${content.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`);

export function lessonPage(id, { dark = false } = {}) {
  const l = LESSONS[id];
  const facts = { videoDetails: { videoId: id, title: l.title, author: l.by, keywords: l.tags, lengthSeconds: String(l.length), shortDescription: 'An example lesson.' },
    microformat: { playerMicroformatRenderer: { category: 'Education', publishDate: `${l.date}T09:00:00Z` } }, captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ languageCode: 'en' }] } } };
  return `<!DOCTYPE html><html lang="en"${dark ? ' dark' : ''}><head><meta charset="utf-8"><title>${esc(l.title)}</title><style>${BASE}
ytd-watch-flexy{display:grid;grid-template-columns:620px 1fr;gap:0 28px;padding:0 20px 900px}
.top{position:sticky;top:0;z-index:2;background:inherit;padding:16px 0 10px}.stick{position:sticky;top:0;z-index:2;background:#fff;margin:0 -20px;padding:16px 20px 12px;grid-column:1/-1;display:grid;grid-template-columns:420px 1fr;gap:28px}
html[dark] .stick{background:#0f0f0f}
#movie_player{position:relative;height:236px;background:#1d2126;color:#e9ecef;overflow:hidden}
#movie_player .file{padding:7px 14px;background:#14171b;color:#aab2bb;font-size:12px}
#movie_player pre{margin:8px 0;font-size:12.5px;line-height:21px}#movie_player pre span{display:block;padding-right:14px;white-space:pre}#movie_player pre i{display:inline-block;width:38px;padding-right:14px;text-align:right;color:#66707a;font-style:normal}#movie_player pre .at{background:#2f3944}
#movie_player table{border-collapse:collapse;margin:0;width:100%;background:#fff;color:#1b1f23;font-size:12.5px}#movie_player td{border:1px solid #d5dade;padding:5px 9px}#movie_player tr:first-child td,#movie_player td:first-child{background:#eceff1;color:#5b646c;text-align:center}#movie_player tr:nth-child(2) td:nth-child(n+2),#movie_player tr:last-child td:nth-child(n+2){font-weight:700}
.bar{position:absolute;inset:auto 0 0;height:30px;padding:9px 14px 0;background:#14171be6;font-size:12px;line-height:14px;color:#e9ecef}.bar::before,.bar u{content:"";position:absolute;left:0;top:0;height:3px;background:#59626b;width:100%}.bar u{background:#f2b632;width:0}
h2{margin:0 0 6px;font-size:14px}ol{margin:0;padding:0;list-style:none;color:#555}li{padding:6px 10px;margin-left:-10px;border-radius:3px}li.now{background:#eceeea;color:#0f0f0f}html[dark] ol{color:#aaa}html[dark] li.now{background:#272a25;color:#f1f1f1}
ytd-watch-metadata{display:block}.by{color:#606060;margin-top:12px}html[dark] .by{color:#aaa}
ytd-engagement-panel-section-list-renderer,ytd-video-description-transcript-section-renderer{position:absolute;left:0;top:1400px}
@media (max-width:600px){ytd-watch-flexy{display:block}.stick{grid-template-columns:1fr}.stick>div+div{display:none}#movie_player{margin:-16px -20px 0;height:226px}#movie_player table{font-size:12px}}</style></head><body><ytd-watch-flexy>
<div class="stick"><div id="movie_player"></div><div><h2>In this course</h2><ol>${l.list.map((t, i) => `<li${i === l.now ? ' class="now"' : ''}>${i + 1}. ${esc(t)}</li>`).join('')}</ol></div></div>
<ytd-watch-metadata><div id="title"><h1>${esc(l.title)}</h1></div><p class="by">${esc(l.by)} · ${new Date(l.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p></ytd-watch-metadata>
<ytd-video-description-transcript-section-renderer><button>Transcript</button></ytd-video-description-transcript-section-renderer>
<ytd-engagement-panel-section-list-renderer target-id="engagement-panel-searchable-transcript" visibility="ENGAGEMENT_PANEL_VISIBILITY_HIDDEN"><button class="shut">Close</button><div class="list"></div></ytd-engagement-panel-section-list-renderer>
<ytd-comments></ytd-comments></ytd-watch-flexy><script>
const facts=${JSON.stringify(facts)},said=${JSON.stringify(l.said)},slides=${JSON.stringify(l.slides.map(([from, file, content, mark]) => [from, file, screen(content, mark)])).replace(/</g, '\\u003c')},length=${l.length};
const player=document.querySelector('#movie_player'),panel=document.querySelector('ytd-engagement-panel-section-list-renderer');
const clock=(t)=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
player.getPlayerResponse=()=>facts;
player.seekTo=(t)=>{const s=slides.filter((x)=>x[0]<=t).at(-1);player.innerHTML='<div class="file">'+s[1]+'</div>'+s[2]+'<div class="bar"><u style="width:'+t/length*100+'%"></u>'+clock(t)+' / '+clock(length)+'</div>';};
player.seekTo(${id === 'router' ? 12 : 38});
document.querySelector('ytd-video-description-transcript-section-renderer button').onclick=()=>{panel.setAttribute('visibility','ENGAGEMENT_PANEL_VISIBILITY_EXPANDED');setTimeout(()=>panel.querySelector('.list').replaceChildren(...said.map(([t,words])=>{const line=document.createElement('ytd-transcript-segment-renderer'),a=document.createElement('div'),b=document.createElement('span');a.className='segment-timestamp';a.textContent=clock(t);b.className='segment-text';b.textContent=words;line.append(a,b);return line;})),900);};
panel.querySelector('.shut').onclick=()=>panel.setAttribute('visibility','ENGAGEMENT_PANEL_VISIBILITY_HIDDEN');
</script></body></html>`;
}

/* ---------- search results ---------- */

export function searchPage() {
  const results = [
    ['React Router 8 tutorial for beginners', 'Example lessons', '2 months ago', '18:04', 'createBrowserRouter([\n  { path: "/", element: <Home /> },\n]);'],
    ['React Router tutorial: pages and links', 'Example lessons', '6 years ago', '9:20', '<Switch>\n  <Route path="/" component={Home} />\n</Switch>'],
    ['React Router v6 tutorial: forms and redirects', 'Another example', '4 years ago', '24:51', 'const navigate = useNavigate();\nnavigate("/");'],
  ];
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Search</title><style>${BASE}
ytd-page-manager,ytd-search{display:block}ytd-search{padding:18px 20px}.ask{width:420px;padding:9px 14px;border:1px solid #c6c9c3;border-radius:3px;color:#0f0f0f;margin-bottom:20px}
ytd-video-renderer{display:grid;grid-template-columns:232px 1fr;gap:18px;margin-bottom:18px}.thumb{position:relative;height:130px;background:#1d2126;color:#e9ecef;overflow:hidden}.thumb pre{margin:16px 12px;font-size:10.5px;line-height:17px}.thumb b{position:absolute;right:7px;bottom:7px;padding:1px 5px;background:#000c;font-size:12px;font-weight:400}
#video-title{color:inherit;text-decoration:none;font-size:17px;line-height:1.35}ytd-video-meta-block{display:block;color:#606060;font-size:12px;line-height:19px}#channel-name a{color:inherit;text-decoration:none}#metadata-line span+span::before{content:" · "}</style></head><body><ytd-page-manager><ytd-search>
<div class="ask">react router tutorial</div>
${results.map(([title, by, age, length, code], i) => `<ytd-video-renderer><div class="thumb"><pre>${esc(code)}</pre><b>${length}</b></div><div><a id="video-title" href="/watch?v=example-000${i}">${esc(title)}</a><ytd-video-meta-block><div id="metadata-line"><span>Example</span><span>${age}</span></div><div id="channel-name"><a>${by}</a></div></ytd-video-meta-block></div></ytd-video-renderer>`).join('\n')}
</ytd-search></ytd-page-manager></body></html>`;
}

/* ---------- questions with answers ---------- */

const ANSWERS = [
  { id: 101, votes: 214, at: '2019-03-04 10:00:00Z', shown: 'Answered on 4 March 2019', html: '<p>Import it and call <code>ReactDOM.render</code> once, in index.js. It needs the component and the place on the page:</p><pre><code>import ReactDOM from "react-dom";\n\nReactDOM.render(&lt;App /&gt;, document.getElementById("root"));</code></pre><p>The rest of your app stays the way it is.</p>' },
  { id: 102, votes: 96, at: '2024-06-01 10:00:00Z', shown: 'Answered on 1 June 2024', html: '<p>With React 19 you make a root first, and then render into it:</p><pre><code>import { createRoot } from "react-dom/client";\n\ncreateRoot(document.getElementById("root")).render(&lt;App /&gt;);</code></pre>' },
];

export function questionPage({ title = 'How do I show my first component on the page?', words = 'I wrote a component, but the page stays empty. What am I missing?', tags = ['reactjs', 'javascript'], answers = ANSWERS } = {}) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${tags[0]} - ${esc(title)} - Stack Overflow</title><style>${BASE}
body{padding:22px 40px 700px;max-width:860px}.s-prose{font-size:15px}.s-prose pre{background:#f1f2ef;padding:12px 14px;border-radius:3px;margin:12px 0;font-size:13px;line-height:1.5}.s-prose :not(pre)>code{background:#f1f2ef;padding:2px 5px;border-radius:3px;font-size:13px}
.question .s-prose{margin:12px 0}.post-tag{display:inline-block;margin-right:6px;padding:3px 8px;background:#e6e9e2;border-radius:3px;color:#33423a;text-decoration:none;font-size:12px}h2{margin:26px 0 0;font-size:17px;font-weight:400}
.answer{display:grid;grid-template-columns:44px 1fr;gap:16px;padding:18px 0;border-bottom:1px solid #dfe1dc}.votes{font-size:20px;text-align:center;color:#55605a}.votes small{display:block;font-size:11px;line-height:1}.user-info{margin-top:10px;color:#6a736d;font-size:12px}
@media (max-width:600px){body{padding:18px 20px 700px}.answer{grid-template-columns:1fr;gap:4px}.votes{display:none}.s-prose pre{font-size:12px;padding:10px;overflow:hidden}}</style></head><body>
<div id="question-header"><h1 itemprop="name"><a class="question-hyperlink">${esc(title)}</a></h1></div>
<div class="question js-question" id="question"><div class="s-prose js-post-body" itemprop="text"><p>${esc(words)}</p></div><div class="post-taglist">${tags.map((t) => `<a href="/questions/tagged/${t}" class="s-tag post-tag" rel="tag">${t}</a>`).join('')}</div></div>
<h2>${answers.length} ${answers.length === 1 ? 'answer' : 'answers'}</h2><div id="answers">
${answers.map((a) => `<div id="answer-${a.id}" class="answer js-answer" data-answerid="${a.id}" itemprop="suggestedAnswer" itemscope itemtype="https://schema.org/Answer"><div class="votes">${a.votes}<small>votes</small></div><div class="answercell post-layout--right"><div class="s-prose js-post-body" itemprop="text">${a.html}</div><div class="user-info"><div class="user-action-time"><span title="${a.at}" class="relativetime">${a.shown}</span></div></div></div></div>`).join('\n')}
</div></body></html>`;
}

/* ---------- an article ---------- */

export function articlePage() {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Style a contact form with Tailwind CSS</title><style>${BASE}
body{font:16px/1.65 Georgia,serif;color:#22252a}main{max-width:464px;margin:0;padding:34px 10px 700px 44px}h1{font-size:31px;line-height:1.15;letter-spacing:-.01em}time{display:block;margin:10px 0 20px;color:#6b7075;font:13px Arial}h2{font-size:20px;margin:20px 0 6px}p{margin:0 0 14px}aside{position:absolute;left:560px;top:42px;width:320px;padding-left:24px;border-left:1px solid #dcdfd9;font:14px/1.45 Arial,sans-serif;color:#4c5157}aside b{display:block;margin-bottom:12px;color:#22252a}aside span{display:block;padding:10px 0;border-top:1px solid #eceeea}pre{background:#23282e;color:#e8ecef;padding:14px 16px;font-size:13px;line-height:1.55;margin:0 0 16px;overflow:hidden}
@media (max-width:600px){aside{display:none}h2{margin-top:26px}main{max-width:none;padding:26px 22px 700px}h1{font-size:27px}pre{font-size:12px}}</style></head><body><main><article>
<h1>Style a contact form with Tailwind CSS</h1><time datetime="2021-05-14">14 May 2021</time>
<p>A contact form is a good first project: a few fields, a button and a card around them. We make one from start to finish with Tailwind CSS 2.</p>
<h2>Set it up</h2><p>Make the settings file, and tell Tailwind CSS where your pages are. Everything you do not use is left out of the final file.</p><pre><code>npx tailwindcss init

// tailwind.config.js
module.exports = {
  purge: ['./*.html'],
}</code></pre>
<p>Your stylesheet starts with three lines:</p><pre><code>@tailwind base;
@tailwind components;
@tailwind utilities;</code></pre>
<h2>The card</h2><p>The form gets a white card that lets a little of the background through:</p><pre><code>&lt;form class="bg-white bg-opacity-75 p-6 rounded"&gt;</code></pre>
<p>Open the page, fill in the fields and send yourself a message.</p></article></main>
<aside><b>More on this blog</b><span>Choosing two colours that go together</span><span>Headings people read to the end</span><span>A photo page for a small shop</span><span>What to test before you go live</span></aside></body></html>`;
}
