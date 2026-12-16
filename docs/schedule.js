// Scenario arithmetic only. These dates are planning proxies, not service advice.
export const validDate = (s) =>
  typeof s === "string" &&
  /^(19|20|21)\d\d-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
const day = (s) => Date.parse(s) / 86400000;
export function shift(s, months) {
  if (!validDate(s) || !Number.isInteger(months) || Math.abs(months) > 240) return null;
  const [y, m, d] = s.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  const result = new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
  return validDate(result) ? result : null;
}
export const priceOK = (x) => Number.isFinite(x) && x >= 0 && x <= 1e8 && Math.round(x * 100) / 100 === x;
export function timeline(input, years) {
  const { asOf, exit, months, service, delivery, holder, conditions } = input;
  const end = shift(asOf, years * 12);
  const explicit = validDate(input.serviceBoundary) && validDate(exit) && input.serviceBoundary < exit;
  const strict = explicit && input.strictlyBefore === true;
  const deadline = explicit
    ? input.serviceBoundary
    : Number.isInteger(months) && months > 0 && months <= 120
      ? shift(exit, -months)
      : null;
  const dated = !!end && validDate(exit);
  const inWindow = dated && exit >= asOf && exit < end;
  const span = end ? day(end) - day(asOf) : null;
  const remaining = inWindow ? day(end) - day(exit) : 0;
  const blocks = [];
  if (!end) blocks.push("Set the planning date");
  if (!validDate(exit)) blocks.push("No confirmed break date");
  else if (dated && exit < asOf) blocks.push("Break date has passed");
  else if (dated && exit >= end) blocks.push("Break falls outside the horizon");
  if (input.rolling && validDate(input.threshold) && validDate(exit) && exit < input.threshold)
    blocks.push("Before the rolling threshold");
  if (input.serviceBoundary && !explicit) blocks.push("Review the service boundary");
  if (!deadline) blocks.push("Review the notice length and break date");
  else if (!validDate(service)) blocks.push("Set the effective notice date");
  else if (service > deadline || (strict && service === deadline)) blocks.push("Notice would be late");
  else if (service < asOf && delivery !== "served") blocks.push("Past service needs a recorded assumption");
  else if (service > asOf && delivery === "served")
    blocks.push("Future service cannot be recorded as completed");
  if (!["served", "planned"].includes(delivery)) blocks.push("Check the service method and timing");
  if (!["tenant", "both"].includes(holder)) blocks.push("No supported tenant option");
  const keys = Object.keys(conditions || {});
  if (!keys.includes("scope") || !keys.includes("remainder")) blocks.push("Review scope and all conditions");
  for (const key of keys)
    if (conditions[key] !== "yes") blocks.push((conditions[key] === "no" ? "Failed · " : "Review · ") + key);
  let price = null,
    low = null,
    high = null;
  if (input.kind === "fixed" && priceOK(input.fixed)) price = input.fixed;
  else if (input.kind === "zero" && input.explicitZero) price = 0;
  else if (input.kind === "estimate" && priceOK(input.estimate) && input.note?.trim()) price = input.estimate;
  else if (
    input.kind === "formula" &&
    priceOK(input.annualRent) &&
    input.factor > 0 &&
    input.factor <= 120 &&
    input.note?.trim()
  ) {
    const total = Math.round((input.annualRent * 100 * input.factor) / 12) / 100;
    if (priceOK(total)) price = total;
  } else if (
    input.kind === "range" &&
    priceOK(input.low) &&
    priceOK(input.high) &&
    input.high >= input.low &&
    input.note?.trim()
  ) {
    low = input.low;
    high = input.high;
  }
  if (delivery === "served" && !input.note?.trim())
    blocks.push("Record the evidence for prior service and verify the lease term");
  if (input.manual && !input.note?.trim()) blocks.push("Record the date or notice assumption");
  const gatesPassed = !blocks.length;
  if (price === null) blocks.push(low === null ? "No priced fee" : "Range only · exact fee unknown");
  return {
    asOf,
    exit,
    end,
    months,
    deadline,
    strict,
    service,
    span,
    remaining,
    inWindow,
    blocks,
    gatesPassed,
    price,
    low,
    high,
    eligible: !blocks.length,
    daysToDeadline: deadline && end ? day(deadline) - day(asOf) : null,
  };
}
export function datedEconomics(clock, years, stayAnnual, moveAnnual, movingCost) {
  if (!clock.inWindow) return { ceiling_gbp: null, saving_range: null, cost: null, post_exit_days: 0 };
  const gain = Math.round(((stayAnnual - moveAnnual) * years * clock.remaining) / clock.span);
  const ceiling = gain - movingCost;
  return {
    ceiling_gbp: ceiling / 100,
    post_exit_days: clock.remaining,
    saving_range:
      clock.low === null
        ? null
        : [ceiling - Math.round(clock.high * 100), ceiling - Math.round(clock.low * 100)].map((p) => p / 100),
    cost: clock.price === null ? null : stayAnnual * years - ceiling + Math.round(clock.price * 100),
  };
}
