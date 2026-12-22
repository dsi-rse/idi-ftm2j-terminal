"""Fixture cases for `build_dataset`.

Each case is a function taking no arguments and raising `AssertionError` on
failure. Register it in `CASES` and the runner picks it up -- no harness changes.

Cases are grouped by the behavior they pin down. The multi-CIK cases exist
because production data has no multi-CIK company, so nothing else exercises
those paths.
"""

# Standard library imports
import datetime
import json
import logging
from decimal import Decimal

# Third-party imports
import pandas as pd

# Local imports
from .harness import (
    CDT_MENTION_ID,
    CDT_URL,
    cdt_edge_rows,
    cdt_item_rows,
    cdt_mention_rows,
    cdt_rows,
    company_facts_rows,
    company_rows,
    run_build,
    shareholder_rows,
    structure_rows,
)

def pd_concat(*frames):
    """Stacks fixture frames of one table into one."""
    return pd.concat(frames, ignore_index=True)


# A second, ordinary company whose CIK matches a structure row. Multi-CIK cases
# need it: `attach_relationships` raises when the join matches nothing at all,
# and a company under test may deliberately not match. Keeping that guard armed
# is worth more than the two extra lines.
COMPANION = {
    "permid_id": "5000000002",
    "permid_url": "https://permid.org/1-5000000002",
    "identifier": "0000000002",
    "standard_identifier": "Cik:0000000002",
    "investor_name": "Companion Co",
    "entity_name": "COMPANION CO",
}
COMPANION_STRUCTURE = {"parent_cik": "2", "name": "Companion Subsidiary LLC"}

# Two snapshots of one PermID, taken by different sources at different times.
OLDER = {
    "input_source": "commercial_debt_tracker",
    "last_processed": "20260101T000000",
}
NEWER = {
    "input_source": "shareholder_tracker_cik",
    "last_processed": "20260801T033040",
}
CANADA = "1 Older Street\nTORONTO\nONTARIO\nM5H 2N2\nCanada\n"
USA = "1 Newer Street\nTESTVILLE\nDELAWARE\n19801\nUnited States\n"


def smoke_single_cik() -> None:
    """One PermID, one CIK, one filing: the ordinary shape, end to end."""
    result = run_build(
        company_rows({}),
        structure_rows({}),
    )

    assert len(result.records) == 1, f"expected 1 record, got {len(result.records)}"
    record = result.by_permid("5000000001")
    assert record["name"] == "Fixture Co", record["name"]
    assert record["cik"] == "0000000001", record["cik"]
    assert record["hqCountry"] == "United States", record["hqCountry"]

    relationships = record["currentCorporateRelationships"]
    assert len(relationships) == 1, f"expected 1 relationship, got {len(relationships)}"
    assert relationships[0]["child"]["name"] == "Fixture Subsidiary LLC"
    assert relationships[0]["asOf"] == "2017-02-13", relationships[0]["asOf"]
    assert relationships[0]["sources"], "relationship carries no source"


def smoke_unmatched_cik_fails_the_build() -> None:
    """A structure dataset that joins to nothing must fail, not render empty.

    This guards the zero-match `RuntimeError` in `attach_relationships`. Without
    it a padding mismatch looks exactly like "the processor has no data yet".
    """
    result = run_build(
        company_rows({}),
        structure_rows({"parent_cik": "9999999"}),
        expect_failure=True,
    )
    assert result.records == [], "build should not have produced records"


def smoke_warning_capture() -> None:
    """The harness can assert on WARNINGs the build emits.

    A company with no `permid_url` has no source citation, which `main` reports
    as a WARNING. Cases that assert on the divergence guard rely on this
    machinery working.
    """
    result = run_build(
        company_rows({"permid_url": None}),
        structure_rows({}),
    )
    matches = result.warnings_matching("no source citation")
    assert matches, f"expected a source-citation WARNING, got {result.warnings()}"


# ---------------------------------------------------------------------------
# Snapshot selection -- scalar fields come from the most recent row
# ---------------------------------------------------------------------------


def snapshot_newer_row_wins() -> None:
    """Case 2: one CIK, two sources. The newer snapshot supplies the scalars."""
    result = run_build(
        company_rows(
            {**OLDER, "hq_address": CANADA},
            {**NEWER, "hq_address": USA},
            COMPANION,
        ),
        structure_rows({}, COMPANION_STRUCTURE),
    )

    record = result.by_permid("5000000001")
    assert record["hqCountry"] == "United States", record["hqCountry"]
    assert record["sources"][0]["lastAccessed"] == "2026-08-01", record["sources"]
    # The repeated CIK collapses: two rows, one identifier, one registrant.
    assert record["cik"] == "0000000001", record["cik"]


def snapshot_row_order_is_irrelevant() -> None:
    """Reversing the fixture's row order changes nothing. Recency decides."""
    forward = run_build(
        company_rows(
            {**OLDER, "hq_address": CANADA},
            {**NEWER, "hq_address": USA},
            COMPANION,
        ),
        structure_rows({}, COMPANION_STRUCTURE),
    ).by_permid("5000000001")
    reversed_ = run_build(
        company_rows(
            {**NEWER, "hq_address": USA},
            {**OLDER, "hq_address": CANADA},
            COMPANION,
        ),
        structure_rows({}, COMPANION_STRUCTURE),
    ).by_permid("5000000001")

    assert forward == reversed_, "row order changed the record"
    assert forward["hqCountry"] == "United States", forward["hqCountry"]


def snapshot_ticker_is_not_unioned_across_snapshots() -> None:
    """Two snapshots reporting different tickers surface only the newer one."""
    result = run_build(
        company_rows(
            {**OLDER, "ticker": "OLD", "exchange": "XNMS", "exchange_code": "NMS"},
            {**NEWER, "ticker": "NEW", "exchange": "XNMS", "exchange_code": "NMS"},
            COMPANION,
        ),
        structure_rows({}, COMPANION_STRUCTURE),
    )

    listing = result.by_permid("5000000001")["currentListing"] or {}
    assert listing.get("ticker") == "NEW", listing
    assert "OLD" not in repr(listing), listing


def snapshot_fields_are_not_coalesced() -> None:
    """A null in the newer snapshot wins over a value in the older one.

    Coalescing field-by-field to the last non-null would assemble a record no
    single fetch ever returned.
    """
    result = run_build(
        company_rows(
            {**OLDER, "ticker": "OLD", "exchange": "XNMS", "exchange_code": "NMS"},
            {**NEWER, "ticker": None, "exchange": "XNMS", "exchange_code": "NMS"},
            COMPANION,
        ),
        structure_rows({}, COMPANION_STRUCTURE),
    )

    listing = result.by_permid("5000000001")["currentListing"] or {}
    assert not listing.get("ticker"), f"expected no ticker, got {listing.get('ticker')}"


# ---------------------------------------------------------------------------
# Divergence guard -- within a snapshot, not across snapshots
# ---------------------------------------------------------------------------


def divergence_identical_rows_of_one_snapshot_are_silent() -> None:
    """Case 1: 3 CIKs, one source, identical fields. Expected shape, no WARNING.

    This is the ordinary multi-CIK arrangement -- several registrants resolved
    from a single `permid_data.json` -- so it must not be reported as an
    anomaly.
    """
    result = run_build(
        company_rows(
            {"identifier": "0000000001", "entity_name": "FIXTURE CO A"},
            {"identifier": "0000000003", "entity_name": "FIXTURE CO B"},
            {"identifier": "0000000004", "entity_name": "FIXTURE CO C"},
            COMPANION,
        ),
        structure_rows({}, COMPANION_STRUCTURE),
    )

    assert len(result.records) == 2, f"expected 2 records, got {len(result.records)}"
    result.by_permid("5000000001")
    divergence = result.warnings_matching("within one snapshot")
    assert not divergence, f"unexpected divergence WARNING: {divergence}"


def divergence_within_one_snapshot_warns() -> None:
    """Rows of one snapshot disagreeing on a scalar raise a WARNING.

    Those rows all came from a single `permid_data.json`, so disagreement is an
    upstream anomaly. The build must still finish and still render the company:
    an upstream disagreement is a signal to investigate, not a reason to drop a
    page.
    """
    result = run_build(
        company_rows(
            {"identifier": "0000000001", "hq_address": USA},
            {"identifier": "0000000003", "hq_address": CANADA},
            COMPANION,
        ),
        structure_rows({}, COMPANION_STRUCTURE),
    )

    matches = result.warnings_matching(
        "5000000001", "hq_address", "within one snapshot"
    )
    assert matches, f"expected a divergence WARNING, got {result.warnings()}"
    record = result.by_permid("5000000001")
    assert record["name"] == "Fixture Co", "company should still be rendered"


def divergence_across_snapshots_is_silent() -> None:
    """Two snapshots disagreeing is expected drift, not an anomaly.

    Warning on this would fire for every company reached by more than one
    source, which is noise rather than signal.
    """
    result = run_build(
        company_rows(
            {**OLDER, "hq_address": CANADA},
            {**NEWER, "hq_address": USA},
            COMPANION,
        ),
        structure_rows({}, COMPANION_STRUCTURE),
    )

    divergence = result.warnings_matching("within one snapshot")
    assert not divergence, f"cross-snapshot drift should be silent: {divergence}"


# ---------------------------------------------------------------------------
# Registrants -- every CIK survives, exactly one is primary
# ---------------------------------------------------------------------------


def registrants_three_ciks_one_source() -> None:
    """Case 1: three CIKs under one source become three registrants."""
    result = run_build(
        company_rows(
            {"identifier": "0000000004", "entity_name": "FIXTURE CO C"},
            {"identifier": "0000000001", "entity_name": "FIXTURE CO A"},
            {"identifier": "0000000003", "entity_name": "FIXTURE CO B"},
            COMPANION,
        ),
        structure_rows({}, COMPANION_STRUCTURE),
    )

    record = result.by_permid("5000000001")
    registrants = record["registrants"]
    assert len(registrants) == 3, f"expected 3 registrants, got {len(registrants)}"

    primaries = [r for r in registrants if r["isPrimary"]]
    assert len(primaries) == 1, f"expected exactly 1 primary, got {len(primaries)}"
    assert registrants[0]["isPrimary"], "registrants must be sorted primary-first"
    assert record["cik"] == registrants[0]["cik"] == "0000000001", record["cik"]

    # registrantName is the name reported against that CIK, not the PermID name.
    by_cik = {r["cik"]: r for r in registrants}
    assert by_cik["0000000003"]["registrantName"] == "FIXTURE CO B", by_cik
    assert record["name"] == "Fixture Co", record["name"]
    assert all(r["sources"] for r in registrants), "registrant missing a citation"


def identifiers_cusips_are_collected() -> None:
    """Every `identifier_type == "cusip"` row lands in `cusips`, sorted and
    de-duplicated; a company with none gets an empty list, not a null."""
    result = run_build(
        company_rows(
            {"identifier": "0000000001", "entity_name": "FIXTURE CO A"},
            # The larger CUSIP comes first so that input order differs from
            # the sorted output; otherwise a build that merely preserved
            # order would pass the sortedness check.
            {
                "identifier_type": "CUSIP",
                "identifier": " 594918104 ",
                "standard_identifier": "Cusip:594918104",
            },
            {
                "identifier_type": "cusip",
                "identifier": "037833100",
                "standard_identifier": "Cusip:037833100",
            },
            {
                "identifier_type": "cusip",
                "identifier": "037833100",
                "standard_identifier": "Cusip:037833100",
            },
            COMPANION,
        ),
        structure_rows({}, COMPANION_STRUCTURE),
    )

    record = result.by_permid("5000000001")
    assert record["cusips"] == ["037833100", "594918104"], record["cusips"]
    # CUSIP rows carry no CIK and must not become registrants.
    assert [r["cik"] for r in record["registrants"]] == ["0000000001"], record[
        "registrants"
    ]
    assert result.by_permid("5000000002")["cusips"] == [], "expected no cusips"


