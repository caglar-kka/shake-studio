/** Wird beim Build erzeugt, siehe vite.config.ts. null, solange Pflichtangaben fehlen. */
declare module 'virtual:rechtliches' {
  const legal: import('./kern/rechtliches').Legal | null;
  export default legal;
}
