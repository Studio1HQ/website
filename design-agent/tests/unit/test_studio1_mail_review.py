"""A held mail that could be a lead: the guess at its company, the founder's answer in Slack, and
what the answer does in the dashboard's database. Offline: a fake search and a fake Supabase."""

from __future__ import annotations

import json
from typing import Any

import pytest

from studio1_worker.directory import name_fits_host, name_from_host
from studio1_worker.events import EventKind
from studio1_worker.mail_review import (
    ALREADY,
    GONE,
    Answer,
    Guess,
    Review,
    could_be_lead,
    decide,
    guess_company,
    mail_sites,
    parse_answer,
    review_metadata,
    review_of_metadata,
)
from studio1_worker.queue import QueueError
from studio1_worker.slack_app import plain_from_slack
from studio1_worker.sorter import Label, Mail, SortResult, Verdict
from tests.unit.test_studio1_queue import MAIL, ORG, FakeSupabase, db_for

MEMBER = "U0TESTFNDR1"
THREAD = "1712345600.000100"


def verdict(**fields: Any) -> Verdict:
    base: dict[str, Any] = {
        "label": "lead",
        "is_company": True,
        "wants_services": True,
        "company_name": "",
        "company_url": "",
        "asked_for": "launch content",
        "confidence": 0.9,
        "reason": "asks for launch content",
    }
    return Verdict.model_validate_json(json.dumps({**base, **fields}))


def mail(body: str, sender: str = "Sam Rivera <sam@gmail.com>") -> Mail:
    return Mail(sender=sender, subject="Launch help", body=body)


class Search:
    def __init__(self, *urls: str, fail: bool = False) -> None:
        self.urls = urls
        self.fail = fail
        self.queries: list[str] = []

    def __call__(self, query: str) -> list[dict[str, str]]:
        self.queries.append(query)
        if self.fail:
            raise RuntimeError("search is down")
        return [{"url": url, "title": "a result"} for url in self.urls]


# ---------- names and websites ----------


@pytest.mark.parametrize(
    ("host", "name"),
    [
        ("acme.dev", "Acme"),
        ("www.acme.dev", "Acme"),
        ("app.acme.co.uk", "Acme"),
        ("acme-labs.io", "Acme Labs"),
    ],
)
def test_a_name_is_read_off_a_domain(host: str, name: str) -> None:
    assert name_from_host(host) == name


@pytest.mark.parametrize(
    ("name", "host", "fits"),
    [
        ("Acme", "acme.dev", True),
        ("Acme Labs", "acme.dev", True),
        ("Acme", "getacme.com", True),
        ("Acme", "acmehq.com", True),
        ("Hugging Face", "huggingface.co", True),
        ("E2B", "e2b.dev", True),
        ("Acme", "bigagency.com", False),
        ("Weights & Biases", "wandb.ai", False),  # asked about, never guessed
        ("Labs", "acme.dev", False),
    ],
)
def test_a_name_fits_a_website_loosely(name: str, host: str, fits: bool) -> None:
    assert name_fits_host(name, host) is fits


def test_only_company_sites_count_among_a_mails_links() -> None:
    body = (
        "Book me at https://calendly.com/sam or https://cal.com/sam. Deck: https://docs.google.com/x"
        " Profile https://www.linkedin.com/in/sam, mail sam@gmail.com. We are https://acme.dev/about"
        " and www.acme.dev, see also https://news.acme.dev."
    )
    assert mail_sites(body) == ["acme.dev", "news.acme.dev"]


# ---------- the guess ----------


def test_a_free_mail_sender_is_guessed_from_the_site_the_mail_links() -> None:
    body = "Hi, I run Acme (https://acme.dev). We need launch content.\n--\nSam, https://x.com/sam"
    guess = guess_company(mail(body), verdict(company_name="Acme", company_url="acme.dev"))
    assert guess == Guess("Acme", "https://acme.dev", "the mail links it", ())
    assert guess.line() == "Our guess: Acme (acme.dev), as the mail links it."


