// Binary local features. No party names, page positions, dates, sums or IDs.
const cues = [
  /\bbreak\b/i,
  /\bbreak\s*(?:day|dates?|point|option|rights?|clauses?)\b/i,
  /\b(?:earl(?:y|ier) |premature )?(?:determin(?:e|ation)|terminat(?:e|ion)|end|cease)\b/i,
  /\b(?:wish|desire|entitled|right|option|may|can|election|elects?|power)\b/i,
  /\b(?:tenant|lessee|either party)\b/i,
  /\b(?:landlord|lessor)\b/i,
  /\b(?:notices?|giv(?:e|ing)|serv(?:e|ing)|deliver(?:y|ing))\b/i,
  /\b(?:months?|weeks?|days?)\b/i,
  /\b(?:not less than|at least|prior|previous|advance)\b/i,
  /\b(?:anniversary|anniversaries|years? after|end of the)\b/i,
  /\b(?:19|20|21)\d{2}\b/,
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}[.,]?\s+\d{4}\b/i,
  /\b(?:damage|destroy|reinstatement|insured|forfeit|insolven|liquidat|default|breach|disclaimer|bankrupt)\w*/i,
  /\b(?:underlease|undertenant|sublease|management agreement|guarantor|superior lease)\b/i,
  /\b(?:rent review|renewal|yield up|rent free|insurance rent|review date|renew)\b/i,
  /\b(?:this lease|the term|the lease|the tenancy|this agreement)\b/i,
  /\b(?:means|definition|commencement|dated|includ(?:ing|ed)|date of (?:this|the) lease)\b/i,
  /\b(?:contents|index|table of|summary)\b|\.{4}/i,
  /\b(?:on or after|at any time|any time after|from and including)\b/i,
];
export function vector(s) {
  const x = cues.map((r) => +r.test(s));
  return x.concat([
    x[0] * x[10],
    x[1] * x[9],
    x[2] * x[3] * x[4],
    x[6] * x[7],
    x[6] * x[8],
    x[1] * x[11],
    x[3] * x[15],
    x[2] * x[10],
    x[0] * x[6],
  ]);
}
export function windows(text, page) {
  const chunks = [];
  for (let start = 0; start < text.length; start += 235) {
    const quote = text.slice(start, start + 485);
    if (quote.trim().length < 4) continue;
    const x = vector(quote);
    if (!x[0] && !x[2] && !x[9] && !x[16] && !(x[6] && x[7])) continue;
    chunks.push({ start, end: start + quote.length, page, quote, x });
    if (start + 485 >= text.length) break;
  }
  return chunks;
}