def registrants_survive_across_sources() -> None:
    """Case 3: CIK A from one source, CIK B from another. Both survive.

    This is the case where filtering identifiers by recency -- rather than only
    field values -- would silently drop a registrant.
    """
    result = run_build(
        company_rows(
            {**OLDER, "identifier": "0000000001", "entity_name": "FIXTURE CO A"},
            {**NEWER, "identifier": "0000000003", "entity_name": "FIXTURE CO B"},
            COMPANION,
        ),
        structure_rows({}, COMPANION_STRUCTURE),
    )

    registrants = result.by_permid("5000000001")["registrants"]
    assert {r["cik"] for r in registrants} == {"0000000001", "0000000003"}, registrants


def registrants_primary_is_lowest_cik_for_aep() -> None:
    """The AEP group with no facts and no structural signal: lowest-CIK fallback.

    With company-facts wired in, the prefix names the parent
    (`primary_prefix_names_the_parent_for_aep`); here there are no facts, so the
    ladder falls through to the lowest CIK -- which for AEP happens to be right.
    """
    result = run_build(
        company_rows(
            *[
                {"identifier": cik, "entity_name": f"AEP UNIT {cik}"}
                for cik in (
                    "0000004904",
                    "0000006879",
                    "0000050172",
                    "0000073986",
                    "0000081027",
                    "0000092487",
                )
            ],
            COMPANION,
        ),
        structure_rows({"parent_cik": "4904"}, COMPANION_STRUCTURE),
    )

    record = result.by_permid("5000000001")
    assert record["cik"] == "0000004904", record["cik"]
    assert len(record["registrants"]) == 6, len(record["registrants"])


def registrants_primary_is_lowest_cik_for_entergy() -> None:
    """The Entergy group with no facts and no structural signal: lowest CIK.

    0000007323 is Entergy Arkansas; the real parent is Entergy Corp
    (0000065984). With no company-facts row the prefix rung cannot fire, and the
    default structure names no registrant as a child, so the ladder falls
    through to the lowest CIK -- the documented-wrong answer for Entergy. The
    facts-driven cases (`primary_prefix_names_the_parent_for_entergy`,
    `primary_agent_filed_uses_structural_signal`) pin the corrected behavior.
    """
    result = run_build(
        company_rows(
            *[
                {"identifier": cik, "entity_name": f"ENTERGY UNIT {cik}"}
                for cik in (
                    "0000065984",
                    "0000007323",
                    "0000044570",
                    "0000055259",
                    "0000071508",
                    "0000202584",
                    "0001999371",
                )
            ],
            COMPANION,
        ),
        structure_rows({"parent_cik": "65984"}, COMPANION_STRUCTURE),
    )

    record = result.by_permid("5000000001")
    assert record["cik"] == "0000007323", (
        f"expected the documented-wrong stub answer 0000007323, got {record['cik']}"
    )


# ---------------------------------------------------------------------------
# Company facts -- per-registrant scalars, and the facts-driven primary CIK
# ---------------------------------------------------------------------------

# The same synthetic co-registrant groups the lowest-CIK cases above use, reused
# so the facts-driven and no-facts cases describe one group two ways.
ENTERGY_CIKS = (
    "0000065984",
    "0000007323",
    "0000044570",
    "0000055259",
    "0000071508",
    "0000202584",
    "0001999371",
)
AEP_CIKS = (
    "0000004904",
    "0000006879",
    "0000050172",
    "0000073986",
    "0000081027",
    "0000092487",
)


def _multi_cik_company(ciks: tuple[str, ...], name_prefix: str):
    """One PermID (5000000001) carrying every CIK in `ciks`, plus the companion."""
    return company_rows(
        *[{"identifier": cik, "entity_name": f"{name_prefix} {cik}"} for cik in ciks],
        COMPANION,
    )


def facts_single_cik_attaches_to_registrant() -> None:
    """A registrant's latest 10-K facts attach with currency, as-of, and source."""
    result = run_build(
        company_rows({}, COMPANION),
        structure_rows({}, COMPANION_STRUCTURE),
        facts=company_facts_rows({}),
    )
    facts = result.by_permid("5000000001")["registrants"][0]["facts"]
    assert facts is not None, "expected facts on the sole registrant"
    assert facts["publicFloat"]["value"] == 1000000000, facts["publicFloat"]
    assert facts["publicFloat"]["currency"] == "USD", facts["publicFloat"]
    assert facts["publicFloat"]["asOf"] == "2023-06-30", facts["publicFloat"]
    assert facts["revenue"]["value"] == 750000000, facts["revenue"]
    assert facts["sharesOutstanding"]["value"] == 50000000, facts["sharesOutstanding"]
    # A share count is not monetary, so it carries no currency to mis-render.
    assert facts["sharesOutstanding"]["currency"] is None, facts["sharesOutstanding"]
    assert facts["isShellCompany"]["value"] is False, facts["isShellCompany"]
    assert facts["reportDate"] == "2023-12-31", facts["reportDate"]
    assert facts["asOf"] == "2023-12-31", facts["asOf"]
    # One filing supplied every figure, so the record cites exactly that filing
    # and each figure repeats it.
    assert len(facts["sources"]) == 1, facts["sources"]
    source = facts["sources"][0]
    assert source["name"] == "SEC 10-K", source
    assert source["url"].endswith("fixture-20231231.htm"), source
    for key in ("publicFloat", "revenue", "sharesOutstanding", "isShellCompany"):
        assert facts[key]["sources"] == [source], (key, facts[key])
        assert facts[key]["formType"] == "10-K", (key, facts[key])


def facts_absent_registrant_is_null() -> None:
    """A registrant whose CIK has no filing keeps facts=None; matching is per CIK."""
    result = run_build(
        company_rows({}, COMPANION),
        structure_rows({}, COMPANION_STRUCTURE),
        facts=company_facts_rows({"company_cik": "0000000002"}),
    )
    subject = result.by_permid("5000000001")["registrants"][0]
    companion = result.by_permid("5000000002")["registrants"][0]
    assert subject["facts"] is None, "the unmatched registrant must stay null"
    assert companion["facts"] is not None, "the matched companion must carry facts"


def facts_foreign_currency_is_unconverted() -> None:
    """A 20-F filer's figures stay in their reported currency, uncounverted."""
    result = run_build(
        company_rows({}, COMPANION),
        structure_rows({}, COMPANION_STRUCTURE),
        facts=company_facts_rows(
            {
                "form_type": "20-F",
                "doc_type": "20-F",
                "market_value": "28000000000",
                "market_value_currency": "EUR",
                "revenue": "28263000000",
                "revenue_currency": "EUR",
            }
        ),
    )
    facts = result.by_permid("5000000001")["registrants"][0]["facts"]
    assert facts["publicFloat"]["currency"] == "EUR", facts["publicFloat"]
    assert facts["revenue"]["currency"] == "EUR", facts["revenue"]
    # Unchanged, not FX'd.
    assert facts["revenue"]["value"] == 28263000000, facts["revenue"]
    assert facts["revenue"]["formType"] == "20-F", facts["revenue"]
    assert facts["sources"][0]["name"] == "SEC 20-F", facts["sources"]


def facts_missing_values_are_null() -> None:
    """Blank figures become null and drop their currency; the shell flag reads true."""
    result = run_build(
        company_rows({}, COMPANION),
        structure_rows({}, COMPANION_STRUCTURE),
        facts=company_facts_rows(
            {
                "is_shell_company": "true",
                "market_value": "",
                "market_value_currency": "USD",
                "revenue": "",
                "revenue_currency": "USD",
            }
        ),
    )
    facts = result.by_permid("5000000001")["registrants"][0]["facts"]
    assert facts["isShellCompany"]["value"] is True, facts["isShellCompany"]
    # A blank figure drops out whole, taking its currency with it -- a currency
    # with no figure would render as a bare "USD" under a not-reported value.
    assert facts["publicFloat"] is None, facts["publicFloat"]
    assert facts["revenue"] is None, facts["revenue"]


def facts_latest_filing_wins_and_ignores_row_order() -> None:
    """The most recent report_date wins, regardless of parquet row order."""
    older = {
        "accession_number": "0000000001-23-000001",
        "report_date": "2022-12-31",
        "filing_date": "2023-02-15",
        "revenue": "500000000",
    }
    newer = {
        "accession_number": "0000000001-24-000001",
        "report_date": "2023-12-31",
        "filing_date": "2024-02-15",
        "revenue": "750000000",
    }
    for facts in (company_facts_rows(older, newer), company_facts_rows(newer, older)):
        result = run_build(
            company_rows({}, COMPANION),
            structure_rows({}, COMPANION_STRUCTURE),
            facts=facts,
        )
        record = result.by_permid("5000000001")["registrants"][0]["facts"]
        assert record["reportDate"] == "2023-12-31", record["reportDate"]
        assert record["revenue"]["value"] == 750000000, record["revenue"]


# One fiscal year filed twice: the original 10-K carries the full cover page and
# the financials; the 10-K/A re-tags only the cover page, which is what the SEC
# amendments in the production data look like (5 of 12 amendments there report no
# revenue, against 7 of 94 originals).
ORIGINAL_10K = {
    "accession_number": "0000000001-24-000001",
    "form_type": "10-K",
    "doc_type": "10-K",
    "primary_url": "https://www.sec.gov/Archives/fixture/original-10k.htm",
    "report_date": "2023-12-31",
    "filing_date": "2024-02-15",
    "market_value": "1000000000",
    "shares_outstanding": "50000000",
    "revenue": "750000000",
    "is_shell_company": "false",
}
AMENDED_10KA = {
    "accession_number": "0000000001-24-000002",
    "form_type": "10-K/A",
    "doc_type": "10-K/A",
    "primary_url": "https://www.sec.gov/Archives/fixture/amended-10ka.htm",
    "report_date": "2023-12-31",
    "filing_date": "2024-06-01",
    "market_value": "1100000000",
    "shares_outstanding": "51000000",
    "revenue": "",
    "revenue_currency": "USD",
    "is_shell_company": "",
}


def facts_amendment_backfills_untagged_figures() -> None:
    """A 10-K/A wins the cover page; the 10-K it amends supplies the revenue."""
    for facts in (
        company_facts_rows(ORIGINAL_10K, AMENDED_10KA),
        company_facts_rows(AMENDED_10KA, ORIGINAL_10K),
    ):
        result = run_build(
            company_rows({}, COMPANION),
            structure_rows({}, COMPANION_STRUCTURE),
            facts=facts,
        )
        record = result.by_permid("5000000001")["registrants"][0]["facts"]
        # The amendment is newer, so it wins every figure it actually reports.
        assert record["publicFloat"]["value"] == 1100000000, record["publicFloat"]
        assert record["sharesOutstanding"]["value"] == 51000000, record[
            "sharesOutstanding"
        ]
        # Revenue and the shell flag went untagged in the amendment. Reading
        # only the winning filing would drop both.
        assert record["revenue"]["value"] == 750000000, record["revenue"]
        assert record["isShellCompany"]["value"] is False, record["isShellCompany"]