def test_a_website_the_mail_never_shows_is_not_believed_and_the_name_is_searched() -> None:
    search = Search("https://www.linkedin.com/company/quiver", "https://quiver.dev/")
    guess = guess_company(
        mail("We build Quiver, an open-source vector database. Can you help us launch?"),
        verdict(company_name="Quiver", company_url="https://quiverdb.com"),
        search,
    )
    assert search.queries == ["Quiver official website"]
    assert (guess.name, guess.website) == ("Quiver", "https://quiver.dev")
    assert guess.why == "the mail names Quiver and a web search found its site"


def test_an_agency_writing_for_a_client_is_guessed_as_the_client_with_the_agency_kept() -> None:
    search = Search("https://acme.dev")
    guess = guess_company(
        mail("We represent Acme and want a launch.", "Jo <jo@bigagency.com>"),
        verdict(company_name="Acme"),
        search,
    )
    assert (guess.website, guess.others) == ("https://acme.dev", ("bigagency.com",))


def test_with_no_fitting_site_the_mails_own_site_is_the_guess_under_its_own_name() -> None:
    guess = guess_company(
        mail("We represent Acme.", "Jo <jo@bigagency.com>"), verdict(company_name="Acme"), None
    )
    assert (guess.name, guess.website) == ("Bigagency", "https://bigagency.com")
    assert "the mail also names Acme, which does not look like it" in guess.why


def test_a_mail_that_shows_nothing_says_so_and_a_failed_search_is_only_a_weaker_guess() -> None:
    nothing = guess_company(mail("Can we talk about content?"), verdict(), Search())
    assert nothing.website == "" and "was sent from gmail.com" in nothing.why
    assert nothing.line().startswith("We could not tell the company")
    down = Search(fail=True)
    named = guess_company(mail("We are Quiver."), verdict(company_name="Quiver"), down)
    assert named.website == "" and len(down.queries) == 1
    assert named.why == "the mail names Quiver, but no website for it was found"


def result(label: Label, v: Verdict | None, decided: int = 2) -> SortResult:
    return SortResult(label, decided, "held", "hold", verdict=v)  # type: ignore[arg-type]


def test_only_mail_that_could_be_a_lead_is_asked_about() -> None:
    assert could_be_lead(result(Label.LEAD, verdict()))
    assert could_be_lead(result(Label.NOT_SURE, verdict(label="not_sure")))
    assert could_be_lead(result(Label.NOT_SURE, None, 3))  # the model could not be read
    pitch = verdict(label="selling_to_us", wants_services=False, confidence=0.4)
    assert not could_be_lead(result(Label.NOT_SURE, pitch, 3))
    assert not could_be_lead(result(Label.PARTNER_ASK, verdict(label="partner_ask")))
    assert not could_be_lead(result(Label.EXISTING_LEAD, None, 1))


def test_the_question_carries_the_mail_and_guess_and_reads_back_only_what_is_safe() -> None:
    guess = Guess("Acme", "https://acme.dev", "the mail links it")
    back = review_of_metadata(review_metadata(MAIL, guess))
    assert back == Review(MAIL, Guess("Acme", "https://acme.dev"))
    assert review_of_metadata({"event_type": "studio1_lead", "event_payload": {}}) is None
    assert review_of_metadata({"event_type": "studio1_mail_review", "event_payload": {}}) is None
    social = {"mail_id": MAIL, "name": "Sam", "website": "https://linkedin.com/in/sam"}
    read = review_of_metadata({"event_type": "studio1_mail_review", "event_payload": social})
    assert read == Review(MAIL, Guess())


# ---------- the founder's answer ----------


@pytest.mark.parametrize(
    ("text", "answer"),
    [
        ("yes", Answer("lead")),
        ("Yes!", Answer("lead")),
        ("yep, go ahead", None),  # not one of the exact answers: said nothing
        ("go ahead", Answer("lead")),
        ("it's a lead", Answer("lead")),
        (":+1:", Answer("lead")),
        ("no", Answer("not_lead")),
        ("Not a lead.", Answer("not_lead")),
        ("spam", Answer("not_lead")),
        ("no idea, ask Amitesh", None),
        ("acme.dev", Answer("lead", "https://acme.dev")),
        ("no, it's https://www.acme.dev/about", Answer("lead", "https://acme.dev")),
        ("Acme Labs, acmelabs.io", Answer("lead", "https://acmelabs.io", "Acme Labs")),
        ("use acme.dev instead", Answer("lead", "https://acme.dev")),
        ("could it be acme.dev?", None),
        ("acme.dev or acme.io", None),
        ("they build it with node.js", None),
        ("I looked at acme.dev and their blog and I think it is the right one for us", None),
        ("", None),
    ],
)
def test_only_a_clear_answer_counts(text: str, answer: Answer | None) -> None:
    assert parse_answer(text) == answer


