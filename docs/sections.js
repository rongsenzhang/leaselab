// Propose lease ranges for a reviewer. A heading is only a starting point.
// A page index here is zero-based. Returned PDF page numbers include both ends.
const EXHIBIT = /\bexhibit\s+(?:no\.?\s*)?(\d+(?:\.\d+)*[a-z]?)\b/i;
const REGISTRY = /\blr\s*[1il][.: ]+\s*(?:date of (?:the )?lease|.{0,150}\blr\s*2[.: ])/i;
const TITLE =
  /\b(?:(?:under|sub)[ -]?)?lease\s+(?:of|relating to|in respect of|for|by reference|between|agreement|particulars|dated)\b/i;
const PREFIX =
  /^[\s\d()._/-]*(?:a )?(?:(?:new|business|commercial|office|renewal|retail|property|industrial|short form|building|deed of)\s+)*(?:under|sub)?lease\b/i;
// The prescribed particulars can be followed by a second heading which
// introduces the parties to that very lease. A surety covenant can also
// start a page with "new lease", without creating another instrument.
const FORMAL_RECITAL = /^(?:under|sub)?lease\s+(?:dated|made)\b.{0,85}?\bbetween\b/i;
const COVENANT =
  /^(?:\d+(?:\.\d+)*\.?\s+)?(?:a\s+)?new lease (?:on|following|upon|after|in the event of) (?:a |the )?(?:disclaimer|forfeiture|termination|surrender)\b/i;