def facts_merged_figures_cite_their_own_filing() -> None:
    """Each figure cites the filing it came from, not the record's base filing."""
    result = run_build(
        company_rows({}, COMPANION),
        structure_rows({}, COMPANION_STRUCTURE),
        facts=company_facts_rows(ORIGINAL_10K, AMENDED_10KA),
    )
    record = result.by_permid("5000000001")["registrants"][0]["facts"]
    assert record["publicFloat"]["formType"] == "10-K/A", record["publicFloat"]
    assert record["publicFloat"]["sources"][0]["url"].endswith(
        "amended-10ka.htm"
    ), record["publicFloat"]
    # The revenue link must not point at the amendment: that document does not
    # contain the figure shown next to it.
    assert record["revenue"]["formType"] == "10-K", record["revenue"]
    assert record["revenue"]["sources"][0]["url"].endswith("original-10k.htm"), record[
        "revenue"
    ]
    assert record["revenue"]["sources"][0]["name"] == "SEC 10-K", record["revenue"]
    # The record cites both filings, base first, with neither repeated.
    urls = [source["url"] for source in record["sources"]]
    assert [url.rsplit("/", 1)[-1] for url in urls] == [
        "amended-10ka.htm",
        "original-10k.htm",
    ], urls


def facts_backfill_stops_at_the_fiscal_period() -> None:
    """A figure the whole period leaves untagged stays null, not borrowed from
    last year -- a stale revenue shown as current is worse than none."""
    last_year = {
        **ORIGINAL_10K,
        "accession_number": "0000000001-23-000001",
        "primary_url": "https://www.sec.gov/Archives/fixture/prior-10k.htm",
        "report_date": "2022-12-31",
        "filing_date": "2023-02-15",
        "revenue": "500000000",
    }
    this_year = {**ORIGINAL_10K, "revenue": ""}
    result = run_build(
        company_rows({}, COMPANION),
        structure_rows({}, COMPANION_STRUCTURE),
        facts=company_facts_rows(last_year, this_year),
    )
    record = result.by_permid("5000000001")["registrants"][0]["facts"]
    assert record["reportDate"] == "2023-12-31", record["reportDate"]
    assert record["revenue"] is None, record["revenue"]
    # Only the one filing contributed, so only it is cited.
    assert len(record["sources"]) == 1, record["sources"]
    assert record["sources"][0]["url"].endswith("original-10k.htm"), record["sources"]


def primary_prefix_names_the_parent_for_entergy() -> None:
    """Accession prefix names Entergy Corp (0000065984), not the lowest CIK."""
    result = run_build(
        _multi_cik_company(ENTERGY_CIKS, "ENTERGY UNIT"),
        structure_rows({"parent_cik": "65984"}, COMPANION_STRUCTURE),
        facts=company_facts_rows(
            *[
                {"company_cik": cik, "accession_number": "0000065984-25-000034"}
                for cik in ENTERGY_CIKS
            ]
        ),
    )
    record = result.by_permid("5000000001")
    assert record["cik"] == "0000065984", record["cik"]
    assert record["registrants"][0]["cik"] == "0000065984", record["registrants"][0]
    assert record["registrants"][0]["isPrimary"], "primary must sort first"
    assert sum(r["isPrimary"] for r in record["registrants"]) == 1


def primary_prefix_names_the_parent_for_aep() -> None:
    """Accession prefix names AEP (0000004904); here it agrees with lowest CIK."""
    result = run_build(
        _multi_cik_company(AEP_CIKS, "AEP UNIT"),
        structure_rows({"parent_cik": "4904"}, COMPANION_STRUCTURE),
        facts=company_facts_rows(
            *[
                {"company_cik": cik, "accession_number": "0000004904-25-000012"}
                for cik in AEP_CIKS
            ]
        ),
    )
    record = result.by_permid("5000000001")
    assert record["cik"] == "0000004904", record["cik"]


def primary_agent_filed_uses_structural_signal() -> None:
    """A filing-agent prefix falls to the registrant not listed as a child.

    The accession prefix 0001047469 (Toppan Merrill) is not in the group, so the
    prefix rung skips. The shared exhibit lists every unit as a subsidiary except
    Entergy Corp, so the structural signal names Entergy Corp the parent.
    """
    child_ciks = [cik for cik in ENTERGY_CIKS if cik != "0000065984"]
    result = run_build(
        _multi_cik_company(ENTERGY_CIKS, "ENTERGY UNIT"),
        structure_rows(
            *[
                {
                    "parent_cik": "65984",
                    "accession_number": "0001047469-25-000034",
                    "name": f"ENTERGY UNIT {cik}",
                }
                for cik in child_ciks
            ],
            COMPANION_STRUCTURE,
        ),
        facts=company_facts_rows(
            *[
                {"company_cik": cik, "accession_number": "0001047469-25-000034"}
                for cik in ENTERGY_CIKS
            ]
        ),
    )
    record = result.by_permid("5000000001")
    assert record["cik"] == "0000065984", record["cik"]


def primary_agent_filed_without_signal_falls_to_lowest() -> None:
    """A filing-agent prefix and no structural signal fall to the lowest CIK."""
    result = run_build(
        _multi_cik_company(ENTERGY_CIKS, "ENTERGY UNIT"),
        structure_rows(COMPANION_STRUCTURE),
        facts=company_facts_rows(
            *[
                {"company_cik": cik, "accession_number": "0001047469-25-000034"}
                for cik in ENTERGY_CIKS
            ]
        ),
    )
    record = result.by_permid("5000000001")
    assert record["cik"] == "0000007323", record["cik"]


# A reorganization shape: a long-filing operating company keeps its low CIK, and
# a parent registered later -- hence a higher CIK -- takes over transmitting the
# combined 10-K. Both CIKs appear as accession prefixes, so rung 1 has to choose
# between them, and the lowest-CIK tie-break picks the subsidiary.
REORG_OPCO = "0000007323"
REORG_HOLDCO = "0001999371"
REORG_CIKS = (REORG_OPCO, REORG_HOLDCO)
REORG_OLD_FILING = {
    "accession_number": f"{REORG_OPCO}-23-000001",
    "report_date": "2022-12-31",
    "filing_date": "2023-02-15",
}
REORG_NEW_FILING = {
    "accession_number": f"{REORG_HOLDCO}-25-000004",
    "report_date": "2024-12-31",
    "filing_date": "2025-02-14",
}


def _reorg_facts(*filings: dict):
    """Combined filings, each attributed to both co-registrants."""
    return company_facts_rows(
        *[{"company_cik": cik, **filing} for filing in filings for cik in REORG_CIKS]
    )


def primary_prefix_prefers_the_newest_transmitter() -> None:
    """Two in-group prefixes resolve to the one that filed most recently.

    The holdco's CIK is the higher of the two, so `min` over the prefixes would
    name the opco -- the entity that merely registered with the SEC first.
    """
    for filings in (
        (REORG_OLD_FILING, REORG_NEW_FILING),
        (REORG_NEW_FILING, REORG_OLD_FILING),
    ):
        result = run_build(
            _multi_cik_company(REORG_CIKS, "REORG UNIT"),
            structure_rows(COMPANION_STRUCTURE),
            facts=_reorg_facts(*filings),
        )
        record = result.by_permid("5000000001")
        assert record["cik"] == REORG_HOLDCO, record["cik"]
        assert record["registrants"][0]["cik"] == REORG_HOLDCO, record["registrants"][0]
        assert record["registrants"][0]["isPrimary"], "primary must sort first"
        assert sum(r["isPrimary"] for r in record["registrants"]) == 1


def primary_prefix_skips_a_newer_agent_filed_accession() -> None:
    """The newest filing being agent-filed falls to the next-newest self-filed.

    Toppan Merrill transmits the latest combined filing, so its prefix is not one
    of the group's CIKs. Rung 1 keeps going down the group's filings rather than
    giving up, and the older self-filed accession still names the holdco -- so
    this never reaches the lowest-CIK fallback.
    """
    agent_filed = {
        "accession_number": "0001047469-26-000034",
        "report_date": "2025-12-31",
        "filing_date": "2026-02-13",
    }
    result = run_build(
        _multi_cik_company(REORG_CIKS, "REORG UNIT"),
        structure_rows(COMPANION_STRUCTURE),
        facts=_reorg_facts(REORG_NEW_FILING, agent_filed),
    )
    record = result.by_permid("5000000001")
    assert record["cik"] == REORG_HOLDCO, record["cik"]


# ---------------------------------------------------------------------------
# Corporate structure -- union across CIKs, one extraction per accession
# ---------------------------------------------------------------------------

BRIXMOR_ACCESSION = "0001581068-17-000005"


def _brixmor_rows(shared: int, only_holdco: int, only_opco: int) -> list[dict]:
    """Two co-registrant extractions of one exhibit that disagree on row count.

    Mirrors the real Brixmor shape: both CIKs are attributed accession
    0001581068-17-000005, but the processor read a different set of names under
    each. Scaled down from 619/633 -- the ratio is not what the collapse turns
    on, the divergence is.
    """
    rows = []
    for cik in ("1581068", "1630031"):
        rows += [
            {
                "parent_cik": cik,
                "accession_number": BRIXMOR_ACCESSION,
                "name": f"Shared Sub {n} LLC",
                "parent_name": "BRIXMOR",
            }
            for n in range(shared)
        ]
    rows += [
        {
            "parent_cik": "1581068",
            "accession_number": BRIXMOR_ACCESSION,
            "name": f"Holdco Only Sub {n} LLC",
            "parent_name": "BRIXMOR",
        }
        for n in range(only_holdco)
    ]
    rows += [
        {
            "parent_cik": "1630031",
            "accession_number": BRIXMOR_ACCESSION,
            "name": f"Opco Only Sub {n} LLC",
            "parent_name": "BRIXMOR",
        }
        for n in range(only_opco)
    ]
    return rows


def structure_one_extraction_per_accession() -> None:
    """Brixmor: both CIKs share one accession, so exactly one parse is kept.

    The primary's copy wins. Merging the two would produce a list neither parse
    returned -- the real-world version of that number is 634, which no
    extraction of the exhibit ever contained.
    """
    result = run_build(
        company_rows(
            {"identifier": "0001581068", "entity_name": "BRIXMOR PROPERTY GROUP INC"},
            {"identifier": "0001630031", "entity_name": "BRIXMOR OPERATING PTNSHP LP"},
            COMPANION,
        ),
        structure_rows(*_brixmor_rows(shared=6, only_holdco=2, only_opco=4)),
    )

    record = result.by_permid("5000000001")
    relationships = record["currentCorporateRelationships"]

    # Primary is the lower CIK, 0001581068, whose parse holds 6 + 2 = 8 names.
    assert record["cik"] == "0001581068", record["cik"]
    assert len(relationships) == 8, (
        f"expected the primary's 8-name parse, got {len(relationships)} "
        "(12 would mean the two parses were merged, 10 the wrong copy)"
    )
    assert not any("Opco Only" in r["child"]["name"] for r in relationships), (
        "rows from the non-chosen co-registrant's parse leaked in"
    )
    assert {r["disclosedByCik"] for r in relationships} == {"0001581068"}, (
        "every row should be attributed to the registrant whose parse was kept"
    )


