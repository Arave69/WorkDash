import { useLayoutEffect, useRef } from "react";

/**
 * A highlight that slides to the current item: put `pill-track` on the container (ref `track`) and
 * `pill` on an empty span inside it (ref `pill`). The item is found by `selector`; it re-measures
 * after every render and whenever the item or the track resizes. Styles live in globals.css.
 */
export function useSlidingPill<T extends HTMLElement>(selector = "[aria-current]") {
  const track = useRef<T>(null);
  const pill = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const box = track.current;
    const p = pill.current;
    if (!box || !p) return;
    const item = box.querySelector<HTMLElement>(selector);
    if (!item) {
      p.style.visibility = "hidden";
      return;
    }
    const place = () => {
      p.style.visibility = "";
      p.style.transform = `translate(${item.offsetLeft}px, ${item.offsetTop}px)`;
      p.style.width = `${item.offsetWidth}px`;
      p.style.height = `${item.offsetHeight}px`;
    };
    place();
    // A track that scrolls sideways (tabs on a phone) brings the current item into view.
    if (item.offsetLeft < box.scrollLeft) box.scrollLeft = item.offsetLeft - 4;
    else if (item.offsetLeft + item.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = item.offsetLeft + item.offsetWidth - box.clientWidth + 4;
    // Slide only once it has a first position, so it doesn't fly in from the corner on load.
    const raf = requestAnimationFrame(() => box.setAttribute("data-ready", ""));
    const ro = new ResizeObserver(place);
    ro.observe(item);
    ro.observe(box);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  });

  return { track, pill };
}
