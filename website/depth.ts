/** Screens on the page are solid: they have sides. They stand still, except that a screen further down turns to the reader once, when it comes into view. */
import { h } from '../src/ui/dom.ts';

/** The four sides of a block. They are behind its front, so only the ones that are turned to you can be seen. */
export const sides = (): HTMLElement[] => ['l', 'r', 't', 'b'].map((s) => h('i', { class: `side side-${s}`, 'aria-hidden': 'true' }));

const arrive = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    target.querySelector('.slab')!.classList.remove('waiting');
    arrive.unobserve(target);
  }
}, { threshold: 0.3 });

for (const slab of document.querySelectorAll<HTMLElement>('.slab')) {
  slab.append(...sides());
  const stage = slab.parentElement!;
  // The eye of the viewer is on the side that the screen turns away from the text.
  stage.classList.toggle('from-right', slab.dataset.side === '-1');
  // The film at the top moves by itself, so its screen does not. What is watched has to stand still: the stage, because the screen turns.
  if (slab.classList.contains('screen') || matchMedia('(prefers-reduced-motion: reduce)').matches) continue;
  slab.classList.add('waiting');
  arrive.observe(stage);
}
