// Propose lease ranges for a reviewer. A heading is only a starting point.
// A page index here is zero-based. Returned PDF page numbers include both ends.
const EXHIBIT = /\bexhibit\s+(?:no\.?\s*)?(\d+(?:\.\d+)*[a-z]?)\b/i;
const REGISTRY = /\blr\s*[1il][.: ]+\s*(?:date of (?:the )?lease|.{0,150}\blr\s*2[.: ])/i;
const TITLE =
  /\b(?:(?:under|sub)[ -]?)?lease\s+(?:of|relating to|in respect of|for|by reference|between|agreement|particulars|dated)\b/i;
const PREFIX =
  /^[\s\d()._/-]*(?:a )?(?:(?:new|business|commercial|office|renewal|retail|property|industrial|short form|building|deed of)\s+)*(?:under|sub)?lease\b/i;
const OPENING = /^.{0,95}?\bthis (?:under|sub)?lease (?:is |was )?(?:made|dated|entered into)\b/i;
// A title, register entry or list of particulars can precede the first recital.
// Actual exercise wording followed by a fresh introduction of parties is different.
const EXERCISE =
  /\b(?:tenant|landlord|lessee|lessor|either party)\s+(?:may|can|(?:is|shall be) entitled to|(?:has|shall have) (?:the|a) right to)\s+(?:end|terminate|determine|break|bring\b.{0,50}\bto an end|(?:give|serve) (?:a |the )?break notice)\b/i;
const BREAK_SUM = /\bbreak (?:payment|fee|premium|penalty)\b.{0,55}(?:£|GBP)\s*\d/i;
const SIDE_DOCUMENT =
  /\b(?:amendment (?:no\.? \d+ )?(?:of|to)|(?:lease|tenancy) amendment|deed of (?:variation|assignment|surrender|rectification|amendment)|(?:rent |security |rent security )?deposit (?:deed|agreement)|licen[cs]e (?:to|for) (?:assign|alter)|agreement for (?:a )?lease|assignment of (?:a |the )?lease|side letter)\b/i;
const OTHER =
  /^(?:loan(?: and security)? agreement|employment agreement|licen[cs]e agreement|service agreement|signature[s]? pursuant to the requirements of the securities)\b/i;
const ACCOUNTS =
  /^(?:(?:table of contents|page)?\s*(?:\d+\s+)?)(?:consolidated (?:financial|balance|statements)|notes to (?:the )?(?:consolidated )?financial|form (?:10-[kq]|20-f)|annual report|report of independent|certification (?:of|pursuant)|(?:united states )?securities and exchange commission)\b/i;
const INDEX = /^(?:index (?:of|to) exhibits|exhibit (?:list|index)|list of exhibits|item \d+\.? exhibits)\b/i;
const CONTENTS =
  /^(?:(?:table of )?contents|(?:schedule|annex(?:ure)?) \d+|(?:office |commercial |business )?lease (?:information|summary|liabilities|expenses|payments|accounting|costs|obligations|term|incentives))\b/i;

function describe(raw) {
  const text = raw
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^docusign envelope id:\s*[a-f0-9-]{18,}\s*(?:[a-f0-9]{4,8}\s+)?/i, "");
  const head = text.slice(0, 520);
  const exhibit = EXHIBIT.exec(text);
  const listings =
    INDEX.test(head) || (exhibit && EXHIBIT.test(text.slice(exhibit.index + exhibit[0].length, 750)));
  const divider =
    !listings &&
    !CONTENTS.test(head) &&
    exhibit &&
    (exhibit.index < 55 || (text.length < 950 && exhibit.index + exhibit[0].length >= text.length - 4));
  const heading = divider ? head.replace(EXHIBIT, "").trim() : head;
  const dated = /^date(?:d)?\b/i.test(heading) || /\bDATED\b/.test(heading.slice(0, 250));
  const derivative = SIDE_DOCUMENT.exec(heading.slice(0, 300));
  // A definition citing "a deed of variation dated ..." is not a new deed.
  const side =
    derivative &&
    (derivative.index === 0 ||
      dated ||
      divider ||
      /^(?:first|second|third|fourth|fifth|\d+(?:st|nd|rd|th)|office|commercial|business|retail|industrial)\s+$/i.test(
        heading.slice(0, derivative.index),
      ));
  const stop = side || OTHER.test(heading) || ACCOUNTS.test(heading) || listings;
  const tenant = /\b(?:tenant|lessee)\b/i.test(text);
  const landlord = /\b(?:landlord|lessor)\b/i.test(text);
  const body =
    /\b(?:break (?:date|option|clause|notice)|demise and rent|tenant.s (?:option|covenants)|prescribed clauses|term commencement date|annual rent)\b/i.test(
      text,
    );
  const opening = OPENING.test(heading);
  const introducesParties =
    opening &&
    /\b(?:between|parties)\b/i.test(heading) &&
    !/\b(?:parties (?:specified|identified|set out|named) in|as set out in (?:clause )?LR\d)/i.test(heading);
  const operative = !CONTENTS.test(heading) && (EXERCISE.test(text) || BREAK_SUM.test(text));
  const title =
    !stop &&
    !CONTENTS.test(heading) &&
    ((PREFIX.test(heading) &&
      !/^lease\s+(?:shall|will|may|to|is|or|and|which|in accordance)\b/i.test(heading)) ||
      (!opening && dated && /\b(?:under|sub)?lease\b/i.test(heading)) ||
      (!opening && TITLE.test(heading) && (divider || (text.length <= 900 && /\bLEASE\b/.test(heading)))) ||
      (/\b(?:office|commercial|renewal|business) lease\b/i.test(heading.slice(0, 180)) &&
        ((tenant && landlord) || dated)));
  return {
    exhibit: divider ? exhibit[1] : null,
    markerOnly: divider && !heading,
    registry: REGISTRY.test(head),
    attachment: text.length < 260 && /^annex\s*\d+\b/i.test(heading),
    survey:
      /\b(?:condition survey|photo(?:graphic)? survey|survey commentary|key performance indicators)\b/i.test(
        heading,
      ),
    renewal: /\brenewal lease\b/i.test(heading),
    particulars: /^(?:(?:under|sub)[ -]?)?lease particulars\b/i.test(heading),
    underlease: /\bunder[ -]?lease\b/i.test(heading),
    signed: /\b(?:(?:executed|signed) as a deed|in witness whereof|signature of witness)\b/i.test(text),
    lease: /\b(?:under|sub)?lease\b/i.test(text),
    contents: CONTENTS.test(heading),
    amendment:
      side &&
      /\b(?:amendment|variation|assignment|surrender)\b/i.test(derivative[0]) &&
      /\b(?:(?:under|sub)?lease|tenancy|deed of (?:variation|assignment|surrender))\b/i.test(heading),
    side,
    title,
    opening,
    introducesParties,
    operative,
    stop,
    tenant,
    landlord,
    body,
  };
}

