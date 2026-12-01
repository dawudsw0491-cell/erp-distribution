/**
 * Kept as a no-op compatibility component.
 *
 * Do not mutate server-rendered page DOM here. Moving headings, injecting anchors,
 * or changing the element tree from an effect races with React hydration and causes
 * recoverable hydration errors. Back controls must be rendered by the page component.
 */
export default function BackLinkStyler() {
  return null;
}