def structure_co_registrants_collapse_to_one_list() -> None:
    """AEP: six CIKs carrying identical parses of one accession become one list.

    This is the case the accession collapse exists for -- a naive union renders
    132 rows describing 22 subsidiaries.
    """
    ciks = ("4904", "6879", "50172", "73986", "81027", "92487")
    rows = [
        {
            "parent_cik": cik,
            "accession_number": "0000004904-17-000019",
            "name": f"AEP Subsidiary {n} LLC",
            "parent_name": "AMERICAN ELECTRIC POWER CO INC",
        }
        for cik in ciks
        for n in range(22)
    ]
    result = run_build(
        company_rows(
            *[
                {"identifier": cik.zfill(10), "entity_name": f"AEP UNIT {cik}"}
                for cik in ciks
            ],
            COMPANION,
        ),
        structure_rows(*rows, COMPANION_STRUCTURE),
    )

    relationships = result.by_permid("5000000001")["currentCorporateRelationships"]
    assert len(relationships) == 22, (
        f"expected 22 subsidiaries, got {len(relationships)} (132 means no collapse)"
    )


def structure_separate_filings_are_not_deduped() -> None:
    """Two registrants filing separately both contribute, duplicates included.

    Cross-accession dedup is deliberately deferred. This pins the current
    behavior so adding it later is a visible change rather than a silent one.
    """
    rows = [
        {
            "parent_cik": "1581068",
            "accession_number": "0001581068-17-000005",
            "name": name,
            "parent_name": "HOLDCO",
        }
        for name in ("Shared Sub LLC", "Holdco Only LLC")
    ] + [
        {
            "parent_cik": "1630031",
            "accession_number": "0001630031-17-000009",
            "name": name,
            "parent_name": "OPCO",
        }
        for name in ("Shared Sub LLC", "Opco Only LLC")
    ]
    result = run_build(
        company_rows(
            {"identifier": "0001581068", "entity_name": "HOLDCO"},
            {"identifier": "0001630031", "entity_name": "OPCO"},
            COMPANION,
        ),
        structure_rows(*rows),
    )

    relationships = result.by_permid("5000000001")["currentCorporateRelationships"]
    names = [r["child"]["name"] for r in relationships]
    assert len(relationships) == 4, (
        f"expected 4 rows, got {len(relationships)}: {names}"
    )
    assert names.count("Shared Sub LLC") == 2, (
        f"the subsidiary named in both filings should appear twice: {names}"
    )

    # Two distinct disclosing registrants, two distinct source documents, so the
    # tree can be grouped by registrant from the record alone.
    shared = [r for r in relationships if r["child"]["name"] == "Shared Sub LLC"]
    assert {r["disclosedByCik"] for r in shared} == {
        "0001581068",
        "0001630031",
    }, shared
    assert len({r["sources"][0]["url"] for r in relationships}) >= 1
    assert all(r["disclosedByCik"] for r in relationships), "missing disclosedByCik"


def structure_registrants_may_file_on_different_dates() -> None:
    """Two registrants filing on different days give one record two `asOf`s.

    This is the data precondition for the tree subtitle's filing range. Each row
    keeps its own correct `asOf`; nothing is normalized to a single date.
    """
    rows = [
        {
            "parent_cik": "1581068",
            "accession_number": "0001581068-17-000005",
            "filing_date": "2017-02-13",
            "name": "Holdco Sub LLC",
            "parent_name": "HOLDCO",
        },
        {
            "parent_cik": "1630031",
            "accession_number": "0001630031-17-000009",
            "filing_date": "2017-03-01",
            "name": "Opco Sub LLC",
            "parent_name": "OPCO",
        },
    ]
    result = run_build(
        company_rows(
            {"identifier": "0001581068", "entity_name": "HOLDCO"},
            {"identifier": "0001630031", "entity_name": "OPCO"},
            COMPANION,
        ),
        structure_rows(*rows),
    )

    relationships = result.by_permid("5000000001")["currentCorporateRelationships"]
    dates = {r["asOf"] for r in relationships}
    assert dates == {"2017-02-13", "2017-03-01"}, dates

    by_name = {r["child"]["name"]: r for r in relationships}
    assert by_name["Holdco Sub LLC"]["asOf"] == "2017-02-13", by_name
    assert by_name["Opco Sub LLC"]["asOf"] == "2017-03-01", by_name


def structure_disclosed_by_cik_matches_a_registrant() -> None:
    """Every row's disclosedByCik resolves to one of the company's registrants."""
    result = run_build(
        company_rows({}, COMPANION),
        structure_rows({}, COMPANION_STRUCTURE),
    )

    for record in result.records:
        known = {r["cik"] for r in record["registrants"]}
        for relationship in record["currentCorporateRelationships"]:
            assert relationship["disclosedByCik"] in known, (
                f"{relationship['disclosedByCik']} not in {known}"
            )


def structure_same_day_filings_break_on_report_date() -> None:
    """Two 10-Ks filed the same day: the later fiscal period wins, not the
    higher accession.

    Modeled on DOC DR, LLC (CIK 1583994), which filed its FY2014 and FY2016
    10-Ks on 2017-02-24 through different filer agents. The accessions are
    arranged as they are in production -- the FY2014 one sorts higher -- so this
    case fails if accession number is the tie-break.
    """
    rows = [
        {
            "accession_number": "0001583994-17-000009",
            "filing_date": "2017-02-24",
            "report_date": "2014-12-31",
            "name": "Stale Period Sub LLC",
        },
        {
            "accession_number": "0001574540-17-000007",
            "filing_date": "2017-02-24",
            "report_date": "2016-12-31",
            "name": "Latest Period Sub LLC",
        },
    ]
    result = run_build(company_rows({}), structure_rows(*rows))

    relationships = result.by_permid("5000000001")["currentCorporateRelationships"]
    names = [r["child"]["name"] for r in relationships]
    assert names == ["Latest Period Sub LLC"], (
        f"expected only the FY2016 filing's subsidiary, got {names}"
    )


def structure_same_day_filings_without_report_date_still_resolve() -> None:
    """A blank `report_date` falls through to the accession tie-break.

    Seven 20FR12B rows carry no `report_date`. Comparing a null against itself
    is false, so a group with nothing to compare must fall through rather than
    match no row at all and cost the company its tree.
    """
    rows = [
        {
            "accession_number": "0000000001-17-000005",
            "report_date": None,
            "name": "Lower Accession Sub LLC",
        },
        {
            "accession_number": "0000000001-17-000009",
            "report_date": None,
            "name": "Higher Accession Sub LLC",
        },
    ]
    result = run_build(company_rows({}), structure_rows(*rows))

    relationships = result.by_permid("5000000001")["currentCorporateRelationships"]
    names = [r["child"]["name"] for r in relationships]
    assert names == ["Higher Accession Sub LLC"], (
        f"expected the highest accession to win, got {names}"
    )


def structure_nameless_subsidiary_is_dropped() -> None:
    """A row with a blank `name` is dropped, counted, and does not render.

    `child.name` is a required string in the serialized type; a blank would ship
    as JSON null and draw an empty row in the tree. The named rows around it are
    unaffected, and the drop is reported so it is visible rather than silent.
    """
    rows = [
        {"accession_number": "0000000001-17-000001", "name": "Named Sub LLC"},
        {"accession_number": "0000000001-17-000001", "name": "   "},
    ]
    result = run_build(company_rows({}), structure_rows(*rows))

    relationships = result.by_permid("5000000001")["currentCorporateRelationships"]
    names = [r["child"]["name"] for r in relationships]
    assert names == ["Named Sub LLC"], f"expected the nameless row dropped, got {names}"
    assert result.messages(logging.INFO), "expected the drop to be reported"
    assert any(
        "1 subsidiary rows dropped for a missing name" in m
        for m in result.messages(logging.INFO)
    ), result.messages(logging.INFO)


def structure_all_nameless_leaves_an_empty_tree() -> None:
    """A company whose every row is nameless gets an empty tree, not a failure.

    The CIK join matched, so this is not the zero-match case that fails the
    build -- the rows are simply unrenderable. With this the only company, the
    build must still succeed with an empty tree rather than trip the zero-match
    guard as if the join had found nothing.
    """
    result = run_build(
        company_rows({}),
        structure_rows({"name": None}),
    )

    record = result.by_permid("5000000001")
    assert record["currentCorporateRelationships"] == [], (
        f"expected an empty tree, got {record['currentCorporateRelationships']}"
    )


def structure_missing_filing_date_fails_the_build() -> None:
    """A null `filing_date` yields a null `asOf`, which must fail the build.

    `asOf` is a required string; shipping null renders as literal "null" in the
    citation. Nothing downstream catches it -- `validate_companies` runs before
    relationships are attached -- so the build must refuse it here.
    """
    result = run_build(
        company_rows({}),
        structure_rows({"filing_date": None}),
        expect_failure=True,
    )
    assert result.records == [], "build should not have produced records"


def structure_missing_exhibit_url_fails_the_build() -> None:
    """A null `exhibit_url` yields a null citation URL, which must fail the build.

    Same contract as the date: `Source.url` is a required string, so a blank
    cell cannot be allowed to ship as null.
    """
    result = run_build(
        company_rows({}),
        structure_rows({"exhibit_url": None}),
        expect_failure=True,
    )
    assert result.records == [], "build should not have produced records"


def structure_20f_cites_exhibit_8_and_is_not_filtered() -> None:
    """A 20-F filer keeps its subsidiaries and is cited as Exhibit 8, not 21.

    No 20-F filer exists in the production company universe, so this path had no
    coverage at all -- issue 19 shipped with it recorded as unexercised. Two
    things could go wrong and neither would be visible on any real page: the
    citation could hardcode "Exhibit 21", and a filter on `exhibit_type` would
    silently drop every foreign private issuer.
    """
    result = run_build(
        company_rows({}),
        structure_rows({"form_type": "20-F", "exhibit_type": "8"}),
    )

    relationships = result.by_permid("5000000001")["currentCorporateRelationships"]
    assert len(relationships) == 1, (
        f"a 20-F filer lost its subsidiaries: got {len(relationships)}"
    )
    name = relationships[0]["sources"][0]["name"]
    assert name == "SEC 20-F Exhibit 8", name


def structure_citation_matches_production_exactly() -> None:
    """The default fixture renders the citation production renders.

    Pins the fixture's own faithfulness rather than any build behavior. The
    default row once held `exhibit_type` "EX-21", which rendered "SEC 10-K
    Exhibit EX-21" -- a string the production file cannot produce, since it holds
    only "21" or "8". Nothing asserted on it, so nothing failed; the cost was
    that a fixture-built page shown to a human was subtly not what ships.
    """
    result = run_build(company_rows({}), structure_rows({}))

    relationships = result.by_permid("5000000001")["currentCorporateRelationships"]
    name = relationships[0]["sources"][0]["name"]
    assert name == "SEC 10-K Exhibit 21", name


