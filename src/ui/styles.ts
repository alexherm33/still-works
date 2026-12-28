/** Shared by the panel and the line in search results. */
export const COLORS = `:host{--ink:#0f0f0f;--soft:#5a5c59;--line:#cfd1cd;--ground:#f3f4f1;--hover:#e6e8e3;--link:#1a56b0;
 --works:#1d6a3d;--some:#855500;--outdated:#b0261c;--unknown:#5a5c59}
:host([data-dark]){--ink:#f1f1f1;--soft:#adafab;--line:#454843;--ground:#1c1e1b;--hover:#2a2d28;--link:#8ab6ff;
 --works:#85d3a0;--some:#f1ba45;--outdated:#ff978b;--unknown:#adafab}
`;

/** Styles for the badge and panel. They live inside a shadow root, so the website and the extension cannot affect each other. */
export const STYLES = `${COLORS}
/* !important, because a website's own rules for "*" reach the element that holds the shadow root. */
:host{all:initial!important;display:block!important;margin:4px 0 8px!important;font:400 14px/20px Roboto,Arial,sans-serif!important;color:var(--ink)!important}
*{box-sizing:border-box}
/* The panel is in English, also on a page that reads from right to left. */
.badge,.bar,.panel{direction:ltr}
button,a{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--link);outline-offset:2px}
.badge{display:inline-flex;align-items:center;gap:8px;min-height:32px;margin-left:-6px;padding:4px 6px;border:0;border-radius:3px;background:none;cursor:pointer;text-align:left}
.badge:hover,.badge[aria-expanded=true]{background:var(--hover)}
.badge strong{font-weight:500}
.badge .span{color:var(--soft);font-variant-numeric:tabular-nums}
.badge .chev{width:10px;height:10px;flex:none;color:var(--soft)}
.badge[aria-expanded=true] .chev{transform:rotate(180deg)}
.mark{flex:none;color:var(--tone,var(--ink));overflow:visible}
.mark .fill{fill:currentColor}
.mark .line{fill:none;stroke:currentColor;stroke-width:1.5;stroke-linejoin:round;stroke-linecap:round}
.mark .dash{stroke-dasharray:2 2.1}
.mark .cut{fill:none;stroke:var(--ground);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.works{--tone:var(--works)}.some{--tone:var(--some)}.outdated{--tone:var(--outdated)}.unknown,.busy{--tone:var(--unknown)}
.panel{max-width:680px;margin-top:4px;padding:14px 16px 12px;background:var(--ground);border-top:2px solid var(--tone,var(--line));border-radius:0 0 3px 3px}
.panel[hidden]{display:none}
h3{margin:16px 0 4px;font-size:14px;line-height:20px;font-weight:500}
p{margin:0 0 4px}
.soft{color:var(--soft)}
.next{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 10px;margin:8px 0}
.next a{font-weight:500}
.next span{font-size:13px;overflow-wrap:anywhere}
.ruler{margin:2px 0 14px;container-type:inline-size}
@container (max-width:420px){.key .roomy{display:none}}
.track{position:relative;height:36px;margin:0 6px}
.track::before{content:"";position:absolute;left:0;right:0;top:11px;height:1px;background:var(--soft)}
.tick{position:absolute;top:8px;width:1px;height:7px;background:var(--soft)}
.key{position:absolute;top:6px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:3px;color:var(--ink)}
.key .mark{background:var(--ground);box-shadow:0 0 0 1px var(--ground)}
.key b{font:400 12px/16px Roboto,Arial,sans-serif;color:var(--soft);font-variant-numeric:tabular-nums}
.ends{display:flex;justify-content:space-between;gap:12px;font-size:12px;line-height:16px;font-variant-numeric:tabular-nums}
ul{list-style:none;margin:0;padding:0}
.changes>li{display:grid;grid-template-columns:11px 1fr;gap:0 9px;padding:9px 0;border-top:1px solid var(--line)}
.changes>li:first-child{border-top:0;padding-top:4px}
.changes .mark{margin-top:5px}
.names{overflow-wrap:anywhere}
.names s{text-decoration-thickness:1px;color:var(--soft)}
.where{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;color:var(--soft);font-size:13px}
.time{min-height:26px;padding:2px 5px;margin-left:-5px;border:0;border-radius:3px;background:none;color:var(--link);cursor:pointer;font-variant-numeric:tabular-nums}
.spot{display:block;width:100%;min-height:26px;padding:3px 7px;border:0;border-left:1px solid var(--soft);background:none;color:var(--link);font-size:13px;line-height:18px;text-align:left;overflow-wrap:anywhere;cursor:pointer}
.spot:hover{background:var(--hover)}
.badge[hidden]{display:none}
.bar{display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:13px;color:var(--soft)}
.bar select{flex:1;min-width:0;min-height:32px;padding:2px 6px;border:1px solid var(--line);border-radius:3px;background:var(--ground);color:var(--ink);font:inherit}
.bar .title{flex:1}
.close{display:grid;place-items:center;width:32px;height:32px;flex:none;border:0;border-radius:3px;background:none;cursor:pointer}
.close:hover{background:var(--hover)}
:host([data-float]){direction:ltr!important;box-sizing:border-box!important;position:fixed!important;z-index:2147483647!important;inset:12px 12px auto auto!important;width:min(470px,calc(100vw - 24px))!important;max-height:calc(100vh - 24px)!important;overflow:auto!important;margin:0!important;padding:10px 14px!important;background:var(--ground)!important;border:1px solid var(--soft)!important;border-radius:3px!important}
:host([data-float]) .panel{padding:10px 0 2px}
.time+.time{margin-left:-8px}
.time:hover,.plain:hover{background:var(--hover)}
.also{margin-top:12px;padding-top:12px;border-top:2px solid var(--line)}
.also h3{margin-top:0}
.example{margin:2px 0 4px}
.example summary{display:inline-block;min-height:26px;padding:3px 5px;margin-left:-5px;border-radius:3px;color:var(--link);font-size:13px;line-height:20px;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.example summary::-webkit-details-marker{display:none}
.example summary:hover{background:var(--hover)}
.example h4{display:flex;justify-content:space-between;align-items:center;min-height:28px;margin:4px 0 0;font-size:13px;line-height:20px;font-weight:400;color:var(--soft)}
.example pre{margin:0;padding:8px 10px;max-height:320px;overflow:auto;background:var(--hover);border-radius:3px;font:12px/18px Consolas,Menlo,monospace;tab-size:2;white-space:pre}
.example pre.old{color:var(--soft)}
a{color:var(--link);text-underline-offset:2px}
blockquote{margin:0;padding:7px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}
blockquote:first-of-type{border-top:0}
.foot{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 16px;margin-top:12px;padding-top:8px;border-top:1px solid var(--line);font-size:13px;color:var(--soft)}
.plain{padding:2px 5px;margin:-2px -5px;border:0;border-radius:3px;background:none;color:var(--link);cursor:pointer;text-decoration:underline;text-underline-offset:2px}
@media (pointer:coarse){.badge,.time,.plain,.example summary{min-height:44px}.next a{padding:12px 0}}
@media (forced-colors:active){.badge{border:1px solid}.panel{border:1px solid}}
`;
