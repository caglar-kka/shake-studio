/** Wird beim Build erzeugt, siehe vite.config.ts. null, solange Pflichtangaben fehlen. */
/** Der Name des Anbieters für „Über Shake-Studio“, zur Build-Zeit aus anbieter.txt; leer, wenn er fehlt. */
declare module 'virtual:ueber' {
  const ueber: { name: string };
  export default ueber;
}

declare module 'virtual:rechtliches' {
  const legal: import('./kern/rechtliches').Legal | null;
  export default legal;
}