def run_debt_build(
    *,
    debt=None,
    mentions=None,
    items=None,
    edges=None,
    expect_failure: bool = False,
    **publish,
):
    """Runs a build with a complete, self-consistent CDT dataset.

    `run_build` defaults the three CDT frames to empty so that cases about
    corporate structure need not describe debt. Debt cases want the opposite
    default, and want to replace one frame while the other two stay consistent
    with it -- an instrument whose mention is missing tests the citation guard,
    not whatever the case was about.

    Extra keyword arguments (`cdt_pointer`, `cdt_snapshot_file`, `stale_cdt`)
    pass through to `run_build`, for cases about how the CDT generation is
    published rather than what it holds.
    """
    return run_build(
        company_rows({}),
        structure_rows({}),
        debt=cdt_rows({}) if debt is None else debt,
        mentions=cdt_mention_rows({}) if mentions is None else mentions,
        items=cdt_item_rows({}) if items is None else items,
        edges=edges,
        expect_failure=expect_failure,
        **publish,
    )


def debt_smoke_one_instrument() -> None:
    """One company, one instrument, three CDT files: the ordinary shape.

    Also pins the citation, which is the reason CDT needs three files at all --
    `debt-instruments` carries no url, date, or accession, so a broken join shows
    up here as a missing source rather than as a wrong number.
    """
    result = run_debt_build()

    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert len(debt) == 1, f"expected 1 instrument, got {len(debt)}"
    instrument = debt[0]
    assert instrument["instrumentName"] == "revolving credit facility", instrument
    # Started in 2016 with no end date and nothing recorded since: the CDT
    # dashboard's lifecycle calls that active, and the terminal agrees.
    assert instrument["status"] == "Active", instrument["status"]
    assert instrument["commitmentEndDate"] is None, instrument["commitmentEndDate"]
    assert instrument["unnamedLenders"] is False, instrument
    assert instrument["asOf"] == "2016-01-04", instrument["asOf"]
    assert instrument["amount"] == 10000000, instrument["amount"]
    assert isinstance(instrument["amount"], int), type(instrument["amount"])
    assert instrument["currency"] == "USD", instrument["currency"]
    # The default parties include the borrower, which is never listed.
    assert instrument["parties"] == [
        {"name": "Fixture National Bank", "role": "lender"}
    ], instrument["parties"]
    # The id is percent-encoded whole, as the dashboard's own links are.
    assert instrument["cdtUrl"] == (
        "https://cdt-demo.uchicago-dsi.org/debt-instrument/"
        + CDT_MENTION_ID.replace(":", "%3A")
    ), instrument["cdtUrl"]

    assert len(instrument["sources"]) == 1, instrument["sources"]
    source = instrument["sources"][0]
    assert source["name"] == "SEC 8-K Item 1.01", source["name"]
    assert source["url"] == CDT_URL, source["url"]
    assert source["url"].endswith(".txt"), (
        "citation must be the filing, not a transform"
    )
    # lastAccessed is when the pipeline ran, not when the 8-K was filed. Nothing
    # in the three CDT files records a retrieval date; asOf carries the filing.
    assert source["lastAccessed"] != source["name"], source
    assert source["lastAccessed"] > "2026-01-01", source["lastAccessed"]
    assert source["lastAccessed"] != instrument["asOf"], (
        "lastAccessed must not be the filing date"
    )


def debt_unmatched_cik_fails_the_build() -> None:
    """A CDT dataset that joins to no company must fail, not render empty.

    The production `cik` column is unpadded and company-info's is zero-padded to
    ten, so the unnormalized join matches zero of 228 CIKs -- silently, and
    indistinguishably from "the processor has no data for these companies".
    """
    result = run_debt_build(
        debt=cdt_rows({"cik": "9999999"}),
        mentions=cdt_mention_rows({"cik": "9999999"}),
        items=cdt_item_rows({"cik": "9999999"}),
        expect_failure=True,
    )
    assert result.records == [], "build should not have produced records"


def debt_unresolvable_document_fails_the_build() -> None:
    """An instrument whose 8-K cannot be found must fail the build.

    Every fact rendered on a company page carries a citation, so an instrument
    that cannot cite its filing is not a row to drop quietly -- it means the three
    CDT files are from different processor runs.
    """
    result = run_debt_build(
        items=cdt_item_rows({"item_id": "some-other-item"}),
        expect_failure=True,
    )
    assert result.records == [], "build should not have produced records"


def _expect_cdt_refusal(result, *needles: str) -> None:
    """Asserts the build failed, with an error naming every one of `needles`."""
    assert result.records == [], "build should not have produced records"
    assert result.error is not None, "build should have raised"
    for needle in needles:
        assert needle in result.error, f"{needle!r} not in error: {result.error}"


def debt_reads_only_the_generation_the_pointer_names() -> None:
    """An older CDT generation on disk is ignored; the pointer's is read.

    CDT keeps the previous snapshot so a reader of the old pointer can finish,
    and refreshes the per-table `latest.parquet` copies only after the pointer,
    so both can disagree with the current generation. Reading either would mix
    generations -- the bug the pointer exists to prevent.
    """
    stale = {
        "debt-instruments": cdt_rows({"name": "stale facility"}),
        "debt-instrument-mentions": cdt_mention_rows({"name": "stale facility"}),
        "items": cdt_item_rows({}),
    }
    result = run_debt_build(stale_cdt=stale)

    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    names = [d["instrumentName"] for d in debt]
    assert names == ["revolving credit facility"], names


def debt_reader_follows_pointer_paths() -> None:
    """The build follows the pointer's paths, whatever the file naming.

    The layout inside a snapshot is CDT's to choose -- `<table>.parquet` today,
    possibly the idi-style `<table>/latest.parquet` later -- so the build must
    not construct file names itself.
    """
    result = run_debt_build(cdt_snapshot_file=lambda name: f"{name}/latest.parquet")

    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert len(debt) == 1, f"expected 1 instrument, got {len(debt)}"


def debt_missing_pointer_fails_the_build() -> None:
    """No `latest.json` means no way to know which tables belong together."""
    result = run_debt_build(cdt_pointer=lambda pointer: None, expect_failure=True)
    _expect_cdt_refusal(result, "generation pointer was not found")


def debt_pointer_missing_a_table_fails_the_build() -> None:
    """A pointer that names no `items` table cannot cite any instrument."""

    def drop_items(pointer: dict) -> dict:
        del pointer["tables"]["items"]
        return pointer

    result = run_debt_build(cdt_pointer=drop_items, expect_failure=True)
    _expect_cdt_refusal(result, 'names no "items" table')


def debt_pointer_to_a_missing_file_fails_the_build() -> None:
    """A pointer whose snapshot file is gone fails rather than reading another.

    This is what a CI sync that raced a CDT publish looks like: the new pointer
    arrived, its snapshot did not. A rerun fixes it; a silent fallback would not.
    """

    def point_elsewhere(pointer: dict) -> dict:
        pointer["tables"]["debt-instruments"]["path"] = (
            "snapshots/snapshot=20991231T000000000000Z/debt-instruments.parquet"
        )
        return pointer

    result = run_debt_build(cdt_pointer=point_elsewhere, expect_failure=True)
    _expect_cdt_refusal(result, "parquet file was not found")


def debt_pointer_outside_the_root_fails_the_build() -> None:
    """A pointer path may not climb out of CDT's own database root."""

    def escape(pointer: dict) -> dict:
        pointer["tables"]["items"]["path"] = "../shareholders.parquet"
        return pointer

    result = run_debt_build(cdt_pointer=escape, expect_failure=True)
    _expect_cdt_refusal(result, "outside the database root")


def debt_pointer_row_count_mismatch_fails_the_build() -> None:
    """A file holding other than the rows CDT recorded is not that generation."""

    def miscount(pointer: dict) -> dict:
        pointer["tables"]["debt-instrument-mentions"]["rows"] += 1
        return pointer

    result = run_debt_build(cdt_pointer=miscount, expect_failure=True)
    _expect_cdt_refusal(result, "holds 1 rows but its publisher recorded 2")


def debt_pointer_without_row_count_fails_the_build() -> None:
    """A table entry with no `rows` cannot be checked, so it is refused."""

    def uncounted(pointer: dict) -> dict:
        del pointer["tables"]["debt-instrument-mentions"]["rows"]
        return pointer

    result = run_debt_build(cdt_pointer=uncounted, expect_failure=True)
    _expect_cdt_refusal(result, "no row count")


def debt_unknown_contract_version_fails_the_build() -> None:
    """A CDT contract bump must be read deliberately, not rendered as empty.

    Renamed columns and reshaped payloads have already shipped as silently
    empty debt sections twice; a version this build was not written for stops
    the deploy instead.
    """

    def bump(pointer: dict) -> dict:
        pointer["contract_version"] = 2
        return pointer

    result = run_debt_build(cdt_pointer=bump, expect_failure=True)
    _expect_cdt_refusal(result, "contract version 2")


def _statuses(debt: list[dict]) -> dict[str, tuple[str, bool]]:
    """Each instrument's `(status, closed)`, keyed by name, for compact asserts."""
    return {i["instrumentName"]: (i["status"], i["closed"]) for i in debt}


def debt_matured_instrument_ships_closed() -> None:
    """An instrument whose end date has passed ships, flagged closed.

    Closed instruments reach the frontend so a reader can turn them on (issue
    #83); `closed` is what hides them by default. Past every end date with
    nothing recorded, `lifecycle.py` calls it `expected_closed`.
    """
    result = run_debt_build(
        debt=cdt_rows({"maturity_date": "2017-06-30"}),
    )
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert _statuses(debt) == {
        "revolving credit facility": ("Closed - expected", True)
    }, _statuses(debt)


def debt_future_instrument_is_active() -> None:
    """An instrument whose end date is in the future is Active.

    The end date is computed rather than hardcoded: any literal future date in a
    fixture eventually becomes a past date and turns this case into a silent
    duplicate of the matured one.
    """
    future = (datetime.date.today() + datetime.timedelta(days=365)).isoformat()
    result = run_debt_build(
        debt=cdt_rows({"maturity_date": future}),
    )
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert len(debt) == 1, f"expected 1 instrument, got {len(debt)}"
    assert debt[0]["status"] == "Active", debt[0]["status"]
    assert debt[0]["endDate"] == future, debt[0]["endDate"]


def debt_unparseable_maturity_date_is_ignored() -> None:
    """A maturity that will not parse is read as absent, not as a date.

    `lifecycle.py` compares dates as strings, and "as soon as practicable"
    sorts after every real date -- so read raw, it would be a maturity still
    ahead, holding open an instrument whose commitment ended in 2017. Read as
    absent, the commitment end governs and the instrument reads closed.
    """
    result = run_debt_build(
        debt=cdt_rows(
            {
                "maturity_date": "as soon as practicable",
                "commitment_termination_date": "2017-06-30",
            }
        ),
    )
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert _statuses(debt) == {
        "revolving credit facility": ("Closed - expected", True)
    }, f"a garbage maturity held the instrument open: {_statuses(debt)}"


def debt_superseded_instrument_is_left_out() -> None:
    """An amended instrument's earlier state is left out; its replacement stays.

    Lineage points from the newer instrument back at the older one, and CDT
    marks the older one as no longer the lineage head -- which is what the build
    reads. The CDT dashboard lists only lineage heads, so the terminal does
    too: shipping the earlier state, even hidden as closed, would show the old
    and amended versions of one facility side by side.
    """
    original = "dim::fixture000000000000000001"
    replacement = "dim::fixture000000000000000002"
    result = run_debt_build(
        debt=cdt_rows(
            {
                "is_lineage_head": False,
                "superseded_by_debt_instrument_id": replacement,
            },
            {
                "debt_instrument_id": replacement,
                "seed_debt_instrument_mention_id": replacement,
                "amendment_of_debt_instrument_id": original,
                "name": "amended revolving credit facility",
            },
        ),
        mentions=cdt_mention_rows(
            {},
            {"debt_instrument_mention_id": replacement},
        ),
    )
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert _statuses(debt) == {
        "amended revolving credit facility": ("Active", False),
    }, f"expected only the replacement, got {_statuses(debt)}"


