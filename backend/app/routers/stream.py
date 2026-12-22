"""Server-Sent Events (SSE) endpoint for real-time map & dashboard updates."""

import asyncio
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from app.services.realtime_bus import realtime_bus

router = APIRouter(tags=["Realtime Stream"])


@router.get("/live")
async def stream_live_updates(request: Request):
    """Stream real-time incident, resource, and optimization events over SSE."""

    async def event_generator():
        queue = realtime_bus.subscribe()
        try:
            yield 'data: {"type": "CONNECTED"}\n\n'
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield f"data: {msg}\n\n"
                except asyncio.TimeoutError:
                    yield 'data: {"type": "HEARTBEAT"}\n\n'
        finally:
            realtime_bus.unsubscribe(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
