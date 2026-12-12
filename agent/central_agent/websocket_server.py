"""WebSocket server for Central Agent."""

import asyncio
import json
import logging
import random
import secrets
import time
from dataclasses import dataclass, field
from typing import Dict, Optional, Set, Callable, Awaitable

import websockets
from websockets.server import WebSocketServerProtocol

from .config import get_config
from .spotify import get_spotify_client, SpotifyState
from .apps import get_app_launcher, AppDef
from .monitor import get_system_monitor, SystemStats

logger = logging.getLogger(__name__)


# Message types
class ClientMsgType:
    AUTH = "auth"
    SPOTIFY_PLAY = "spotify:play"
    SPOTIFY_PAUSE = "spotify:pause"
    SPOTIFY_NEXT = "spotify:next"
    SPOTIFY_PREV = "spotify:prev"
    SPOTIFY_SEEK = "spotify:seek"
    APP_LAUNCH = "app:launch"
    MONITOR_SUBSCRIBE = "monitor:subscribe"
    PING = "ping"


class ServerMsgType:
    AUTH_OK = "auth:ok"
    AUTH_FAIL = "auth:fail"
    SPOTIFY_STATE = "spotify:state"
    SPOTIFY_TRACK = "spotify:track"
    APPS_LIST = "apps:list"
    MONITOR_DATA = "monitor:data"
    ERROR = "error"
    PONG = "pong"


@dataclass
class Session:
    websocket: WebSocketServerProtocol
    session_id: str
    authenticated: bool = False
    monitor_subscribed: bool = False
    monitor_task: Optional[asyncio.Task] = None
    last_pong: float = field(default_factory=time.time)


