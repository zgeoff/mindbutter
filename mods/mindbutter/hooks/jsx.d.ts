// The host compiles JSX to calls of a global `h`, over the elements a render hook takes from
// `$.ui.resolve`. Declared as far as this mod writes JSX.
// The host compiles JSX to calls of a global by this name.
// oxlint-disable-next-line eslint/id-length
declare const h: (tag: unknown, props: unknown, ...children: unknown[]) => unknown;

declare namespace JSX {
  type Element = unknown;
  type IntrinsicElements = Record<string, never>;
}