export function segment(pageTexts) {
  const pages = pageTexts.map(describe);
  const sections = [];
  let current,
    inSideDocument = false;

  function finish(end, annex = false) {
    if (!current) return;
    const { start, kind, cover, exhibit, operative, splitAtRecital } = current;
    current = undefined;
    const range = pages.slice(start, end);
    const registry = range.some((p) => p.registry);
    const parties = range.some((p) => p.landlord) && range.some((p) => p.tenant);
    const body = range.some((p) => p.body);
    // Keep a cover only when the pages up to the next boundary support it.
    if (!registry && !parties && !body && !operative) return;
    const title = cover.renewal ? "Renewal lease" : cover.underlease ? "Underlease" : "Lease";
    const basis =
      kind === "cover"
        ? "Lease heading"
        : kind === "registry"
          ? "Land Registry clauses"
          : kind === "opening"
            ? "Lease opening"
            : "Lease wording";
    const reason = [basis];
    if (registry && kind !== "registry") reason.push("Land Registry clauses");
    if (parties) reason.push("landlord and tenant wording");
    if (body || operative) reason.push("lease terms");
    let caveat = "";
    if (splitAtRecital) caveat = " Check the boundary before a new introduction of parties.";
    else if (annex) caveat = " Check the separate annexes that follow.";
    else if (pages[end]?.amendment) caveat = " Review the separate amendment or transfer that follows.";
    sections.push({
      start: start + 1,
      end,
      title: exhibit ? title + " · Exhibit " + exhibit : title,
      reason: reason.join(", ") + "." + caveat,
      confidence: kind === "cover" && (registry || (parties && body)) && !caveat ? "high" : "review",
    });
  }

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const afterSignature = pages[i - 1]?.signed;
    const newExhibit = p.exhibit && (p.markerOnly || p.exhibit !== current?.exhibit);
    const cover = p.title && (!current || newExhibit || !p.particulars || afterSignature);
    if (current?.operative && p.introducesParties && !newExhibit && !cover) {
      current.splitAtRecital = true;
    }
    const anotherOpening =
      p.opening && (current?.kind === "opening" || afterSignature || current?.splitAtRecital);
    if (newExhibit || p.stop || cover || anotherOpening) finish(i);
    if (p.side) inSideDocument = true;
    else if (newExhibit || p.title) inSideDocument = false;
    if (p.stop || p.markerOnly || inSideDocument) continue;
    if (p.attachment && pages.slice(i + 1, i + 6).some((x) => x.survey)) {
      finish(i, true);
    } else if (!current && !p.contents && (p.title || p.registry || p.opening)) {
      const separateMarker = !p.exhibit && pages[i - 1]?.markerOnly && (sections.at(-1)?.end ?? 0) < i;
      current = {
        start: separateMarker ? i - 1 : i,
        kind: p.title ? "cover" : p.registry ? "registry" : "opening",
        exhibit: separateMarker ? pages[i - 1].exhibit : p.exhibit,
        cover: p,
      };
    }
    if (current && p.operative) current.operative = true;
  }
  finish(pages.length);
  if (
    !sections.length &&
    pages.length &&
    pages[0].tenant &&
    pages[0].landlord &&
    pages[0].lease &&
    !pages.some((p) => p.stop || p.contents || p.exhibit)
  ) {
    current = { start: 0, kind: "wording", cover: pages[0] };
    finish(pages.length);
  }
  return sections;
}
