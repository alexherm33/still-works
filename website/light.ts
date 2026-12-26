/** The film at the top lights the space around it, like a screen in a dark room: a very small, blurred copy of what it shows. */
const [WIDE, HIGH, ROOM] = [72, 45, 14];

export function light(video: HTMLVideoElement): void {
  const canvas = document.createElement('canvas');
  canvas.className = 'light';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = WIDE + 2 * ROOM;
  canvas.height = HIGH + 2 * ROOM;
  video.before(canvas);
  const pen = canvas.getContext('2d')!;
  /** At a strength below 1 the light moves gradually from the last picture to this one. */
  const cast = (from: CanvasImageSource, strength: number) => {
    pen.globalAlpha = strength;
    pen.filter = 'none';
    pen.globalCompositeOperation = 'destination-out';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.filter = 'blur(6px)';
    pen.globalCompositeOperation = 'lighter';
    pen.drawImage(from, ROOM, ROOM, WIDE, HIGH);
  };
  // Until it plays, the light comes from its first picture.
  const first = new Image();
  first.onload = () => { if (video.currentTime === 0) cast(first, 1); };
  first.src = /url\("(.*?)"\)/.exec(getComputedStyle(video).backgroundImage)?.[1] ?? '';
  let timer = 0;
  const follow = () => { cast(video, 0.3); };
  video.addEventListener('play', () => { clearInterval(timer); timer = window.setInterval(follow, 120); });
  video.addEventListener('pause', () => clearInterval(timer));
  video.addEventListener('seeked', () => cast(video, 1));
}
