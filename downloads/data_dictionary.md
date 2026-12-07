# 03 · Schema (Data Dictionary)

*Draft v0.1, 2026-12-06. Status: **proposal**. Changing this file is a checkpoint, so ask Chaitanya first.*

## Overview

```
                 ┌──────────────┐
                 │    sites     │  one row per physical site (campus or building)
                 └──────┬───────┘
                        │ 1..n         n..1
                 ┌──────┴───────┐
                 │ decision_site│  bridge: which decisions concern which sites
                 └──────┬───────┘
                        │
┌──────────┐     ┌──────┴───────┐     ┌──────────────┐
│ policies │     │  decisions   │────<│ commitments  │  conditions + developer commitments
└──────────┘     └──────┬───────┘     └──────────────┘
 (jurisdiction-wide)    │
                 ┌──────┴───────┐
                 │ public_voice │  aggregated public input per decision
                 └──────────────┘
```

The brief named four tables: `sites`, `decisions`, `policies`, `public_voice`. This draft proposes **two more**:

- `decision_site` (bridge). One rezoning can cover several buildings, and one site can have many decisions. A bridge table handles this "many-to-many" relationship cleanly.
- `commitments`. One decision can carry 30+ conditions. Putting them in one text column would make them unfilterable.

**DECIDED (D-02, 2026-12-06):** both extra tables accepted. It is the standard relational design (course topic: schemas and keys), and the dashboard needs to filter by condition type.

## Conventions

- **IDs** are human-readable strings: `<STATE>-<COUNTY>-<TYPE>-<NNNN>`, e.g. `VA-LOU-S-0001` (site), `VA-LOU-D-0001` (decision). County code = 3-letter abbreviation. **DECIDED (D-06):** letters in IDs, FIPS in its own column.
- **Dates:** ISO 8601 (`YYYY-MM-DD`). Timestamps in UTC (`YYYY-MM-DDTHH:MM:SSZ`).
- **Nulls:** a missing value is `null`, never `""`, `0`, `"N/A"` or `"unknown"`, except where `unknown` is a listed allowed value.
- **Allowed values** are lowercase `snake_case`.
- **Required** = must not be null.

## Provenance columns (on every table)

| Column | Type | Required | Meaning |
|---|---|---|---|
| `source_url` | string | yes | Exact URL of the document or record |
| `source_doc_type` | enum | yes | `minutes`, `agenda`, `staff_report`, `ordinance`, `resolution`, `action_summary`, `video`, `dataset_record`, `news`, `other` |
| `source_page` | string | no | Page number(s) or section in the document, e.g. `"14"` or `"14-15"` |
| `source_quote` | string | yes for extracted values | Exact sentence(s) supporting the row |
| `retrieved_at` | timestamp | yes | When the document was downloaded |
| `raw_sha256` | string | yes if a raw file exists | Hash of the raw file in `data/raw/` |
| `coded_by` | string | yes | `human:chaitanya` or `agent:<name>@<version>` |
| `coded_at` | timestamp | yes | When the row was created |
| `verification_status` | enum | yes | `unverified`, `auto_checked`, `human_verified`, `disputed` |
| `notes` | string | no | Free text, especially to explain nulls or uncertainty |

---

## Table: `sites`

One row per physical data center site. A "site" is a campus or building under one development identity. **DECIDED (D-04):** campus-level; building footprints kept in a separate geometry file.

| Column | Type | Req. | Allowed values / format | Notes |
|---|---|---|---|---|
| `site_id` | string | yes | `VA-LOU-S-0001` | **Primary key** |
| `site_name` | string | no | As it appears in a source | e.g. a campus name |
| `operator_name` | string | no | As it appears in a source | Do not normalize company names without a rule |
| `address` | string | no | | |
| `county_name` | string | yes | | |
| `county_fips` | string(5) | yes | `51107` | Text, not integer (keeps leading zeros) |
| `state` | string(2) | yes | USPS code | |
| `lat`, `lon` | float | yes | WGS84 | Representative point |
| `footprint_area_m2` | float | no | | Sum of matched building footprints |
| `status` | enum | yes | `operating`, `under_construction`, `approved_not_built`, `proposed`, `denied`, `withdrawn`, `unknown` | As of `status_as_of` |
| `status_as_of` | date | yes | | |
| `overture_ids` | list[string] | no | | |
| `osm_ids` | list[string] | no | e.g. `way/123` | |
| `echo_registry_id` | string | no | | |
| `n_sources` | int | yes | 1–4 | How many independent sources found it |
| `site_confidence` | enum | yes | `high`, `medium`, `low` | See codebook |
| + provenance columns | | | | |

## Table: `decisions`

One row per formal action by one body on one application or item on one date. A Planning Commission recommendation and the Board's later vote are **two rows**.

| Column | Type | Req. | Allowed values / format | Notes |
|---|---|---|---|---|
| `decision_id` | string | yes | `VA-LOU-D-0001` | **Primary key** |
| `jurisdiction_name` | string | yes | e.g. `Loudoun County` | |
| `jurisdiction_fips` | string | yes | | |
| `state` | string(2) | yes | | |
| `decision_body` | string | yes | As named in the source | e.g. "Board of Supervisors" |
| `body_type` | enum | yes | `governing_body`, `planning_commission`, `zoning_board`, `staff_administrative`, `court`, `other` | |
| `case_number` | string | no | As in source | Key for linking to sites |
| `application_name` | string | no | As in source | |
| `applicant_name` | string | no | As in source | Organization, not individuals |
| `decision_type` | enum | yes | `rezoning`, `special_exception`, `conditional_use`, `site_plan`, `variance`, `zoning_text_amendment`, `comprehensive_plan_amendment`, `proffer_amendment`, `tax_incentive`, `other` | |
| `action_type` | enum | yes | `final_decision`, `recommendation`, `deferral`, `public_hearing_only` | |
| `outcome` | enum | yes | `approved`, `approved_with_conditions`, `denied`, `withdrawn`, `deferred`, `recommended_approval`, `recommended_denial`, `no_action`, `unknown` | |
| `decision_date` | date | yes | | Meeting date of the action |
| `vote_yes` / `vote_no` / `vote_abstain` / `vote_absent` | int | no | ≥0 | Only if stated in source |
| `acreage` | float | no | | As stated |
| `proposed_building_sqft` | float | no | | As stated |
| `proposed_power_mw` | float | no | | As stated; often absent |
| `n_commitments` | int | no | | Count of rows in `commitments` |
| `summary_neutral` | string | no | ≤ 300 chars | Neutral description, see ethics doc |
| + provenance columns | | | | |

