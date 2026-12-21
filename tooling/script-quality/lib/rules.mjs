import { makeFinding, normalizeForComparison } from "./contracts.mjs";

const FIRST_PERSON_FORMS = ["mình", "tôi", "chúng tôi", "chúng ta", "ta"];
const SECOND_PERSON_FORMS = ["bạn", "các bạn", "mọi người", "anh", "chị"];

function words(text) {
  return text.trim().split(/\s+/u).filter(Boolean);
}

function includesPhrase(text, phrase) {
  return normalizeForComparison(text).includes(normalizeForComparison(phrase));
}

function findForms(text, forms) {
  // "người ta" (generic one/people) and "ông bà ta" (idiom) are not first-person forms (false positives found 2026-10-14)
  const normalized = ` ${normalizeForComparison(text).replace(/(người|ông bà|chúng) ta/gu, "$1_ta")} `;
  return forms.filter((form) => normalized.includes(` ${normalizeForComparison(form)} `));
}

function punctuationSentenceCount(text) {
  return (text.match(/[.!?]+(?=\s|$)/gu) ?? []).length;
}

function exactDuplicateRules(segments) {
  const findings = [];
  const seen = new Map();
  segments.forEach((segment, index) => {
    const normalized = normalizeForComparison(segment.text);
    if (!normalized) {
      findings.push(makeFinding({
        ruleId: "segment-empty",
        findingType: "correctness",
        severity: "error",
        confidence: 1,
        segment,
        excerpt: segment.text,
        message: "Segment is empty after whitespace normalization.",
        suggestion: "Remove the empty segment or add the intended sentence.",
        falsePositiveRisk: "none",
      }));
      return;
    }

    if (index > 0 && normalizeForComparison(segments[index - 1].text) === normalized) {
      findings.push(makeFinding({
        ruleId: "exact-consecutive-duplicate",
        findingType: "correctness",
        severity: "error",
        confidence: 1,
        segment,
        excerpt: segment.text,
        message: "This segment exactly repeats the previous segment.",
        suggestion: "Keep one copy unless the repetition is explicitly required by the performance.",
        falsePositiveRisk: "low",
      }));
    } else if (seen.has(normalized)) {
      findings.push(makeFinding({
        ruleId: "duplicate-segment",
        findingType: "redundancy",
        severity: "warning",
        confidence: 0.98,
        segment,
        excerpt: segment.text,
        message: `This segment repeats segment ${seen.get(normalized)}.`,
        suggestion: "Confirm the repetition is intentional; otherwise keep the stronger occurrence.",
        falsePositiveRisk: "low",
      }));
    }
    if (!seen.has(normalized)) seen.set(normalized, segment.index);
  });
  return findings;
}

