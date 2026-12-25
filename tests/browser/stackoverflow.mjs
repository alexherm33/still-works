// Written for the tests. Same elements and attributes as a Stack Overflow question, but none of its text.
// `classic` is the layout of December 2026. `other` has none of its class names, only the descriptions for search engines.

const reactAnswers = [
  { id: 101, asked: '2019-03-04 10:00:00Z', html: '<p>Import it and call <code>ReactDOM.render</code> once, in index.js:</p><pre><code>import ReactDOM from "react-dom";\nReactDOM.render(&lt;App /&gt;, document.getElementById("root"));</code></pre><p>Everything else in your app stays the way it is.</p>', comment: "This doesn't work in React 19, render was removed." },
  { id: 102, asked: '2024-06-01 10:00:00Z', html: '<p>With React 19 you make a root first, and then render into it. That is the only way that is left.</p><pre><code>createRoot(document.getElementById("root")).render(&lt;App /&gt;);</code></pre>', comment: '' },
];

const classic = (a) => `<div id="answer-${a.id}" class="answer js-answer" data-answerid="${a.id}" itemprop="suggestedAnswer" itemscope itemtype="https://schema.org/Answer">
  <div class="post-layout"><div class="answercell post-layout--right">
    <div class="s-prose js-post-body" itemprop="text">${a.html}</div>
    <div class="user-info"><div class="user-action-time">answered <span title="${a.asked}" class="relativetime">some time ago</span></div></div>
    ${a.comment ? `<ul class="comments-list"><li id="comment-${a.id}9" class="comment js-comment"><span class="comment-copy">${a.comment}</span> <a class="comment-user" href="/users/1">reader1</a> <a class="comment-link" href="#comment${a.id}9_${a.id}"><span title="2025-01-01 10:00:00Z" class="relativetime-clean">later</span></a></li></ul>` : ''}
  </div></div></div>`;

const other = (a) => `<article id="answer-${a.id}" itemprop="suggestedAnswer" itemscope itemtype="https://schema.org/Answer">
  <div itemprop="text">${a.html}</div><footer>Answered <time itemprop="dateCreated" datetime="${a.asked.replace(' ', 'T')}">some time ago</time></footer></article>`;

/** An answer with one paragraph and one block of code. */
export const answer = (id, year, words, code) => ({ id, asked: `${year}-03-04 10:00:00Z`, html: `<p>${words}</p><pre><code>${code}</code></pre>`, comment: '' });

/** `late` adds the answers a moment after the page has loaded. */
export function questionPage({ layout = 'classic', tags = ['javascript', 'reactjs'], title = 'How do I put my first component on the page?', late = false, answers = reactAnswers } = {}) {
  const list = answers.map(layout === 'classic' ? classic : other).join('\n');
  const links = tags.map((t) => `<a href="/questions/tagged/${t}" class="${layout === 'classic' ? 's-tag post-tag' : ''}" rel="tag">${t}</a>`).join(' ');
  const body = layout === 'classic'
    ? `<div id="question-header"><h1 itemprop="name"><a class="question-hyperlink">${title}</a></h1></div>
       <div class="question js-question" id="question"><div class="s-prose js-post-body" itemprop="text"><p>I have a component and an empty page. What do I write to see it?</p></div><div class="post-taglist">${links}</div></div>
       <div id="answers">${late ? '' : list}</div>`
    : `<main itemscope itemtype="https://schema.org/Question"><h1>${title}</h1><div itemprop="text"><p>I have a component and an empty page. What do I write to see it?</p></div><p>${links}</p><section id="answers">${late ? '' : list}</section></main>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${tags[0]} - ${title} - Stack Overflow</title></head>
<body style="font:15px sans-serif;max-width:760px;margin:20px auto">${body}
${late ? `<template id="later">${list}</template><script>setTimeout(() => document.getElementById('answers').append(document.getElementById('later').content), 1500)</script>` : ''}</body></html>`;
}
