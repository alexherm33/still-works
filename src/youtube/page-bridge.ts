/**
 * Runs in the page's own JavaScript world, because the player object is not visible to content scripts.
 * It only reads public facts about the current video and moves the playhead. It has no access to extension APIs.
 */
import { ANSWER, ASK, type Ask, type PlayerFacts } from './protocol.ts';

interface Player extends HTMLElement {
  getPlayerResponse?: () => any;
  seekTo?: (seconds: number, allowSeekAhead: boolean) => void;
}

document.addEventListener(ASK, (event) => {
  try {
    const ask = JSON.parse((event as CustomEvent<string>).detail) as Ask;
    const player = document.querySelector<Player>('#movie_player');
    if (ask.type === 'seek') { player?.seekTo?.(ask.seconds, true); return; }

    const response = player?.getPlayerResponse?.();
    const details = response?.videoDetails;
    // After a navigation the player can still hold the previous video for a moment: say nothing, the caller asks again.
    if (!details || details.videoId !== ask.id) return;
    const micro = response.microformat?.playerMicroformatRenderer;
    const facts: PlayerFacts = {
      id: details.videoId,
      title: String(details.title ?? ''),
      description: String(details.shortDescription ?? ''),
      tags: Array.isArray(details.keywords) ? details.keywords.map(String) : [],
      channel: String(details.author ?? ''),
      category: String(micro?.category ?? ''),
      published: String(micro?.publishDate ?? micro?.uploadDate ?? ''),
      lengthSeconds: Number(details.lengthSeconds) || 0,
      hasCaptions: Boolean(response.captions?.playerCaptionsTracklistRenderer?.captionTracks?.length),
    };
    document.dispatchEvent(new CustomEvent(ANSWER, { detail: JSON.stringify(facts) }));
  } catch { /* YouTube changed something. The content script gives up by itself after a few seconds. */ }
});
