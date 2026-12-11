/** O autoatendimento do benfeitor só aparece com `DONOR_SELF_SERVICE=true`. */
export function donorSelfServiceEnabled(): boolean {
  return process.env.DONOR_SELF_SERVICE?.trim() === "true";
}