def debt_retired_instrument_ships_closed() -> None:
    """An instrument another one retired is not a live obligation, so it is closed.

    CDT records retirement on the retired instrument's own row, as a JSON array
    of the instruments that retired it.
    """
    retirer = "dim::fixture000000000000000002"
    result = run_debt_build(
        debt=cdt_rows(
            {"retired_by_debt_instrument_ids": f'["{retirer}"]'},
            {
                "debt_instrument_id": retirer,
                "seed_debt_instrument_mention_id": retirer,
                "name": "new term loan",
            },
        ),
        mentions=cdt_mention_rows({}, {"debt_instrument_mention_id": retirer}),
    )
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert _statuses(debt) == {
        "revolving credit facility": ("Closed - repaid", True),
        "new term loan": ("Active", False),
    }, _statuses(debt)


def debt_split_parent_stays_as_on_the_dashboard() -> None:
    """A split does not close the instrument it was split from.

    `lifecycle.py` closes an instrument for an amendment, a retirement, or a
    decisive event, never for a split, and CDT leaves a split parent as its own
    lineage head. So the CDT dashboard lists both, and the terminal does too.
    """
    piece = "dim::fixture000000000000000002"
    result = run_debt_build(
        debt=cdt_rows(
            {},
            {
                "debt_instrument_id": piece,
                "seed_debt_instrument_mention_id": piece,
                "split_of_debt_instrument_id": CDT_MENTION_ID,
                "name": "tranche A term loan",
            },
        ),
        mentions=cdt_mention_rows({}, {"debt_instrument_mention_id": piece}),
    )
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert _statuses(debt) == {
        "revolving credit facility": ("Active", False),
        "tranche A term loan": ("Active", False),
    }, _statuses(debt)


def debt_ambiguous_amendment_is_left_out() -> None:
    """A prior state CDT marks as no longer the lineage head is left out.

    When an amendment has two children CDT publishes no
    `superseded_by_debt_instrument_id`, so `is_lineage_head` is the only
    signal, both for listing (only heads are listed) and for status. It must
    survive the parquet round trip as a plain `False`: `lifecycle.py` tests
    `is False`, which a numpy bool would fail. The row no longer reaches a
    page, so the status is read off the build's own report of what it left
    out.
    """
    result = run_debt_build(debt=cdt_rows({"is_lineage_head": False}))
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert debt == [], f"a non-head state rendered: {_statuses(debt)}"
    reports = [
        m
        for m in result.messages(logging.INFO)
        if "Left out 1 earlier states" in m and "Closed - superseded 1" in m
    ]
    assert reports, (
        "expected the build to report one Closed - superseded state left out, "
        f"got {result.messages(logging.INFO)}"
    )


def debt_commitment_end_dates_a_revolver() -> None:
    """A revolver whose filing gives only a commitment end is dated by it.

    Passed, the instrument reads closed; ahead, it is Active, and the row carries
    the date so the frontend can show it in place of a maturity.
    """
    future = (datetime.date.today() + datetime.timedelta(days=365)).isoformat()
    lapsed = run_debt_build(
        debt=cdt_rows({"commitment_termination_date": "2017-06-30"}),
    )
    debt = lapsed.by_permid("5000000001")["currentCommercialDebt"]
    assert _statuses(debt) == {
        "revolving credit facility": ("Closed - expected", True)
    }, f"a lapsed commitment read open: {_statuses(debt)}"
    assert debt[0]["commitmentEndDate"] == "2017-06-30", debt[0]

    live = run_debt_build(
        debt=cdt_rows({"commitment_termination_date": future}),
    )
    debt = live.by_permid("5000000001")["currentCommercialDebt"]
    assert len(debt) == 1, f"expected 1 instrument, got {len(debt)}"
    assert debt[0]["status"] == "Active", debt[0]["status"]
    assert debt[0]["endDate"] is None, debt[0]["endDate"]
    assert debt[0]["commitmentEndDate"] == future, debt[0]["commitmentEndDate"]


def _second_mention(**columns) -> tuple:
    """A later mention of the default instrument, and the edge assigning it.

    Returns `mentions` and `edges` frames for `run_debt_build`: the default seed
    mention plus one more, both members of the default instrument.
    """
    later = "dim::fixture-mention-2"
    mentions = cdt_mention_rows(
        {}, {"debt_instrument_mention_id": later, "raw_id": "i-2", **columns}
    )
    edges = cdt_edge_rows({}, {"debt_instrument_mention_id": later})
    return mentions, edges


def debt_repaid_event_closes_the_instrument() -> None:
    """A later filing recording the instrument repaid closes it.

    No date on the instrument row changes: the event lives on a mention, which
    only a `member` edge ties to the instrument.
    """
    mentions, edges = _second_mention(
        date="2018-03-01", status="repaid", status_date="2018-03-01"
    )
    result = run_debt_build(mentions=mentions, edges=edges)
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert _statuses(debt) == {
        "revolving credit facility": ("Closed - repaid", True)
    }, f"a repaid instrument read open: {_statuses(debt)}"


def debt_non_member_edges_attach_no_mentions() -> None:
    """Only a `member` edge ties a mention's events to an instrument.

    `related` and `ambiguous_candidate` edges link a mention to an instrument
    it merely resembles, such as a neighbouring facility. If either attached
    the mention, that neighbour's "repaid" would close this instrument, and
    the terminal would stop matching the CDT dashboard.
    """
    for edge_type in ("related", "ambiguous_candidate"):
        mentions, edges = _second_mention(
            date="2018-03-01", status="repaid", status_date="2018-03-01"
        )
        later = edges["debt_instrument_mention_id"] != CDT_MENTION_ID
        edges.loc[later, "edge_type"] = edge_type
        result = run_debt_build(mentions=mentions, edges=edges)
        debt = result.by_permid("5000000001")["currentCommercialDebt"]
        # Closed instruments ship too, so the row being present proves
        # nothing; its flag is what a stray edge would flip.
        assert _statuses(debt) == {
            "revolving credit facility": ("Active", False)
        }, (
            f"a repaid mention on a {edge_type!r} edge closed the instrument: "
            f"{_statuses(debt)}"
        )


def debt_retirement_still_ahead_keeps_the_instrument() -> None:
    """A retirement pointer does not close an instrument whose retirement is dated ahead.

    The filing that names the retiring instrument says the old one will be
    redeemed on a future date -- a notice, not a record. Until that date passes
    the old instrument is still owed, so it stays, as on the dashboard.
    """
    retirer = "dim::fixture000000000000000002"
    future = (datetime.date.today() + datetime.timedelta(days=90)).isoformat()
    mentions, edges = _second_mention(
        date="2026-01-05", status="repaid", status_date=future
    )
    result = run_debt_build(
        debt=cdt_rows(
            {"retired_by_debt_instrument_ids": f'["{retirer}"]'},
            {
                "debt_instrument_id": retirer,
                "seed_debt_instrument_mention_id": retirer,
                "name": "new term loan",
            },
        ),
        mentions=pd_concat(
            mentions, cdt_mention_rows({"debt_instrument_mention_id": retirer})
        ),
        edges=pd_concat(
            edges,
            cdt_edge_rows(
                {"debt_instrument_mention_id": retirer, "debt_instrument_id": retirer}
            ),
        ),
    )
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert _statuses(debt) == {
        "revolving credit facility": ("Active", False),
        "new term loan": ("Active", False),
    }, _statuses(debt)


def debt_statuses_read_as_on_the_dashboard() -> None:
    """Each rendered status carries the CDT dashboard's own label.

    - Announced: an announcement and nothing since, the start still ahead.
    - Active - likely: announced over 30 days ago, nothing since, its end ahead.
    - Active - expected: a planned closing date has passed, unconfirmed.
    - Unknown: nothing dated and no decisive event.
    """
    today = datetime.date.today()
    future = (today + datetime.timedelta(days=365)).isoformat()
    recent = (today - datetime.timedelta(days=5)).isoformat()
    long_ago = (today - datetime.timedelta(days=60)).isoformat()
    closing = json.dumps(
        [
            {
                "derived_from": "stated",
                "expected": True,
                "kind": "closing",
                "normalized_date": long_ago,
                "precision": "day",
                "prior": False,
                "spans": [],
            }
        ]
    )
    cases = {
        "Announced": (
            {"start_date": None},
            {"date": recent, "status": "announced", "status_date": recent},
        ),
        "Active - likely": (
            {"start_date": None, "maturity_date": future},
            {"date": long_ago, "status": "announced", "status_date": long_ago},
        ),
        "Active - expected": (
            {"start_date": None},
            {"dates_json": closing},
        ),
        "Unknown": ({"start_date": None}, {}),
    }
    for expected, (instrument, mention) in cases.items():
        result = run_debt_build(
            debt=cdt_rows(instrument), mentions=cdt_mention_rows(mention)
        )
        debt = result.by_permid("5000000001")["currentCommercialDebt"]
        assert len(debt) == 1, f"{expected}: expected 1 instrument, got {debt}"
        assert debt[0]["status"] == expected, (expected, debt[0]["status"])
        assert debt[0]["closed"] is False, (expected, debt[0]["closed"])


def debt_parties_carry_their_roles() -> None:
    """Every named party but the borrower is listed with its role, lenders first.

    A filing that names no counterparty says "the lenders party thereto", and
    CDT records it as a `collective` party. That phrase is not a party anyone
    can look up, so only `named` parties render, and the unnamed lenders are
    kept as a flag instead. The borrower is the company itself and is left out.
    """
    parties = json.dumps(
        [
            {
                "role": "underwriter",
                "canonical_name": "Fixture Securities LLC",
                "kind": "named",
                "spans": [],
            },
            {
                "role": "lender",
                "canonical_name": "lenders party thereto",
                "kind": "collective",
                "spans": [],
            },
            {
                "role": "borrower",
                "canonical_name": "Fixture Co",
                "kind": "named",
                "spans": [],
            },
            {
                "role": "lender",
                "canonical_name": "Fixture National Bank",
                "kind": "named",
                "spans": [],
            },
            {
                "role": "agent",
                "canonical_name": "Fixture National Bank",
                "kind": "named",
                "spans": [],
            },
            {
                "role": "trustee",
                "canonical_name": "the Trustee",
                "kind": "collective",
                "spans": [],
            },
        ]
    )
    result = run_debt_build(
        debt=cdt_rows(
            {"parties_json": parties, "lender_disclosure": "collective_present"}
        )
    )
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert len(debt) == 1, f"expected 1 instrument, got {len(debt)}"
    assert debt[0]["parties"] == [
        {"name": "Fixture National Bank", "role": "lender"},
        {"name": "Fixture Securities LLC", "role": "underwriter"},
        {"name": "Fixture National Bank", "role": "agent"},
    ], debt[0]["parties"]
    # The dropped collective lender is not forgotten: as on the CDT dashboard,
    # the list is marked as having unnamed lenders.
    assert debt[0]["unnamedLenders"] is True, debt[0]