const REPORT_APPENDIX = /^(?:[a-z][a-z -]{0,60} )?report\s+(?:appendix|annex(?:ure)?)\s+[a-z0-9]+\b/i;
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
    .replace(/^[\s|!*:;,]+/, "")
    .replace(/^docusign envelope id:\s*[a-f0-9-]{18,}\s*(?:[a-f0-9]{4,8}\s+)?/i, "");
  const envelope = /\bdocusign envelope id:\s*([a-f0-9-]{18,})\b/i.exec(raw)?.[1].toLowerCase();
  const officialFooter = /\bthis official copy is incomplete without the preceding notes page\.?$/i;
  const official = officialFooter.test(text);
  // A scan may omit the first row of a register table. Require two
  // independent consecutive prescribed headings before accepting LR2.
  const register =
    REGISTRY.test(text.slice(0, 520)) ||
    (/\blr\s*2[.:, ]+\s*title numbers?\b/i.test(text.slice(0, 130)) &&
      /\blr\s*3[.:, ]+\s*parties to (?:the|this) lease\b/i.test(text.slice(0, 1300)));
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
  // A scanned cover can have a bundle folio, a damaged date or punctuation
  // around its title. Require a short page and an introduction of parties.
  const shortCover =
    text.length < 500 &&
    /\b(?:under|sub)?lease\s*[:;,.-]\s+(?:relating to|of|in respect of)\b/i.test(head.slice(0, 100)) &&
    /\bbetween\b/i.test(head);
  const letter =
    /\bdear\s+/i.test(head) &&
    /\b(?:council|borough|office|tel|telephone|email|www)\b|@/i.test(head) &&
    !/\b(?:schedule|annex(?:ure)?|appendix|specimen|form of)\b/i.test(head);
  const reportAppendix = text.length < 280 && REPORT_APPENDIX.test(heading);
  const stop = side || OTHER.test(heading) || ACCOUNTS.test(heading) || listings || reportAppendix;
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
  const wrapper =
    !/\b(?:means|amendment|previous lease|side letter)\b/i.test(heading) &&
    text.length < 850 &&
    /\b(?:under|sub)?lease\b/i.test(heading) &&
    /\(1\).*\(2\)|\bbetween\b|\bdated\b/i.test(heading) &&
    !/\b(?:summary|contents|reference only|incentives)\b/i.test(heading) &&
    (TITLE.test(heading) || /\b(?:counterpart|reversionary|commercial) lease\b/i.test(heading));
  const title =
    !stop &&
    !COVENANT.test(heading) &&
    !CONTENTS.test(heading) &&
    (shortCover ||
      wrapper ||
      (PREFIX.test(heading) &&
        !/^lease\s+(?:shall|will|may|to|is|or|and|which|plans?|in accordance)\b/i.test(heading)) ||
      (!opening && dated && /\b(?:under|sub)?lease\b/i.test(heading)) ||
      (!opening && TITLE.test(heading) && (divider || (text.length <= 900 && /\bLEASE\b/.test(heading)))) ||
      (/\b(?:office|commercial|renewal|business) lease\b/i.test(heading.slice(0, 180)) &&
        ((tenant && landlord) || dated)));
  return {
    wrapper,
    extension:
      /^(?:[\s\d_.:;,|()»@’'{}-]*)(?:term|rent|tenant|landlord|premises)\b/i.test(heading) &&
      /\b(?:contractual term|term commencement date|rent commencement date|termination date|use classes order)\b/i.test(
        heading,
      ),
    continuation:
      /^(?:lease\s*\((?:or|and|other than)|lease\s+(?:as |means |whether )|date of (?:this|the) lease (?:and|or|but))|\b(?:in this deed|in this agreement)\b/i.test(
        heading,
      ) && !TITLE.test(heading.slice(0, 95)),
    renewalBody:
      /\b(?:definitions and interpretation|lease particulars|lr\s*[1-6]\b|clause lr\d|means this lease)\b/i.test(
        heading,
      ),
    standalone:
      /\b(?:between|dated|parties|relating to|in respect of|\(1\).{0,165}\(2\))\b/i.test(heading) &&
      !/^\s*date of (?:this |the )?lease\b/i.test(heading),
    // An envelope can contain several executed documents. Retain this
    // signal only for an adjacent cover sheet and first formal recital.
    envelope,
    coverSheet:
      title && text.length <= 650 && dated && TITLE.test(heading) && !body && !operative && !divider,
    exhibit: divider ? exhibit[1] : null,
    letter,
    folio: /^(?:page\s*)?[\d\s./()-]*$/i.test(text),
    markerOnly: divider && !heading,
    registry: register,
    official,
    endpaper: official && dated && title && text.length < 500 && !body && !operative && !divider,
    blankCopy: official && !text.replace(officialFooter, "").trim(),
    registerEntry: /\blr\s*\d+[.: ]/i.test(head) || register,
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
    recital: FORMAL_RECITAL.test(heading),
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

  function finish(end, boundary = "") {
    if (!current) return;
    const { start, kind, cover, exhibit, operative, splitAtRecital, linkedCover } = current;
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
    else if (boundary === "letter")
      caveat = " Check the boundary with separate correspondence after execution.";
    else if (boundary === "annex") caveat = " Check the separate annexes that follow.";
    else if (pages[end]?.amendment) caveat = " Review the separate amendment or transfer that follows.";
    if (linkedCover)
      caveat += " The cover and recital share a signing envelope. Compare their dates and party names.";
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
    // A signature alone must not remove plans or execution schedules.
    // A letterhead and salutation after execution support a real boundary.
    if (current && current.signed && /^\s*(?:solicitor|conveyancer)['’]s certificate\b/i.test(pageTexts[i])) {
      finish(i, "letter");
      continue;
    }
    if (current && p.letter) {
      let last = i - 1;
      while (last >= current.start && pages[last].folio) last--;
      if (last >= current.start && pages[last].signed) {
        finish(last + 1, "letter");
        continue;
      }
    }
    const divider =
      /^[\s\d.|]*(?:annex|appendix|schedule)\s+\w+\W+(?:certified )?copy of (?:the )?(?:existing|original|prior|previous) lease/i.test(
        pageTexts[i],
      );
    if (current && divider && pages[i + 1]?.title) {
      finish(i, "annex");
      continue;
    }
    if (
      current &&
      /^\W*(?:these are the notes referred to on the following official copy|.{0,190}\bdeed of variation\b.{0,55}\bsupplemental\b)/i.test(
        pageTexts[i],
      ) &&
      i > current.start + 1
    ) {
      finish(i, "annex");
      inSideDocument = true;
      continue;
    }
    const afterSignature = pages[i - 1]?.signed;
    const newExhibit = p.exhibit && (p.markerOnly || p.exhibit !== current?.exhibit);
    const linkedCover =
      p.recital &&
      p.landlord &&
      p.tenant &&
      p.envelope &&
      !newExhibit &&
      current?.start === i - 1 &&
      current.cover.coverSheet &&
      current.cover.envelope === p.envelope &&
      !current.entered &&
      !current.operative;
    if (linkedCover) current.linkedCover = true;
    const firstRecital =
      linkedCover ||
      (p.recital &&
        current?.registry &&
        pages[i - 1]?.registerEntry &&
        !current.entered &&
        !current.operative);
    // Some official copies bind the short title sheet at the back.
    // Preserve it only after execution, with matching official-copy marks
    // and no subsequent substantive pages or separate exhibit.
    if (
      p.endpaper &&
      current?.registry &&
      current.cover.official &&
      current.signed &&
      pages.slice(i + 1).every((q) => q.blankCopy || q.folio)
    )
      continue;
    // One lexical heading inside a live instrument is weak evidence.
    // Require evidence of a fresh instrument. A reference back to the
    // existing register or a definition is continuity evidence.
    const continuity =
      current &&
      !afterSignature &&
      !newExhibit &&
      ((p.renewalBody && current.registry && !current.operative && !p.registry) ||
        (!p.standalone &&
          !p.wrapper &&
          !p.registry &&
          !p.operative &&
          !pages[i + 1]?.registry &&
          !pages[i + 1]?.introducesParties) ||
        (!current.entered &&
          !current.operative &&
          !current.registry &&
          !p.operative &&
          pages[i - 1]?.contents &&
          !p.registry));
    const cover =
      p.title &&
      !(current && !newExhibit && p.extension && !p.registry && !p.introducesParties) &&
      (!current || !p.continuation || newExhibit) &&
      !continuity &&
      (!current || newExhibit || afterSignature || (!p.particulars && !firstRecital));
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
      finish(i, "annex");
    } else if (!current && !p.contents && (p.title || p.registry || p.opening)) {
      const separateMarker = !p.exhibit && pages[i - 1]?.markerOnly && (sections.at(-1)?.end ?? 0) < i;
      current = {
        start: separateMarker ? i - 1 : i,
        kind: p.title ? "cover" : p.registry ? "registry" : "opening",
        exhibit: separateMarker ? pages[i - 1].exhibit : p.exhibit,
        cover: p,
      };
    }
    if (current && p.registry) current.registry = true;
    if (current && p.signed) current.signed = true;
    if (current && (p.opening || p.recital || p.signed)) current.entered = true;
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
  // An attached variation does not disqualify a separate signed lease by
  // reference. Only allow a solitary short instrument with supporting pages.
  if (
    !sections.length &&
    pages.length <= 140 &&
    pages.length >= 2 &&
    pages[0].wrapper &&
    /\blease by reference\b/i.test(pageTexts[0]) &&
    pages.some((p) => p.tenant) &&
    pages.some((p) => p.landlord) &&
    !pages.some((p) => p.exhibit) &&
    !pages.slice(2).some((p) => p.registry)
  ) {
    current = { start: 0, kind: "wording", cover: pages[0] };
    finish(pages.length);
  }
  // Treat an adjacent short title, optionally followed by contents, as
  // part of a first register entry. Avoid unrelated reports and summaries.
  const first = sections[0];
  if (first && first.start > 1 && first.start <= 4 && pages[first.start - 1].registry) {
    const t = pageTexts[0];
    if (
      t.length < 720 &&
      /\b(?:counterpart|lease of|lease relating to)\b/i.test(t) &&
      !/\b(?:summary|appendix|report|exhibit)\b/i.test(t) &&
      pages
        .slice(1, first.start - 1)
        .every((p, i) => p.contents || p.folio || /^\s*\d*\s*contents\b/i.test(pageTexts[i + 1]))
    ) {
      first.start = 1;
      first.confidence = "review";
      first.reason += " Check the short introductory cover.";
    }
  }
  return sections;
}