def test_a_website_as_slack_sends_it_is_read() -> None:
    text = plain_from_slack("<http://acme.dev|acme.dev>")
    assert parse_answer(text) == Answer("lead", "https://acme.dev")


# ---------- what an answer does ----------


def held_mail(**fields: Any) -> dict[str, Any]:
    base = {
        "id": MAIL,
        "from_address": "sam@gmail.com",
        "from_name": "Sam Rivera",
        "subject": "Launch help",
        "excerpt": "We need launch content for Acme.",
        "status": "sorted",
        "held": True,
        "org_id": None,
        "reason": "the sender is not at the website the mail names (acme.dev)",
    }
    return {**base, **fields}


GUESS = Review(MAIL, Guess("Acme", "https://acme.dev"))


def setup(*orgs: dict[str, Any], **mail_fields: Any) -> FakeSupabase:
    fake = FakeSupabase()
    fake.sorted = [held_mail(**mail_fields)]
    fake.orgs = list(orgs)
    return fake


def test_yes_makes_the_guess_a_lead_and_starts_its_research_in_the_thread() -> None:
    fake = setup()
    decision = decide(db_for(fake), GUESS, Answer("lead"), MEMBER, THREAD)
    assert (decision.outcome, decision.org_id, decision.name, decision.host) == (
        "lead",
        ORG,
        "Acme",
        "acme.dev",
    )
    assert decision.text.startswith("Made *Acme* (acme.dev) a lead.")
    (org,) = fake.calls("POST", "rest/v1/outreach_orgs")
    assert org["name"] == "Acme" and org["website"] == "https://acme.dev"
    assert org["domain"] == "acme.dev" and org["created_by"] == f"slack:{MEMBER}"
    (contact,) = fake.calls("POST", "rest/v1/outreach_contacts")
    assert contact["email"] == "sam@gmail.com" and contact["name"] == "Sam Rivera"
    (event,) = fake.calls("POST", "rest/v1/agent_events")
    assert event["kind"] == EventKind.LEAD_CREATED.value and event["org_id"] == ORG
    assert event["created_by"] == f"slack:{MEMBER}"
    assert event["payload"]["slack_thread"] == THREAD
    assert event["payload"]["contact_name"] == "Sam Rivera"
    # Claimed first (held off, no lead yet), then tied to the new lead.
    claim, link = fake.calls("PATCH", "rest/v1/inbound_mail")
    assert claim["held"] is False and claim["org_id"] is None and claim["decided_by"] == "person"
    assert link["org_id"] == ORG and MEMBER in link["reason"]
    assert fake.sorted[0]["org_id"] == ORG and fake.sorted[0]["held"] is False


def test_a_website_answer_makes_that_company_the_lead_under_the_name_given() -> None:
    fake = setup()
    answer = Answer("lead", "https://acmelabs.io", "Acme Labs")
    decision = decide(db_for(fake), GUESS, answer, MEMBER, THREAD)
    assert decision.outcome == "lead"
    (org,) = fake.calls("POST", "rest/v1/outreach_orgs")
    assert (org["name"], org["domain"]) == ("Acme Labs", "acmelabs.io")
    # Without a name, another site is named after itself, not after the guess.
    other = setup()
    decide(db_for(other), GUESS, Answer("lead", "https://quiver.dev"), MEMBER, THREAD)
    assert other.calls("POST", "rest/v1/outreach_orgs")[0]["name"] == "Quiver"


def test_no_marks_the_mail_not_a_lead_and_makes_nothing() -> None:
    fake = setup()
    decision = decide(db_for(fake), GUESS, Answer("not_lead"), MEMBER, THREAD)
    assert decision.outcome == "not_lead"
    (settled,) = fake.calls("PATCH", "rest/v1/inbound_mail")
    assert settled["held"] is False and settled["org_id"] is None
    assert settled["reason"] == f"Not a lead, said {MEMBER} in Slack."
    assert fake.calls("POST", "rest/v1/outreach_orgs") == []
    assert fake.calls("POST", "rest/v1/agent_events") == []