class WebSocketServer:
    """WebSocket server with PIN authentication and message routing."""

    def __init__(self):
        self.config = get_config()
        self.sessions: Dict[str, Session] = {}  # session_id -> Session
        self.pin: Optional[str] = None
        self.pin_expires: float = 0
        self.pin_attempts: Dict[str, int] = {}  # IP -> attempts
        self.ban_until: Dict[str, float] = {}   # IP -> timestamp
        self._spotify_poll_task: Optional[asyncio.Task] = None
        self._last_track_id: Optional[str] = None

    def generate_pin(self) -> str:
        """Generate new 6-digit PIN."""
        pin = "".join(str(random.randint(0, 9)) for _ in range(self.config.auth.pin_length))
        self.pin = pin
        self.pin_expires = time.time() + self.config.auth.pin_ttl_seconds
        logger.info("New PIN generated: %s (expires in %ds)", pin, self.config.auth.pin_ttl_seconds)
        return pin

    def is_pin_valid(self, pin: str) -> bool:
        """Check if PIN is valid and not expired."""
        if not self.pin or time.time() > self.pin_expires:
            return False
        return secrets.compare_digest(pin, self.pin)

    def get_client_ip(self, websocket: WebSocketServerProtocol) -> str:
        """Extract client IP from websocket."""
        # websockets doesn't expose remote_address directly in all versions
        try:
            return websocket.remote_address[0] if websocket.remote_address else "unknown"
        except Exception:
            return "unknown"

    def check_rate_limit(self, ip: str) -> bool:
        """Check if IP is rate limited."""
        if ip in self.ban_until and time.time() < self.ban_until[ip]:
            return False
        if ip in self.ban_until:
            del self.ban_until[ip]
            if ip in self.pin_attempts:
                del self.pin_attempts[ip]
        return True

    def record_failed_attempt(self, ip: str) -> None:
        """Record failed PIN attempt."""
        self.pin_attempts[ip] = self.pin_attempts.get(ip, 0) + 1
        if self.pin_attempts[ip] >= self.config.auth.max_attempts:
            self.ban_until[ip] = time.time() + self.config.auth.ban_duration_seconds
            logger.warning("IP %s banned for %ds (too many failed attempts)",
                          ip, self.config.auth.ban_duration_seconds)

    def verify_origin(self, origin: Optional[str]) -> bool:
        """Verify request origin against allowed list."""
        if not origin:
            return False
        allowed = self.config.server.allowed_origins
        if not allowed:
            return True  # No restriction configured
        return origin in allowed

    async def handle_connection(self, websocket: WebSocketServerProtocol) -> None:
        """Handle incoming WebSocket connection."""
        session_id = secrets.token_urlsafe(16)
        session = Session(websocket=websocket, session_id=session_id)
        self.sessions[session_id] = session

        client_ip = self.get_client_ip(websocket)
        logger.info("New connection: %s from %s", session_id, client_ip)

        try:
            # Send apps list immediately (unauthenticated, read-only)
            await self.send_apps_list(websocket)

            async for message in websocket:
                await self.handle_message(session, message)

        except websockets.exceptions.ConnectionClosed:
            logger.info("Connection closed: %s", session_id)
        except Exception as e:
            logger.error("Error in connection %s: %s", session_id, e)
        finally:
            await self.cleanup_session(session)

    async def handle_message(self, session: Session, message: str) -> None:
        """Route incoming message to handler."""
        try:
            data = json.loads(message)
        except json.JSONDecodeError:
            await self.send_error(session, "Invalid JSON")
            return

        msg_type = data.get("type")
        if not msg_type:
            await self.send_error(session, "Missing message type")
            return

        # Auth required for all except ping
        if msg_type != ClientMsgType.PING and not session.authenticated:
            await self.send_error(session, "Not authenticated")
            return

        # Route to handler
        handler = getattr(self, f"_handle_{msg_type.replace(':', '_')}", None)
        if handler:
            await handler(session, data)
        else:
            await self.send_error(session, f"Unknown message type: {msg_type}")

    async def _handle_auth(self, session: Session, data: dict) -> None:
        """Handle PIN authentication."""
        pin = data.get("pin", "")
        client_ip = self.get_client_ip(session.websocket)

        if not self.check_rate_limit(client_ip):
            await self.send_error(session, "Too many attempts, try again later")
            return

        if self.is_pin_valid(pin):
            session.authenticated = True
            if client_ip in self.pin_attempts:
                del self.pin_attempts[client_ip]
            await self._send(session.websocket, {
                "type": ServerMsgType.AUTH_OK,
                "sessionId": session.session_id,
            })
            logger.info("Auth successful: %s from %s", session.session_id, client_ip)

            # Start Spotify polling if enabled
            if self.config.spotify.enabled:
                await self._start_spotify_polling()
        else:
            self.record_failed_attempt(client_ip)
            await self._send(session.websocket, {
                "type": ServerMsgType.AUTH_FAIL,
                "reason": "Invalid or expired PIN",
            })
            logger.warning("Auth failed from %s (attempt %d)", client_ip,
                          self.pin_attempts.get(client_ip, 1))

    async def _handle_spotify_play(self, session: Session, data: dict) -> None:
        spotify = get_spotify_client()
        await spotify.play()
        await self._broadcast_spotify_state()

    async def _handle_spotify_pause(self, session: Session, data: dict) -> None:
        spotify = get_spotify_client()
        await spotify.pause()
        await self._broadcast_spotify_state()

    async def _handle_spotify_next(self, session: Session, data: dict) -> None:
        spotify = get_spotify_client()
        await spotify.next()
        await self._broadcast_spotify_state()

    async def _handle_spotify_prev(self, session: Session, data: dict) -> None:
        spotify = get_spotify_client()
        await spotify.prev()
        await self._broadcast_spotify_state()

    async def _handle_spotify_seek(self, session: Session, data: dict) -> None:
        position = data.get("position", 0)  # 0-1 float
        spotify = get_spotify_client()
        await spotify.seek_percent(max(0.0, min(1.0, position)))
        await self._broadcast_spotify_state()

    async def _handle_app_launch(self, session: Session, data: dict) -> None:
        app_id = data.get("id")
        if not app_id:
            await self.send_error(session, "Missing app id")
            return

        launcher = get_app_launcher()
        success = await launcher.launch(app_id)
        if not success:
            await self.send_error(session, f"Failed to launch app: {app_id}")

    async def _handle_monitor_subscribe(self, session: Session, data: dict) -> None:
        if not self.config.monitor.enabled:
            await self.send_error(session, "Monitoring disabled")
            return

        interval = data.get("intervalMs", self.config.monitor.interval_seconds * 1000)
        interval = max(1000, min(60000, interval))  # Clamp 1s-60s

        session.monitor_subscribed = True
        if session.monitor_task:
            session.monitor_task.cancel()

        session.monitor_task = asyncio.create_task(
            self._monitor_loop(session, interval / 1000)
        )
        logger.info("Monitor subscription: %s (interval=%dms)", session.session_id, interval)

    async def _handle_ping(self, session: Session, data: dict) -> None:
        session.last_pong = time.time()
        await self._send(session.websocket, {"type": ServerMsgType.PONG})

    async def _monitor_loop(self, session: Session, interval: float) -> None:
        """Send monitor data at interval."""
        monitor = get_system_monitor()
        try:
            while session.monitor_subscribed and session.websocket.open:
                stats = monitor.get_stats()
                await self._send(session.websocket, {
                    "type": ServerMsgType.MONITOR_DATA,
                    **monitor.to_dict(stats),
                })
                await asyncio.sleep(interval)
        except asyncio.CancelledError:
            pass
        except Exception as e:
            logger.error("Monitor loop error: %s", e)

    async def _start_spotify_polling(self) -> None:
        """Start background Spotify state polling."""
        if self._spotify_poll_task and not self._spotify_poll_task.done():
            return

        self._spotify_poll_task = asyncio.create_task(self._spotify_poll_loop())
        logger.info("Spotify polling started")

    async def _spotify_poll_loop(self) -> None:
        """Poll Spotify state and broadcast changes."""
        spotify = get_spotify_client()
        interval = self.config.spotify.poll_interval_seconds

        while True:
            try:
                await asyncio.sleep(interval)
                state = await spotify.status()
                await self._broadcast_spotify_state(state)
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error("Spotify poll error: %s", e)

    async def _broadcast_spotify_state(self, state: Optional[SpotifyState] = None) -> None:
        """Broadcast Spotify state to all authenticated sessions."""
        if state is None:
            spotify = get_spotify_client()
            state = await spotify.status()

        # Track change detection
        track_id = state.track.id if state.track else None
        is_new_track = track_id != self._last_track_id
        self._last_track_id = track_id

        msg_state = {
            "type": ServerMsgType.SPOTIFY_STATE,
            "playing": state.playing,
            "position": state.position_ms / state.duration_ms if state.duration_ms > 0 else 0,
            "duration": state.duration_ms,
        }
        if state.track:
            msg_state["track"] = state.track.to_dict()

        # Send state to all authed sessions
        for session in self.sessions.values():
            if session.authenticated and session.websocket.open:
                await self._send(session.websocket, msg_state)

        # Send track change event separately
        if is_new_track and state.track:
            msg_track = {
                "type": ServerMsgType.SPOTIFY_TRACK,
                "track": state.track.to_dict(),
            }
            for session in self.sessions.values():
                if session.authenticated and session.websocket.open:
                    await self._send(session.websocket, msg_track)

    async def send_apps_list(self, websocket: WebSocketServerProtocol) -> None:
        """Send app definitions list."""
        launcher = get_app_launcher()
        apps = [app.to_dict() for app in launcher.list_apps()]
        await self._send(websocket, {
            "type": ServerMsgType.APPS_LIST,
            "apps": apps,
        })

    async def send_error(self, session: Session, message: str) -> None:
        """Send error message."""
        await self._send(session.websocket, {
            "type": ServerMsgType.ERROR,
            "message": message,
        })

    async def _send(self, websocket: WebSocketServerProtocol, data: dict) -> None:
        """Send JSON message with error handling."""
        try:
            await websocket.send(json.dumps(data))
        except websockets.exceptions.ConnectionClosed:
            pass
        except Exception as e:
            logger.debug("Send error: %s", e)

    async def cleanup_session(self, session: Session) -> None:
        """Clean up session resources."""
        if session.monitor_task:
            session.monitor_task.cancel()
            try:
                await session.monitor_task
            except asyncio.CancelledError:
                pass

        if session.session_id in self.sessions:
            del self.sessions[session.session_id]

        logger.debug("Session cleaned up: %s", session.session_id)

    async def start(self) -> None:
        """Start WebSocket server."""
        self.generate_pin()  # Initial PIN

        server = await websockets.serve(
            self.handle_connection,
            self.config.server.host,
            self.config.server.port,
            ping_interval=self.config.server.ping_interval,
            ping_timeout=self.config.server.ping_timeout,
            max_size=self.config.server.max_message_size,
            process_request=self._check_origin,
        )

        logger.info("WebSocket server started on %s:%d",
                   self.config.server.host, self.config.server.port)
        logger.info("PIN: %s", self.pin)

        await server.wait_closed()

    def _check_origin(self, request_headers, path) -> Optional[tuple]:
        """Verify origin during WebSocket handshake."""
        origin = request_headers.get("Origin")
        if not self.verify_origin(origin):
            logger.warning("Origin rejected: %s", origin)
            return (403, {}, b"Forbidden: Origin not allowed")
        return None


# Global server instance
_server: Optional[WebSocketServer] = None


def get_server() -> WebSocketServer:
    global _server
    if _server is None:
        _server = WebSocketServer()
    return _server