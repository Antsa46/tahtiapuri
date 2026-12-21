/** Only this explicit shortcut selects the local sky query. Model output never triggers it. */
export function isMapFollowUp(prompt: string): boolean {
  const normalized = prompt.trim().toLocaleLowerCase("fi").replace(/\s+/gu, " ");
  return /^(?:entä )?(?:kahden|2) tunnin (?:päästä|kuluttua)(?: ?\?)?$/u.test(normalized);
}
