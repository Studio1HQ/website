-- Free-form asks: a person on the team asks the agent for something on a lead
-- in their own words ("on slide 4, lead with the ranking result"), from the
-- lead page or by mentioning the agent in the lead's Slack thread.
--
-- It is one more event kind in the queue. The payload keys are `ask` (the
-- text) and `asker` ("founder" or "team", set by the server, so the agent
-- leaves prices and terms alone for anyone but a founder).
--
-- Nothing else changes: the worker's grants on this table are per column
-- and already cover it.

alter table public.agent_events
  drop constraint if exists agent_events_kind_check;

alter table public.agent_events
  add constraint agent_events_kind_check
  check (kind in (
    'lead_created', 'call_notes_added', 'founder_answers', 'proposal_sent',
    'reply_received', 'won', 'lost', 'ask'
  ));