## Table: `decision_site` (bridge)

| Column | Type | Req. | Notes |
|---|---|---|---|
| `decision_id` | string | yes | **FK** → `decisions` |
| `site_id` | string | yes | **FK** → `sites` |
| `link_method` | enum | yes | `case_number`, `parcel_id`, `address`, `name_match`, `manual` |
| `link_confidence` | enum | yes | `high`, `medium`, `low` |
| + provenance columns | | | |

Primary key = (`decision_id`, `site_id`).

## Table: `commitments`

One row per condition or developer commitment attached to a decision.

| Column | Type | Req. | Allowed values / format | Notes |
|---|---|---|---|---|
| `commitment_id` | string | yes | `VA-LOU-C-0001` | **PK** |
| `decision_id` | string | yes | | **FK** |
| `kind` | enum | yes | `condition` (imposed by the body), `commitment` (offered by applicant, e.g. a proffer), `unclear` | |
| `category` | enum | yes | `noise`, `setback_buffer`, `screening_landscaping`, `building_design`, `height`, `water_use`, `power_infrastructure`, `generators_emissions`, `traffic_roads`, `stormwater`, `lighting`, `monetary_contribution`, `community_benefit`, `phasing`, `other` | One primary category (D-05) |
| `text_verbatim` | string | yes | Exact text | |
| `text_summary` | string | no | ≤ 200 chars, neutral | |
| `quantitative_value` | float | no | | e.g. 60 (dBA), 200 (ft) |
| `quantitative_unit` | string | no | | |
| + provenance columns | | | | |

## Table: `public_voice`

**Aggregated** public input per decision per meeting or comment period. We do *not* store private individuals' names (see ethics doc).

| Column | Type | Req. | Allowed values / format | Notes |
|---|---|---|---|---|
| `voice_id` | string | yes | `VA-LOU-V-0001` | **PK** |
| `decision_id` | string | yes | | **FK** |
| `channel` | enum | yes | `in_person_hearing`, `written_comment`, `petition`, `online_portal`, `other` | |
| `n_total` | int | no | | Total speakers/comments, if countable |
| `n_support` / `n_oppose` / `n_neutral_or_mixed` / `n_unclear` | int | no | | Only if stated or countable from the source |
| `themes` | list[enum] | no | `noise`, `water`, `power_lines`, `energy_supply`, `traffic`, `viewshed`, `property_values`, `tax_revenue`, `jobs`, `environment`, `historic_rural_character`, `process_transparency`, `other` | |
| `organizations` | list[string] | no | Named organizations that spoke | Organizations only |
| `record_type` | enum | yes | `speaker_list`, `summary_only`, `count_only`, `video_only`, `none_recorded` | How the source records voice |
| + provenance columns | | | | |

**DECIDED (D-03):** aggregate-only for the pilot. It is lower privacy risk, faster to code, and enough for RQ4.

## Table: `policies`

Jurisdiction-wide rules not tied to one site (zoning text amendments, moratoria, comprehensive plan policies, tax incentives).

| Column | Type | Req. | Allowed values / format |
|---|---|---|---|
| `policy_id` | string | yes | `VA-LOU-P-0001` (**PK**) |
| `jurisdiction_name`, `jurisdiction_fips`, `state` | string | yes | |
| `policy_type` | enum | yes | `zoning_text_amendment`, `moratorium`, `comprehensive_plan`, `design_standards`, `tax_incentive`, `noise_ordinance`, `other` |
| `title` | string | yes | As in source |
| `status` | enum | yes | `proposed`, `adopted`, `rejected`, `repealed`, `in_effect`, `expired` |
| `date_introduced` / `date_adopted` / `date_effective` | date | no | |
| `summary_neutral` | string | no | ≤ 300 chars |
| `related_decision_id` | string | no | FK → `decisions` if adopted via a recorded vote |
| + provenance columns | | | |

## Storage format

**DECIDED (D-01): option A.**

| Option | Pros | Cons |
|---|---|---|
| **A. Parquet files + DuckDB for queries** | Columnar, typed, small, fast; DuckDB reads Parquet directly; scales to national size on a laptop | Parquet isn't human-readable (we also export CSV) |
| B. SQLite database | One file, enforces foreign keys, widely known | Row-oriented; weaker for analytics; list columns awkward |
| C. CSV only | Simplest, opens in Excel | No types; lists and quotes break; slow at scale |

Recommendation: **A**, with CSV exports for the download page. Links to course topics: columnar storage, Pandas/SQLite/DuckDB trade-offs.

## Questions to think about

1. Why is a Planning Commission recommendation a separate row from the Board's vote? What would we lose by merging them?
2. What could go wrong if `county_fips` were stored as an integer?
3. When would `link_confidence` be `low`, and should low-confidence links appear on the dashboard?
4. Which column in `decisions` do you expect to be null most often in Loudoun records?
5. How would you explain the bridge table to a county clerk in one sentence?
