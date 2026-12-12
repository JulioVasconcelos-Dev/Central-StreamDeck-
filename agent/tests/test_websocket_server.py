"""Tests for WebSocket Server module."""

import json
import time
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import websockets

from central_agent.websocket_server import WebSocketServer, Session, ClientMsgType, ServerMsgType


class MockWebSocket:
    def __init__(self):
        self.sent_messages = []
        self.closed = False
        self.remote_address = ("127.0.0.1", 12345)

    async def send(self, data):
        self.sent_messages.append(json.loads(data))

    async def close(self):
        self.closed = True

    def __aiter__(self):
        return self

    async def __anext__(self):
        raise StopAsyncIteration


class TestWebSocketServer:
    @pytest.fixture
    def server(self):
        with patch("central_agent.websocket_server.get_config") as mock_config:
            cfg = MagicMock()
            cfg.server.host = "0.0.0.0"
            cfg.server.port = 8765
            cfg.server.allowed_origins = []
            cfg.server.ping_interval = 25
            cfg.server.ping_timeout = 10
            cfg.server.max_message_size = 1048576
            cfg.auth.pin_length = 6
            cfg.auth.pin_ttl_seconds = 300
            cfg.auth.max_attempts = 5
            cfg.auth.ban_duration_seconds = 60
            cfg.spotify.enabled = True
            cfg.spotify.poll_interval_seconds = 2
            cfg.monitor.enabled = True
            cfg.monitor.interval_seconds = 5
            mock_config.return_value = cfg
            return WebSocketServer()

    def test_generate_pin(self, server):
        pin = server.generate_pin()
        assert len(pin) == 6
        assert pin.isdigit()
        assert server.pin == pin
        assert server.pin_expires > time.time()

    def test_is_pin_valid(self, server):
        server.pin = "123456"
        server.pin_expires = time.time() + 100
        assert server.is_pin_valid("123456") is True
        assert server.is_pin_valid("654321") is False

    def test_is_pin_valid_expired(self, server):
        server.pin = "123456"
        server.pin_expires = time.time() - 100
        assert server.is_pin_valid("123456") is False

    def test_check_rate_limit(self, server):
        assert server.check_rate_limit("1.2.3.4") is True
        server.ban_until["1.2.3.4"] = time.time() + 100
        assert server.check_rate_limit("1.2.3.4") is False

    def test_record_failed_attempt(self, server):
        server.record_failed_attempt("1.2.3.4")
        assert server.pin_attempts["1.2.3.4"] == 1

        for _ in range(4):
            server.record_failed_attempt("1.2.3.4")
        assert "1.2.3.4" in server.ban_until

    @pytest.mark.asyncio
    async def test_handle_auth_success(self, server):
        ws = MockWebSocket()
        session = Session(websocket=ws, session_id="test-session")

        await server._handle_auth(session, {"pin": "123456"})

        assert session.authenticated is True
        assert len(ws.sent_messages) == 1
        assert ws.sent_messages[0]["type"] == ServerMsgType.AUTH_OK
        assert ws.sent_messages[0]["sessionId"] == "test-session"

    @pytest.mark.asyncio
    async def test_handle_auth_fail(self, server):
        ws = MockWebSocket()
        session = Session(websocket=ws, session_id="test-session")

        await server._handle_auth(session, {"pin": "wrong"})

        assert session.authenticated is False
        assert ws.sent_messages[0]["type"] == ServerMsgType.AUTH_FAIL

    @pytest.mark.asyncio
    async def test_handle_ping(self, server):
        ws = MockWebSocket()
        session = Session(websocket=ws, session_id="test-session", authenticated=True)

        await server._handle_ping(session, {})

        assert ws.sent_messages[-1]["type"] == ServerMsgType.PONG

    @pytest.mark.asyncio
    async def test_send_apps_list(self, server):
        ws = MockWebSocket()

        with patch("central_agent.websocket_server.get_app_launcher") as mock_launcher:
            mock_launcher.return_value.list_apps.return_value = [
                MagicMock(id="chrome", name="Chrome", icon="🌐", to_dict=lambda: {"id": "chrome", "name": "Chrome", "icon": "🌐"}),
            ]

            await server.send_apps_list(ws)

        assert ws.sent_messages[0]["type"] == ServerMsgType.APPS_LIST
        assert len(ws.sent_messages[0]["apps"]) == 1

    @pytest.mark.asyncio
    async def test_origin_verification_allowed(self, server):
        server.config.server.allowed_origins = ["https://example.com"]
        assert server.verify_origin("https://example.com") is True
        assert server.verify_origin("https://evil.com") is False

    @pytest.mark.asyncio
    async def test_origin_verification_none_configured(self, server):
        server.config.server.allowed_origins = []
        assert server.verify_origin("https://anything.com") is True
        assert server.verify_origin(None) is False


class TestSession:
    def test_session_creation(self):
        ws = MockWebSocket()
        session = Session(websocket=ws, session_id="abc123")
        assert session.session_id == "abc123"
        assert session.authenticated is False
        assert session.monitor_subscribed is False