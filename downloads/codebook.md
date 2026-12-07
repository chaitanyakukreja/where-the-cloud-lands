# 04 · Codebook

*Draft v0.1, 2026-12-06. Status: for review. To be tested and revised during the first ground-truth coding session.*

The codebook tells a human (or an agent) **how to turn a document into rows**. When the schema says *what* a field is, the codebook says *how to decide its value*.

> **Note on examples.** The examples below are **made-up illustrations** written to show the rules. They are not quotes from real Loudoun documents. Replace them with real examples (with source links) after the first coding session.

## General rules

1. **Quote first, then code.** Find the exact sentence that supports a value, paste it into `source_quote`, then fill the field. No quote → leave the field null.
2. **Code what the document says, not what you know.** If you "know" the vote was 7–2 from the news but the minutes don't say so, leave vote fields null (or code from the news source as a separate, cited row).
3. **One action = one row.** Split when the same meeting has a vote on a rezoning *and* a separate vote on a special exception.
4. **Use the document's own words** for names (`decision_body`, `applicant_name`, `case_number`). Normalize only via listed enums.
5. **When unsure, flag it.** Use `outcome = unknown`, `link_confidence = low`, or `verification_status = disputed`, and explain in `notes`.

## Document priority

When several documents describe the same decision, prefer (highest first):

1. Adopted **resolution / ordinance** text
2. Approved **minutes**
3. **Action summary** / clerk's report
4. **Staff report** (for conditions and commitments; describes what was *proposed*, not what was decided)
5. Meeting **video** (timestamp in `source_page`)
6. **News** (only to find documents; code from news only if nothing else exists, and mark `verification_status = unverified`)

---

## Field-by-field guide

### `sites.site_confidence`

| Value | Rule |
|---|---|
| `high` | Hand-confirmed as a data center by an official record (permit, decision, ordinance) **or** ≥3 independent sources agree |
| `medium` | 2 sources agree and nothing contradicts |
| `low` | 1 source only, or sources disagree |

**Edge case:** A building labeled "data center" in OSM but the county record shows a warehouse rezoning → `low`, note the conflict.

### `sites.status`

Use the latest dated evidence. "Approved" in 2021 with no construction evidence → `approved_not_built`, with `status_as_of` = the date of the evidence, not today.

**Edge case:** Satellite imagery suggests construction but no record says so → keep previous status; note "imagery suggests construction, not coded" (we don't code from imagery in the pilot).

### `decisions.decision_type`

| If the document says… | Code |
|---|---|
| "rezoning", "zoning map amendment", "ZMAP" | `rezoning` |
| "special exception", "SPEX" | `special_exception` |
| "conditional use permit", "CUP" | `conditional_use` |
| "zoning ordinance amendment", "text amendment" | `zoning_text_amendment` (and usually also a `policies` row) |
| "comprehensive plan amendment", "CPAM" | `comprehensive_plan_amendment` |
| "proffer amendment", "concept plan amendment" | `proffer_amendment` |

*Abbreviations above are common in Virginia practice; confirm Loudoun's exact usage during coding.*

**Edge case:** A combined application (e.g. rezoning + special exception under one hearing) with **one** vote → one row per decision type only if the minutes record separate motions; otherwise one row, `decision_type` = the primary one, the other in `notes`. (Rule adopted: D-20.)

### `decisions.action_type` and `outcome`

| Situation | `action_type` | `outcome` |
|---|---|---|
| Board votes to approve | `final_decision` | `approved` or `approved_with_conditions` |
| Approved and conditions/proffers are attached | `final_decision` | `approved_with_conditions` |
| Planning Commission forwards with recommendation to approve | `recommendation` | `recommended_approval` |
| Item moved to a future meeting | `deferral` | `deferred` |
| Hearing held, no vote | `public_hearing_only` | `no_action` |
| Applicant withdraws | `final_decision` | `withdrawn` |

**Illustrative example (made up):**
> "On a motion by Supervisor A, seconded by Supervisor B, the Board approved ZMAP-20XX-0000, subject to the Proffer Statement dated …, by a vote of 6-2-1 (Supervisor C absent)."

→ `decision_type = rezoning`, `action_type = final_decision`, `outcome = approved_with_conditions`, `vote_yes = 6`, `vote_no = 2`, `vote_absent = 1`, `vote_abstain = null`.

Careful: in "6-2-1" the third number might mean *abstain* or *absent* depending on the clerk's convention. Code only what the text names; otherwise put the raw string in `notes`.

### `commitments.kind`

- `condition`: imposed by the deciding body ("subject to the following conditions…").
- `commitment`: offered by the applicant (in Virginia, **proffers** are voluntary commitments offered with a rezoning).
- `unclear`: the document does not make it clear.

### `commitments.category`

Pick the **single best** category for the main purpose of the item. Example (made up): "Applicant shall install an 8-foot berm with evergreen plantings along Route X" → `screening_landscaping` (not `setback_buffer`, unless a distance is set).

**Edge case:** "Applicant shall contribute $X to the County for road improvements" → `monetary_contribution` (the purpose, roads, goes in `text_summary`).

### `public_voice.record_type`

| Source shows | Code |
|---|---|
| Names + positions listed | `speaker_list` (count, but **do not store private names**) |
| "Several residents spoke in opposition…" | `summary_only` (counts null unless numbers are given) |
| "12 speakers addressed the Board" | `count_only` (`n_total = 12`) |
| Only on video | `video_only` |
| No mention of public input | `none_recorded` (this is not the same as "nobody spoke") |

**Position coding:** only code `support`/`oppose` if the speaker or the minutes state it. "Raised concerns about noise" → `n_neutral_or_mixed` unless they asked for denial.

### `summary_neutral`

Template: *"[Body] [action] [application type] [case number] for [stated use] on [acreage] in [area], [with N conditions]."*

- Allowed: approved, denied, deferred, recommended, withdrew, stated, commented.
- Not allowed: controversial, contentious, rammed through, slammed, fought, won, lost, giant, sprawling.

## Edge-case log

Add new edge cases here as they come up while coding, with the date and the decision made.

| Date | Situation | Rule adopted | Source example |
|---|---|---|---|
| | | | |

## Questions to think about

1. Why does the codebook rank adopted resolutions above staff reports, even though staff reports have more detail?
2. "No public comment recorded" vs. "nobody commented": why does that difference matter for RQ4?
3. Find one case during coding where two reasonable coders could disagree. How would you write a rule to settle it?
4. How would an LLM agent misread "6-2-1"? What instruction would prevent that?