function segmentShapeRules(segments, profile, mode) {
  const findings = [];
  const limit = mode === "voice"
    ? profile.budgets.voiceWordsPerSegment
    : profile.budgets.contentWordsPerSegment;

  for (const segment of segments) {
    const wordCount = words(segment.text).length;
    if (wordCount > limit) {
      findings.push(makeFinding({
        ruleId: "sentence-too-long",
        findingType: "readability",
        severity: "warning",
        confidence: 0.96,
        segment,
        excerpt: segment.text,
        message: `Segment has ${wordCount} words; the ${mode} budget is ${limit}.`,
        suggestion: "Split at the idea or visual-beat boundary without changing meaning.",
        falsePositiveRisk: "low",
      }));
    }
    if (mode === "voice" && punctuationSentenceCount(segment.text) > 1) {
      findings.push(makeFinding({
        ruleId: "multi-sentence-voice-segment",
        findingType: "delivery",
        severity: "warning",
        confidence: 0.9,
        segment,
        excerpt: segment.text,
        message: "Voice segment contains more than one sentence.",
        suggestion: "Use one sentence per voice segment for stable TTS and timeline control.",
        falsePositiveRisk: "low",
      }));
    }
    const punctuationProbe = segment.text
      .replace(/\bhttps?:\/\/\S+/giu, "URL")
      .replace(/\b\d+[.,]\d+\b/gu, "0");
    if (/\s+[,.!?;:]/u.test(punctuationProbe) || /[,.!?;:][^\s”’")\]}]/u.test(punctuationProbe)) {
      findings.push(makeFinding({
        ruleId: "punctuation-spacing",
        findingType: "correctness",
        severity: "warning",
        confidence: 0.94,
        segment,
        excerpt: segment.text,
        message: "Punctuation spacing appears inconsistent.",
        suggestion: "Remove spaces before punctuation and keep one space after it.",
        falsePositiveRisk: "low",
      }));
    }
  }
  return findings;
}

function voiceConsistencyRules(segments, profile) {
  const text = segments.map((segment) => segment.text).join(" ");
  const firstPerson = findForms(text, FIRST_PERSON_FORMS);
  const secondPerson = findForms(text, SECOND_PERSON_FORMS);
  const findings = [];

  if (firstPerson.length > 1) {
    findings.push(makeFinding({
      ruleId: "mixed-first-person",
      findingType: "voice-consistency",
      severity: "heuristic",
      confidence: 0.7,
      scope: "script",
      excerpt: firstPerson.join(", "),
      message: `Multiple first-person forms appear: ${firstPerson.join(", ")}.`,
      suggestion: `Prefer "${profile.preferredVoice.firstPerson}" unless a quoted speaker requires another form.`,
      occurrences: firstPerson.length,
      falsePositiveRisk: "medium",
    }));
  }
  if (secondPerson.length > 1) {
    findings.push(makeFinding({
      ruleId: "mixed-second-person",
      findingType: "voice-consistency",
      severity: "heuristic",
      confidence: 0.65,
      scope: "script",
      excerpt: secondPerson.join(", "),
      message: `Multiple audience forms appear: ${secondPerson.join(", ")}.`,
      suggestion: `Prefer "${profile.preferredVoice.secondPerson}" outside quotations or role-play dialogue.`,
      occurrences: secondPerson.length,
      falsePositiveRisk: "high",
    }));
  }
  return findings;
}

function editorialPreferenceRules(segments, profile) {
  const findings = [];
  for (const segment of segments) {
    for (const opener of profile.patterns.fillerOpeners) {
      if (normalizeForComparison(segment.text).startsWith(normalizeForComparison(opener))) {
        findings.push(makeFinding({
          ruleId: "filler-opener",
          findingType: "directness",
          severity: "preference",
          confidence: 0.78,
          segment,
          excerpt: opener,
          message: `Segment opens with a potentially removable lead-in: "${opener}".`,
          suggestion: "Test the sentence without the lead-in; keep it if it carries real tone or pacing.",
          falsePositiveRisk: "medium",
        }));
      }
    }
    for (const phrase of profile.patterns.vagueIntensifiers) {
      if (includesPhrase(segment.text, phrase)) {
        findings.push(makeFinding({
          ruleId: "vague-intensifier",
          findingType: "specificity",
          severity: "preference",
          confidence: 0.62,
          segment,
          excerpt: phrase,
          message: `Potentially vague emphasis found: "${phrase}".`,
          suggestion: "Keep it for natural speech, or replace it with a concrete effect when evidence exists.",
          falsePositiveRisk: "high",
        }));
      }
    }
  }

  for (let index = 1; index < segments.length; index += 1) {
    const previous = words(normalizeForComparison(segments[index - 1].text)).slice(0, 3).join(" ");
    const current = words(normalizeForComparison(segments[index].text)).slice(0, 3).join(" ");
    if (previous && previous.split(" ").length === 3 && previous === current) {
      findings.push(makeFinding({
        ruleId: "repeated-nearby-opener",
        findingType: "rhythm",
        severity: "heuristic",
        confidence: 0.68,
        segment: segments[index],
        excerpt: current,
        message: "Adjacent segments begin with the same three-word phrase.",
        suggestion: "Confirm the repetition is intentional; otherwise vary only the second opening.",
        falsePositiveRisk: "medium",
      }));
    }
  }
  return findings;
}

function protectedTermRules(segments, profile) {
  const findings = [];
  for (const segment of segments) {
    for (const term of profile.protectedTerms) {
      const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
      const termPattern = new RegExp(
        `(?<![\\p{L}\\p{N}_])${escapedTerm}(?![\\p{L}\\p{N}_])`,
        "iu",
      );
      const match = segment.text.match(termPattern);
      if (match && match[0] !== term) {
        findings.push(makeFinding({
          ruleId: "protected-term-case-drift",
          findingType: "terminology",
          severity: "warning",
          confidence: 0.88,
          segment,
          excerpt: match[0],
          message: `Protected term differs from the profile form "${term}".`,
          suggestion: `Use "${term}" on screen and in script unless the product's source spelling differs.`,
          falsePositiveRisk: "medium",
        }));
      }
    }
  }
  return findings;
}


// Vietnamese naturalness (2026-10-14): AI tells, calques and translationese from the profile's naturalVietnamese block
// (sources per pattern; docs/VI-NATURAL-WRITING.md). Report-only like every rule here: preference/warning/heuristic.
function naturalVietnameseRules(segments, profile, mode) {
  const nv = profile.naturalVietnamese;
  if (!nv) return [];
  const findings = [];
  const tells = nv.tells.map((tell) => ({ ...tell, re: new RegExp(tell.pattern, "iu") }));
  for (const segment of segments) {
    const text = segment.text.trim();
    for (const tell of tells) {
      const match = text.match(tell.re);
      if (!match) continue;
      findings.push(makeFinding({
        ruleId: tell.id,
        findingType: tell.kind === "ai-tell" ? "naturalness" : "translationese",
        severity: tell.severity,
        confidence: tell.severity === "warning" ? 0.8 : 0.6,
        segment,
        excerpt: match[0],
        message: `${tell.message} (nguồn: ${tell.source})`,
        suggestion: tell.suggestion,
        falsePositiveRisk: tell.severity === "warning" ? "medium" : "high",
      }));
    }
    const chain = (text.match(/(?<![\p{L}\p{N}])của(?![\p{L}\p{N}])/giu) ?? []).length;
    if (nv.chainOfMax && chain > nv.chainOfMax) {
      findings.push(makeFinding({
        ruleId: "vi-chain-cua",
        findingType: "translationese",
        severity: "preference",
        confidence: 0.6,
        segment,
        excerpt: text,
        message: `Câu có ${chain} chữ "của" (chuỗi sở hữu kiểu dịch).`,
        suggestion: "Rút gọn chuỗi: 'nút ở mỗi màn' thay cho 'các nút của các màn hình của ứng dụng'.",
        falsePositiveRisk: "medium",
      }));
    }
    if (mode === "voice" && nv.voiceSymbols) {
      const sym = text.match(new RegExp(nv.voiceSymbols, "u"));
      if (sym) {
        findings.push(makeFinding({
          ruleId: "vi-voice-symbol",
          findingType: "delivery",
          severity: "warning",
          confidence: 0.85,
          segment,
          excerpt: sym[0],
          message: "Lời đọc có chữ số hoặc ký hiệu; TTS có thể đọc sai.",
          suggestion: "Viết thành chữ trong lời đọc ('ba mươi phần trăm'); phụ đề vẫn có thể ghi '30%'. (ElevenLabs normalization)",
          falsePositiveRisk: "low",
        }));
      }
    }
  }

  const allText = segments.map((segment) => segment.text).join(" ");
  const total = words(allText).length;
  if (total >= 40) {
    for (const rule of nv.density) {
      const count = (allText.match(new RegExp(rule.pattern, "giu")) ?? []).length;
      const per100 = (count / total) * 100;
      if (per100 > rule.per100Max) {
        findings.push(makeFinding({
          ruleId: rule.id,
          findingType: "translationese",
          severity: "heuristic",
          confidence: 0.55,
          scope: "script",
          excerpt: `${count} lần / ${total} chữ`,
          message: `${rule.message} ${per100.toFixed(1)} lần/100 chữ (ngưỡng ${rule.per100Max}). (nguồn: ${rule.source})`,
          suggestion: rule.suggestion,
          falsePositiveRisk: "high",
        }));
      }
    }
  }

  const rhythm = nv.rhythm;
  if (rhythm && segments.length >= rhythm.minSegments) {
    // rhythm is heard per sentence, not per script line (a line often holds two sentences)
    const counts = segments
      .flatMap((segment) => segment.text.split(/(?<=[.!?])\s+/u))
      .map((sentence) => words(sentence).length)
      .filter((n) => n > 0);
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    const sd = Math.sqrt(counts.reduce((a, b) => a + (b - mean) ** 2, 0) / counts.length);
    const cv = mean ? sd / mean : 0;
    if (cv < rhythm.minCoefficientOfVariation) {
      findings.push(makeFinding({
        ruleId: "vi-rhythm-uniform",
        findingType: "rhythm",
        severity: "heuristic",
        confidence: 0.6,
        scope: "script",
        excerpt: `CV ${cv.toFixed(2)} · trung bình ${mean.toFixed(1)} chữ/câu`,
        message: `Các câu dài gần bằng nhau (hệ số biến thiên ${cv.toFixed(2)} < ${rhythm.minCoefficientOfVariation}); nhịp đọc dễ đều đều.`,
        suggestion: "Xen câu rất ngắn (3-6 chữ) với câu dài hơn ở chỗ cần nhấn.",
        falsePositiveRisk: "medium",
      }));
    }
  }
  return findings;
}

export function auditSegments(segments, profile, mode) {
  return [
    ...exactDuplicateRules(segments),
    ...segmentShapeRules(segments, profile, mode),
    ...voiceConsistencyRules(segments, profile),
    ...editorialPreferenceRules(segments, profile),
    ...protectedTermRules(segments, profile),
    ...naturalVietnameseRules(segments, profile, mode),
  ].sort((a, b) => {
    const left = a.segment?.index ?? Number.MAX_SAFE_INTEGER;
    const right = b.segment?.index ?? Number.MAX_SAFE_INTEGER;
    return left - right || a.ruleId.localeCompare(b.ruleId);
  });
}