def debt_complete_lenders_are_not_flagged() -> None:
    """A lender list CDT calls complete carries no "lenders not named" note."""
    result = run_debt_build(debt=cdt_rows({"lender_disclosure": "complete"}))
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert debt[0]["unnamedLenders"] is False, debt[0]


def debt_only_collective_parties_means_none() -> None:
    """An instrument whose parties are all collective lists none, but keeps the note.

    The frontend reads an empty list with the flag set as "lenders not named":
    the filings say lenders exist, just not who.
    """
    parties = json.dumps(
        [
            {
                "role": "lender",
                "canonical_name": "Holders",
                "kind": "collective",
                "spans": [],
            }
        ]
    )
    result = run_debt_build(
        debt=cdt_rows(
            {"parties_json": parties, "lender_disclosure": "collective_present"}
        )
    )
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert len(debt) == 1, f"expected 1 instrument, got {len(debt)}"
    assert debt[0]["parties"] == [], debt[0]["parties"]
    assert debt[0]["unnamedLenders"] is True, debt[0]


def debt_currency_travels_with_its_amount() -> None:
    """A non-USD amount keeps its own code and is not converted.

    CDT takes the amount and its currency from one mention together, so both
    are read off the instrument row. No CDT output supplies an FX rate, so
    nothing is converted.
    """
    result = run_debt_build(
        debt=cdt_rows(
            {
                "principal_amount": Decimal("500000000.00"),
                "principal_currency": "EUR",
            }
        ),
    )
    instrument = result.by_permid("5000000001")["currentCommercialDebt"][0]
    assert instrument["currency"] == "EUR", instrument["currency"]
    assert instrument["amount"] == 500000000, instrument["amount"]
    assert isinstance(instrument["amount"], int), type(instrument["amount"])


def debt_six_k_cites_the_form_alone() -> None:
    """A 6-K citation names the form, not CDT's internal window id.

    A 6-K has no items; CDT's `items.item` for one is a window id such as
    `000110465916089282:0:1`, which means nothing to a reader.
    """
    result = run_debt_build(
        items=cdt_item_rows({"form_type": "6-K", "item": "000000000116000001:0:1"}),
    )
    source = result.by_permid("5000000001")["currentCommercialDebt"][0]["sources"][0]
    assert source["name"] == "SEC 6-K", source["name"]


def debt_duplicate_items_do_not_multiply_instruments() -> None:
    """Co-registrant rows in `items` must not duplicate an instrument.

    Production `items` carries 803 duplicate `item_id`s differing only in
    `company_name`, because each co-registrant on one 8-K gets a row. Joining
    without de-duplicating turns 1,640 instruments into 1,861.
    """
    result = run_debt_build(
        items=cdt_item_rows({}, {"company_name": "CO-REGISTRANT CO"}),
    )
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert len(debt) == 1, f"duplicate items multiplied the instrument: {len(debt)}"


def debt_undated_document_fails_the_build() -> None:
    """An instrument whose 8-K has no filing date must fail the build.

    `asOf` comes from `items.date` and `SnapshotEntity` types it a `string`. The
    frontend does not treat it as optional either: `sortDebt` calls
    `localeCompare` on it, so a null crashes the prerender of every page carrying
    the instrument instead of leaving a cell blank. The url-only guard used to let
    this through -- the row cites its filing perfectly well and simply has no date.
    """
    result = run_debt_build(
        items=cdt_item_rows({"date": None}),
        expect_failure=True,
    )
    assert result.records == [], "build should not have produced records"


def debt_unparseable_document_date_fails_the_build() -> None:
    """A date that will not parse fails the same way a missing one does.

    `parse_iso_date` returns `None` for both, so both reach the frontend as
    `asOf: null`. The guard runs `parse_iso_date` itself rather than testing for
    emptiness, which is what makes these one case rather than two behaviours.
    """
    result = run_debt_build(
        items=cdt_item_rows({"date": "not a date"}),
        expect_failure=True,
    )
    assert result.records == [], "build should not have produced records"


def debt_unrenderable_instrument_does_not_fail_the_build() -> None:
    """An uncitable instrument that renders nowhere warns instead of failing.

    An instrument whose CIK company-info has not resolved to a PermID appears on
    no page -- 14 do today, across 9 CIKs, and that bucket grows whenever CDT
    covers a company the PermID mapping does not. Failing the whole build over a
    row no reader can reach trades the site for a rule about invisible data.

    Two instruments, because one unmatched CIK on its own is the padding bug the
    join guard exists to catch: the first is ordinary and keeps the join honest,
    the second names a CIK no company holds and resolves no document at all. The
    build must produce the first and say something about the second.
    """
    result = run_debt_build(
        debt=cdt_rows(
            {},
            {
                "debt_instrument_id": "orphan-1",
                "cik": "9999999",
                "seed_debt_instrument_mention_id": "no-such-mention",
            },
        ),
    )

    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert len(debt) == 1, f"expected the renderable instrument only, got {len(debt)}"
    assert debt[0]["asOf"] == "2016-01-04", debt[0]["asOf"]

    matches = result.warnings_matching("none of them renders", "orphan-1")
    assert matches, (
        f"expected a warning naming the skipped instrument, got {result.warnings()}"
    )


def debt_count_is_open_instruments_only() -> None:
    """`debtCount` counts the instruments a reader sees by default.

    Closed instruments ship but are hidden until the reader turns them on, so
    the index count -- which sums into the landing page's "debt instruments
    tracked" -- leaves them out. One open
    instrument and one repaid one must count as one.
    """
    repaid = "dim::fixture000000000000000002"
    mentions, edges = _second_mention(
        date="2018-03-01", status="repaid", status_date="2018-03-01"
    )
    # Re-point the repaid mention at a second instrument, so the default one
    # stays open and the two can be counted apart.
    edges.loc[
        edges["debt_instrument_mention_id"] != CDT_MENTION_ID, "debt_instrument_id"
    ] = repaid
    result = run_debt_build(
        debt=cdt_rows(
            {},
            {
                "debt_instrument_id": repaid,
                "seed_debt_instrument_mention_id": repaid,
                "name": "senior notes",
            },
        ),
        mentions=pd_concat(
            mentions, cdt_mention_rows({"debt_instrument_mention_id": repaid})
        ),
        edges=pd_concat(
            edges,
            cdt_edge_rows(
                {"debt_instrument_mention_id": repaid, "debt_instrument_id": repaid}
            ),
        ),
    )
    debt = result.by_permid("5000000001")["currentCommercialDebt"]
    assert _statuses(debt) == {
        "revolving credit facility": ("Active", False),
        "senior notes": ("Closed - repaid", True),
    }, _statuses(debt)
    count = result.index_entry("5000000001")["debtCount"]
    assert count == 1, f"debtCount should count only the open instrument, got {count}"
    closed = result.index_entry("5000000001")["closedDebtCount"]
    assert closed == 1, f"closedDebtCount should count the repaid one, got {closed}"


def debt_every_rendered_instrument_carries_a_date() -> None:
    """`asOf` is a string on every emitted instrument, never null.

    The guard exists to make that true, so this asserts the property rather than
    the guard -- a future change that drops a row instead of failing, or defaults
    the date, has to keep this passing.
    """
    result = run_debt_build()
    for record in result.records:
        for instrument in record["currentCommercialDebt"]:
            assert isinstance(instrument["asOf"], str), instrument
            assert instrument["asOf"], instrument
            assert isinstance(instrument["closed"], bool), instrument


def run_shareholder_build(*, company=None, shareholders=None, expect_failure=False):
    """Runs a build wired so a shareholding can resolve to a company.

    The shareholder-tracker carries no issuer PermID; a holding attaches only
    when company-info has a cusip row mapping the security's CUSIP to a PermID.
    So the default company frame carries both the ordinary cik row and a cusip
    row for the same PermID (5000000001, CUSIP "000000000"), and the default
    shareholders frame is one holding in that CUSIP.
    """
    default_company = company_rows(
        {},
        {
            "identifier_type": "cusip",
            "identifier": "000000000",
            "standard_identifier": "ticker:FIX",
        },
    )
    return run_build(
        default_company if company is None else company,
        structure_rows({}),
        shareholders=shareholder_rows({}) if shareholders is None else shareholders,
        expect_failure=expect_failure,
    )


def shareholders_smoke_one_holding() -> None:
    """One company, one 13-F holding resolved by issuer CUSIP: the ordinary shape.

    Pins the whole record, including the citation and the null investor permId
    (holders are not linked to their own pages -- plan decision 4).
    """
    result = run_shareholder_build()

    holders = result.by_permid("5000000001")["currentShareholders"]
    assert len(holders) == 1, f"expected 1 holding, got {len(holders)}"
    holder = holders[0]
    assert holder["investor"]["name"] == "Fixture Asset Management LLC", holder
    assert holder["investor"]["permId"] is None, holder["investor"]
    assert holder["investorType"] == "INSTITUTIONAL INVESTOR", holder
    assert holder["investorCountry"] == "United States", holder
    assert holder["securityType"] == "COM", holder
    assert holder["sharesOwned"] == 1000, holder
    assert isinstance(holder["sharesOwned"], int), type(holder["sharesOwned"])
    assert holder["marketValueUsd"] == 50000, holder
    assert holder["asOf"] == "2025-09-30", holder["asOf"]

    assert len(holder["sources"]) == 1, holder["sources"]
    source = holder["sources"][0]
    assert source["name"] == "SEC Form 13-F", source["name"]
    assert source["url"], "holding carries no url"
    assert source["lastAccessed"] == "2025-12-18", source["lastAccessed"]


def shareholders_edgar_url_drops_cik_prefix() -> None:
    """An EDGAR link loses its `CIK`-prefixed, zero-padded path segment.

    SEC serves "Access Denied" for `/edgar/data/CIK0002012383/...` and accepts
    only the bare number (#60). A non-SEC citation URL passes through untouched,
    even one that happens to contain `CIK0` in its path.
    """
    broken = (
        "https://www.sec.gov/Archives/edgar/data/CIK0002012383/"
        "000201238326003238/0002012383-26-003238-index.htm"
    )
    fixed = (
        "https://www.sec.gov/Archives/edgar/data/2012383/"
        "000201238326003238/0002012383-26-003238-index.htm"
    )
    pension = "https://www.example-pension.nl/data/CIK0001/holdings.pdf"
    result = run_shareholder_build(
        shareholders=shareholder_rows(
            {"investor_name": "Sec LLC", "url": broken},
            {"investor_name": "Pension LLC", "url": pension},
        ),
    )
    holders = result.by_permid("5000000001")["currentShareholders"]
    urls = {h["investor"]["name"]: h["sources"][0]["url"] for h in holders}
    assert urls == {"Sec LLC": fixed, "Pension LLC": pension}, urls


def shareholders_unmatched_cusip_fails_the_build() -> None:
    """A shareholders frame that resolves to no issuer must fail, not render empty.

    Guards the zero-match `RuntimeError` in `attach_shareholders`. Without it a
    CUSIP-format break looks exactly like "the processor has no data yet".
    """
    result = run_shareholder_build(
        shareholders=shareholder_rows({"security_cusip": "999999999"}),
        expect_failure=True,
    )
    assert result.records == [], "build should not have produced records"


