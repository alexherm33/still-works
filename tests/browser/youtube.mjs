// Written for the tests. The same element names, attributes and events as a YouTube watch page, but none of its content.
// Real YouTube is tested in run.mjs and more.mjs; it sometimes refuses automated browsers, and this copy never does.

const said = {
  copySqlSrvr: ['welcome to this course about databases', 'first you install SQL Server on your computer', 'then you open the program and connect to it', 'in SQL Server you can take the first ten rows with top', 'and that is how you read a table'],
  copySqlBoth: ['SQL is the language that you use for a database', 'you can use it in MySQL and in PostgreSQL', 'this is how you join two tables on a column', 'and this is how you sort the rows of the table'],
  copyMusic00: ['[Music]', '[Music]'],
  copyReact16: ['in this video we make our first component', 'at the end you call react dom dot render and that is it', 'and now you can see it in the browser'],
  copyReact00: ['in this video we give our component a colour', 'you write the name of the class in your file', 'and now you can see it in the browser'],
  copyDutch00: ['in deze video maken we een draaitabel', 'je klikt op invoegen en dan op draaitabel', 'daarna kies je de velden die je wilt zien'],
};
const about = {
  copySqlSrvr: { title: 'SQL Full Course for Beginners - From Zero to Hero', keywords: ['sql course', 'SQL Server', 'MySQL', 'data analysis'], shortDescription: 'My other course:\nPython https://example.com/python\nLearn coding and data analysis' },
  copySqlBoth: { title: 'SQL Explained in 100 Seconds', keywords: ['sql', 'database'], shortDescription: 'Learn the basics.' },
  copyMusic00: { title: 'How to use VLOOKUP in Excel', keywords: ['excel tutorial'], shortDescription: 'Find things in a table.' },
  copyReact16: { title: 'React Tutorial: your first component', keywords: ['react'], shortDescription: 'Learn React.' },
  copyReact00: { title: 'React Tutorial: give your component a colour', keywords: ['react'], shortDescription: 'Learn React.' },
  copyDutch00: { title: 'Hoe maak je een draaitabel in Excel?', keywords: [], shortDescription: 'Uitleg over draaitabellen.' },
};
const facts = Object.fromEntries(Object.entries(about).map(([id, v]) => [id, {
  videoDetails: { videoId: id, author: 'Test channel', lengthSeconds: '600', ...v },
  microformat: { playerMicroformatRenderer: { category: 'Education', publishDate: '2019-06-01T00:00:00-07:00' } },
  captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ languageCode: 'en' }] } },
}]));

const PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Copy for tests</title></head>
<body style="font:14px sans-serif;margin:20px;max-width:900px"><ytd-watch-flexy>
<div id="movie_player" style="height:200px;background:#ccc"></div>
<ytd-watch-metadata style="display:block"><div id="title"><h1></h1></div><p>Description</p></ytd-watch-metadata>
<ytd-video-description-transcript-section-renderer><button>Show transcript</button></ytd-video-description-transcript-section-renderer>
<ytd-engagement-panel-section-list-renderer target-id="engagement-panel-searchable-transcript" visibility="ENGAGEMENT_PANEL_VISIBILITY_HIDDEN"><div><button class="shut">Close</button></div><div class="list"></div></ytd-engagement-panel-section-list-renderer>
<ytd-comments></ytd-comments></ytd-watch-flexy>
<script>
const facts = ${JSON.stringify(facts)}, said = ${JSON.stringify(said)};
const id = () => new URLSearchParams(location.search).get('v') ?? location.pathname.split('/')[2];
const panel = document.querySelector('ytd-engagement-panel-section-list-renderer');
document.querySelector('#movie_player').getPlayerResponse = () => facts[id()];
document.querySelector('ytd-video-description-transcript-section-renderer button').onclick = () => {
  panel.setAttribute('visibility', 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED');
  setTimeout(() => {
    if (redrawing) return;
    panel.querySelector('.list').replaceChildren(...said[id()].map((words, i) => {
      const line = document.createElement('ytd-transcript-segment-renderer'), time = document.createElement('div'), text = document.createElement('span');
      time.className = 'segment-timestamp'; time.textContent = '0:' + String(i * 5).padStart(2, '0');
      text.className = 'segment-text'; text.textContent = words;
      line.append(time, text); return line;
    }));
  }, 300);
};
panel.querySelector('.shut').onclick = () => panel.setAttribute('visibility', 'ENGAGEMENT_PANEL_VISIBILITY_HIDDEN');
let redrawing = 0;
const draw = () => { document.querySelector('h1').textContent = facts[id()].videoDetails.title; };
/** The real YouTube only does this about half a second after the next video has opened. */
const redraw = () => { redrawing = 0; panel.querySelector('.list').replaceChildren(); panel.querySelector('.shut').click(); };
/** To another video without loading a page, like a click on YouTube. */
window.goTo = (next) => { document.dispatchEvent(new CustomEvent('yt-navigate-start')); history.pushState({}, '', '/watch?v=' + next); draw(); clearTimeout(redrawing); redrawing = setTimeout(redraw, 600); document.dispatchEvent(new CustomEvent('yt-navigate-finish')); };
draw();
</script></body></html>`;

/** Every video whose id starts with "copy" comes from this file. */
export async function copyOfYouTube(context) {
  await context.route(/^https:\/\/www\.youtube\.com\/(?:watch\?v=|live\/)copy/, (route) => route.fulfill({ contentType: 'text/html', body: PAGE }));
}