@pytest.mark.parametrize(
    ("fields", "text"),
    [
        ({"held": False}, ALREADY),  # decided on the dashboard first
        ({"org_id": ORG}, ALREADY),
        ({"status": "sorting"}, GONE),
    ],
)
def test_a_mail_already_decided_or_gone_changes_nothing(fields: dict[str, Any], text: str) -> None:
    fake = setup(**fields)
    decision = decide(db_for(fake), GUESS, Answer("lead"), MEMBER, THREAD)
    assert (decision.outcome, decision.text) == ("none", text)
    assert [r for r in fake.requests if r[0] != "GET"] == []
    gone = FakeSupabase()
    assert decide(db_for(gone), GUESS, Answer("lead"), MEMBER, THREAD).text == GONE


def test_a_guess_without_a_website_or_a_social_site_asks_for_the_real_one() -> None:
    fake = setup()
    unknown = decide(db_for(fake), Review(MAIL, Guess()), Answer("lead"), MEMBER, THREAD)
    assert unknown.outcome == "none" and "Reply with it" in unknown.text
    social = decide(
        db_for(fake), GUESS, Answer("lead", "https://linkedin.com/company/acme"), MEMBER, THREAD
    )
    assert social.outcome == "none" and "not a company's own website" in social.text
    assert [r for r in fake.requests if r[0] != "GET"] == []


def test_a_company_that_is_already_a_lead_gets_the_mail_and_nothing_new() -> None:
    lead = {"id": ORG, "name": "Acme", "domain": "acme.dev", "source": "inbound_call"}
    fake = setup(lead)
    decision = decide(db_for(fake), GUESS, Answer("lead"), MEMBER, THREAD)
    assert (decision.outcome, decision.org_id) == ("added", ORG)
    (settled,) = fake.calls("PATCH", "rest/v1/inbound_mail")
    assert settled["org_id"] == ORG
    assert fake.calls("POST", "rest/v1/outreach_orgs") == []
    assert fake.calls("POST", "rest/v1/agent_events") == []


def test_a_company_in_outreach_or_clients_is_left_alone() -> None:
    prospect = {"id": ORG, "name": "Acme", "domain": "acme.dev", "source": "outbound"}
    fake = setup(prospect)
    decision = decide(db_for(fake), GUESS, Answer("lead"), MEMBER, THREAD)
    assert decision.outcome == "none" and "already in Outreach or Clients" in decision.text
    assert [r for r in fake.requests if r[0] != "GET"] == []


class FailingOrgs(FakeSupabase):
    """Refuses to make the lead, as a database error would."""

    def handle(self, request: Any) -> Any:
        import httpx

        if request.method == "POST" and request.url.path.endswith("outreach_orgs"):
            self.requests.append((request.method, request.url.path.lstrip("/"), {}, None))
            return httpx.Response(500, json={"message": "boom"})
        return super().handle(request)


def test_a_lead_that_cannot_be_made_puts_the_mail_back_on_hold() -> None:
    fake = FailingOrgs()
    fake.sorted = [held_mail()]
    with pytest.raises(QueueError):
        decide(db_for(fake), GUESS, Answer("lead"), MEMBER, THREAD)
    claim, back = fake.calls("PATCH", "rest/v1/inbound_mail")
    assert claim["held"] is False and back["held"] is True
    assert back["reason"] == held_mail()["reason"]
    assert fake.sorted[0]["held"] is True and fake.calls("POST", "rest/v1/agent_events") == []


class FailingEvents(FakeSupabase):
    def handle(self, request: Any) -> Any:
        import httpx

        if request.method == "POST" and request.url.path.endswith("agent_events"):
            return httpx.Response(500, json={"message": "boom"})
        return super().handle(request)


def test_a_lead_whose_research_cannot_be_queued_says_so() -> None:
    fake = FailingEvents()
    fake.sorted = [held_mail()]
    decision = decide(db_for(fake), GUESS, Answer("lead"), MEMBER, THREAD)
    assert decision.outcome == "lead" and "Start it from the lead page" in decision.text