def shareholders_unresolved_cusip_is_dropped_not_failed() -> None:
    """One resolvable holding keeps the guard quiet; an unresolved one is dropped.

    The zero-match guard fires only when *nothing* resolves. A single
    unresolvable CUSIP alongside a resolvable one is the normal steady state --
    most CUSIPs in the file are never resolved by company-info -- so it is
    dropped silently, not fatal.
    """
    result = run_shareholder_build(
        shareholders=shareholder_rows(
            {"security_cusip": "000000000", "investor_name": "Resolves LLC"},
            {"security_cusip": "999999999", "investor_name": "Dropped LLC"},
        ),
    )
    holders = result.by_permid("5000000001")["currentShareholders"]
    assert len(holders) == 1, f"expected 1 holding, got {len(holders)}"
    assert holders[0]["investor"]["name"] == "Resolves LLC", holders[0]


def shareholders_sorted_by_market_value_descending() -> None:
    """Holdings render largest USD market value first, nulls last."""
    result = run_shareholder_build(
        shareholders=shareholder_rows(
            {"investor_name": "Small LLC", "security_market_value_amount_usd": 10},
            {"investor_name": "Large LLC", "security_market_value_amount_usd": 999},
            {"investor_name": "Null LLC", "security_market_value_amount_usd": None},
        ),
    )
    holders = result.by_permid("5000000001")["currentShareholders"]
    names = [h["investor"]["name"] for h in holders]
    assert names == ["Large LLC", "Small LLC", "Null LLC"], names
    assert holders[-1]["marketValueUsd"] is None, holders[-1]


def shareholders_cusip_conflict_resolves_by_recency() -> None:
    """A CUSIP claimed by two PermIDs resolves to the most recent snapshot.

    company-info should map a CUSIP to one issuer, but if the same CUSIP appears
    against two PermIDs `build_issuer_cusip_map` must not pick by parquet row
    order. It keeps the more recent snapshot's PermID (`last_processed`), so the
    holding lands on that company and never on the stale one, and it warns.

    Two companies each carry a cusip row for CUSIP "000000000": 5000000001's is
    older, 5000000002's (COMPANION) is newer, so the default holding attaches to
    5000000002.
    """
    result = run_build(
        company_rows(
            {},
            {
                **OLDER,
                "identifier_type": "cusip",
                "identifier": "000000000",
                "standard_identifier": "ticker:FIXA",
            },
            COMPANION,
            {
                **COMPANION,
                **NEWER,
                "identifier_type": "cusip",
                "identifier": "000000000",
                "standard_identifier": "ticker:FIXB",
            },
        ),
        structure_rows({}, COMPANION_STRUCTURE),
        shareholders=shareholder_rows({}),
    )

    newer = result.by_permid("5000000002")["currentShareholders"]
    older = result.by_permid("5000000001")["currentShareholders"]
    assert len(newer) == 1, f"expected the holding on the newer PermID, got {newer}"
    assert older == [], f"stale PermID should hold nothing, got {older}"
    conflict = result.warnings_matching("multiple PermIDs")
    assert conflict, f"expected a CUSIP-conflict WARNING, got {result.warnings()}"


# ---------------------------------------------------------------------------
# Section coverage -- which companies get a page
# ---------------------------------------------------------------------------


def coverage_logs_every_section_combination() -> None:
    """The build logs a count for each mix of debt, subsidiaries, and
    shareholders, and still writes every company.

    The web build skips companies with no section when it picks pages, so the
    dataset itself stays complete. Here 5000000001 has a subsidiary and its
    companion has nothing, so one company gets a page and one does not.
    """
    result = run_build(
        company_rows({}, COMPANION),
        structure_rows({}),
    )
    assert len(result.records) == 2, f"expected both written, got {len(result.records)}"

    info = result.messages(logging.INFO)
    for line in (
        "  subsidiaries: 1",
        "  none (company info only): 1",
        "  debt + subsidiaries + shareholders: 0",
    ):
        assert line in info, f"missing coverage line {line!r} in {info}"
    summary = [m for m in info if "have at least one section" in m]
    assert summary and summary[0].startswith("1 of 2 companies"), summary
    _assert_index_agrees_on_pages(result)


def _assert_coverage(result, lines: tuple[str, ...], summary_prefix: str) -> None:
    """Asserts the coverage log has each of `lines` and a summary starting
    with `summary_prefix`."""
    info = result.messages(logging.INFO)
    for line in lines:
        assert line in info, f"missing coverage line {line!r} in {info}"
    summary = [m for m in info if "have at least one section" in m]
    assert summary and summary[0].startswith(summary_prefix), summary


def _assert_index_agrees_on_pages(result) -> None:
    """Asserts every company's index counts give the same page decision as its
    full record.

    The web build decides who gets a page from the index counts alone
    (`hasPageContent` in `web/src/domains/companies/dataset.ts`), while the
    coverage log decides from the full record (`section_presence`). If the two
    ever disagree, the logged page count stops matching the site.
    """
    for record in result.records:
        has_data = bool(
            record["currentCommercialDebt"]
            or record["currentCorporateRelationships"]
            or record["currentShareholders"]
        )
        entry = result.index_entry(record["permId"])
        counted = (
            entry["debtCount"]
            + entry["closedDebtCount"]
            + entry["subsidiaryCount"]
            + entry["shareholderCount"]
        ) > 0
        assert has_data == counted, (record["permId"], has_data, entry)


def coverage_counts_closed_only_debt_as_debt() -> None:
    """A company whose only debt is closed still has a debt section.

    Closed instruments are hidden behind the debt section's toggle but still
    shown, so they earn a page. Here 5000000001's one instrument matured in
    2017 and the subsidiary belongs to the companion, so each company has
    exactly one section and both get a page.
    """
    result = run_build(
        company_rows({}, COMPANION),
        structure_rows(COMPANION_STRUCTURE),
        debt=cdt_rows({"maturity_date": "2017-06-30"}),
        mentions=cdt_mention_rows({}),
        items=cdt_item_rows({}),
    )
    entry = result.index_entry("5000000001")
    assert entry["debtCount"] == 0, entry
    assert entry["closedDebtCount"] == 1, entry
    _assert_coverage(
        result,
        ("  debt: 1", "  subsidiaries: 1", "  none (company info only): 0"),
        "2 of 2 companies",
    )
    _assert_index_agrees_on_pages(result)


def coverage_counts_shareholders_alone() -> None:
    """A company with shareholders and nothing else gets a page, counted under
    shareholders.

    5000000001 carries a cusip row so the default holding attaches to it; the
    subsidiary belongs to the companion.
    """
    result = run_build(
        company_rows(
            {},
            {
                "identifier_type": "cusip",
                "identifier": "000000000",
                "standard_identifier": "ticker:FIX",
            },
            COMPANION,
        ),
        structure_rows(COMPANION_STRUCTURE),
        shareholders=shareholder_rows({}),
    )
    assert result.index_entry("5000000001")["shareholderCount"] == 1
    _assert_coverage(
        result,
        ("  shareholders: 1", "  subsidiaries: 1", "  none (company info only): 0"),
        "2 of 2 companies",
    )
    _assert_index_agrees_on_pages(result)


CASES = [
    smoke_single_cik,
    smoke_unmatched_cik_fails_the_build,
    smoke_warning_capture,
    snapshot_newer_row_wins,
    snapshot_row_order_is_irrelevant,
    snapshot_ticker_is_not_unioned_across_snapshots,
    snapshot_fields_are_not_coalesced,
    divergence_identical_rows_of_one_snapshot_are_silent,
    divergence_within_one_snapshot_warns,
    divergence_across_snapshots_is_silent,
    registrants_three_ciks_one_source,
    identifiers_cusips_are_collected,
    registrants_survive_across_sources,
    registrants_primary_is_lowest_cik_for_aep,
    registrants_primary_is_lowest_cik_for_entergy,
    facts_single_cik_attaches_to_registrant,
    facts_absent_registrant_is_null,
    facts_foreign_currency_is_unconverted,
    facts_missing_values_are_null,
    facts_latest_filing_wins_and_ignores_row_order,
    facts_amendment_backfills_untagged_figures,
    facts_merged_figures_cite_their_own_filing,
    facts_backfill_stops_at_the_fiscal_period,
    primary_prefix_names_the_parent_for_entergy,
    primary_prefix_names_the_parent_for_aep,
    primary_agent_filed_uses_structural_signal,
    primary_agent_filed_without_signal_falls_to_lowest,
    primary_prefix_prefers_the_newest_transmitter,
    primary_prefix_skips_a_newer_agent_filed_accession,
    structure_one_extraction_per_accession,
    structure_co_registrants_collapse_to_one_list,
    structure_separate_filings_are_not_deduped,
    structure_registrants_may_file_on_different_dates,
    structure_same_day_filings_break_on_report_date,
    structure_same_day_filings_without_report_date_still_resolve,
    structure_disclosed_by_cik_matches_a_registrant,
    structure_nameless_subsidiary_is_dropped,
    structure_all_nameless_leaves_an_empty_tree,
    structure_missing_filing_date_fails_the_build,
    structure_missing_exhibit_url_fails_the_build,
    structure_20f_cites_exhibit_8_and_is_not_filtered,
    structure_citation_matches_production_exactly,
    debt_smoke_one_instrument,
    debt_unmatched_cik_fails_the_build,
    debt_unresolvable_document_fails_the_build,
    debt_matured_instrument_ships_closed,
    debt_future_instrument_is_active,
    debt_unparseable_maturity_date_is_ignored,
    debt_superseded_instrument_is_left_out,
    debt_retired_instrument_ships_closed,
    debt_split_parent_stays_as_on_the_dashboard,
    debt_ambiguous_amendment_is_left_out,
    debt_commitment_end_dates_a_revolver,
    debt_repaid_event_closes_the_instrument,
    debt_non_member_edges_attach_no_mentions,
    debt_retirement_still_ahead_keeps_the_instrument,
    debt_statuses_read_as_on_the_dashboard,
    debt_reads_only_the_generation_the_pointer_names,
    debt_reader_follows_pointer_paths,
    debt_missing_pointer_fails_the_build,
    debt_pointer_missing_a_table_fails_the_build,
    debt_pointer_to_a_missing_file_fails_the_build,
    debt_pointer_outside_the_root_fails_the_build,
    debt_pointer_row_count_mismatch_fails_the_build,
    debt_pointer_without_row_count_fails_the_build,
    debt_unknown_contract_version_fails_the_build,
    debt_parties_carry_their_roles,
    debt_complete_lenders_are_not_flagged,
    debt_only_collective_parties_means_none,
    debt_currency_travels_with_its_amount,
    debt_six_k_cites_the_form_alone,
    debt_duplicate_items_do_not_multiply_instruments,
    debt_undated_document_fails_the_build,
    debt_unparseable_document_date_fails_the_build,
    debt_unrenderable_instrument_does_not_fail_the_build,
    debt_count_is_open_instruments_only,
    debt_every_rendered_instrument_carries_a_date,
    shareholders_smoke_one_holding,
    shareholders_edgar_url_drops_cik_prefix,
    shareholders_unmatched_cusip_fails_the_build,
    shareholders_unresolved_cusip_is_dropped_not_failed,
    shareholders_cusip_conflict_resolves_by_recency,
    shareholders_sorted_by_market_value_descending,
    coverage_logs_every_section_combination,
    coverage_counts_closed_only_debt_as_debt,
    coverage_counts_shareholders_alone,
]
