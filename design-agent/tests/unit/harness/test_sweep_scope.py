"""A process serving one thread (a CLI `ask`) wakes only that thread's lead for what a restart
cut off; other threads' helpers and check-ins stay in the ledger for a run of their own."""

from __future__ import annotations

from typing import Any

from langgraph.store.memory import InMemoryStore

from design_agent.harness import events as ev
from design_agent.harness import ledger
from design_agent.middleware.background import BackgroundServices


class _Waker:
    async def wake(self, *_args: Any, **_kwargs: Any) -> None:
        return None

    def pending(self) -> int:
        return 0


async def _stale(store: InMemoryStore, key: str, thread_id: str) -> None:
    await store.aput(
        ledger.LEDGER, key, {"thread_id": thread_id, "status": "running", "alive_at": 0}
    )
    await store.aput(ledger.WAKEUP_LEDGER, f"w-{key}", {"thread_id": thread_id, "due_at": 0})


async def test_the_ledger_hands_over_only_this_processs_threads() -> None:
    store = InMemoryStore()
    await _stale(store, "h-mine", "lead-new")
    await _stale(store, "h-old", "lead-old")
    tasks: list[str] = []
    wakeups: list[str] = []

    async def on_task(key: str, _value: dict[str, Any]) -> None:
        tasks.append(key)

    async def on_wakeup(key: str, _value: dict[str, Any]) -> None:
        wakeups.append(key)

    found = await ledger.sweep(
        store, on_task=on_task, on_wakeup=on_wakeup, mine=lambda t: t == "lead-new"
    )
    assert (found, tasks, wakeups) == (2, ["h-mine"], ["w-h-mine"])
    assert await store.aget(ledger.LEDGER, "h-old") is not None
    assert await store.aget(ledger.WAKEUP_LEDGER, "w-h-old") is not None
    assert await store.aget(ledger.LEDGER, "h-mine") is None

    # A server (every thread) takes the rest.
    assert await ledger.sweep(store, on_task=on_task, on_wakeup=on_wakeup) == 2
    assert tasks == ["h-mine", "h-old"]


async def test_one_thread_services_publish_nothing_for_another_lead() -> None:
    store = InMemoryStore()
    await _stale(store, "h-old", "lead-old")
    await _stale(store, "h-mine", "lead-new")
    seen: list[ev.Event] = []
    unsubscribe = ev.BUS.subscribe(seen.append)
    services = BackgroundServices(waker=_Waker(), capture_target=lambda *_: None)  # type: ignore[arg-type]
    services.only_thread = "lead-new"
    try:
        assert services.mine("lead-new") and not services.mine("lead-old")
        await services.sweep(store)
    finally:
        unsubscribe()
        services.inbox.close()  # the sweep attached it to the shared bus
    interrupted = [e for e in seen if e.kind == ev.TASK_INTERRUPTED]
    assert [e.thread_id for e in interrupted] == ["lead-new"]
    assert await store.aget(ledger.LEDGER, "h-old") is not None
    assert BackgroundServices(waker=_Waker(), capture_target=lambda *_: None).mine("any")  # type: ignore[arg-type]
