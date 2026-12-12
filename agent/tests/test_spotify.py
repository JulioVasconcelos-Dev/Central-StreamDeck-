"""Tests for Spotify module."""

import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from central_agent.spotify import SpicetifyClient, Track, SpotifyState, SpicetifyError


class TestSpicetifyClient:
    @pytest.fixture
    def client(self):
        with patch("central_agent.spotify.shutil.which", return_value="/fake/spicetify"):
            with patch("pathlib.Path.is_file", return_value=True):
                return SpicetifyClient(cli_path="spicetify")

    @pytest.mark.asyncio
    async def test_status_playing(self, client):
        mock_output = json.dumps({
            "playing": True,
            "track": {
                "id": "track123",
                "name": "Test Song",
                "artist": "Test Artist",
                "album": "Test Album",
                "albumArt": "https://example.com/art.jpg",
                "duration": 200000,
            },
            "position": 50000,
            "duration": 200000,
        })

        with patch.object(client, "_run", new_callable=AsyncMock) as mock_run:
            mock_run.return_value = mock_output
            state = await client.status()

        assert state.playing is True
        assert state.track is not None
        assert state.track.id == "track123"
        assert state.track.name == "Test Song"
        assert state.position_ms == 50000
        assert state.duration_ms == 200000

    @pytest.mark.asyncio
    async def test_status_paused_no_track(self, client):
        mock_output = json.dumps({
            "playing": False,
            "track": None,
            "position": 0,
            "duration": 0,
        })

        with patch.object(client, "_run", new_callable=AsyncMock) as mock_run:
            mock_run.return_value = mock_output
            state = await client.status()

        assert state.playing is False
        assert state.track is None
        assert state.position_ms == 0

    @pytest.mark.asyncio
    async def test_status_invalid_json_returns_last_state(self, client):
        # First call succeeds
        with patch.object(client, "_run", new_callable=AsyncMock) as mock_run:
            mock_run.return_value = json.dumps({
                "playing": True,
                "track": {"id": "t1", "name": "Song", "artist": "A", "album": "Al", "albumArt": "", "duration": 1000},
                "position": 100,
                "duration": 1000,
            })
            state1 = await client.status()

        # Second call fails
        with patch.object(client, "_run", new_callable=AsyncMock) as mock_run:
            mock_run.return_value = "not json"
            state2 = await client.status()

        # Should return last known state
        assert state2.playing is True
        assert state2.track.id == "t1"

    @pytest.mark.asyncio
    async def test_play_calls_cli(self, client):
        with patch.object(client, "_run", new_callable=AsyncMock) as mock_run:
            await client.play()
            mock_run.assert_called_once_with("play")

    @pytest.mark.asyncio
    async def test_pause_calls_cli(self, client):
        with patch.object(client, "_run", new_callable=AsyncMock) as mock_run:
            await client.pause()
            mock_run.assert_called_once_with("pause")

    @pytest.mark.asyncio
    async def test_next_calls_cli(self, client):
        with patch.object(client, "_run", new_callable=AsyncMock) as mock_run:
            await client.next()
            mock_run.assert_called_once_with("next")

    @pytest.mark.asyncio
    async def test_prev_calls_cli(self, client):
        with patch.object(client, "_run", new_callable=AsyncMock) as mock_run:
            await client.prev()
            mock_run.assert_called_once_with("prev")

    @pytest.mark.asyncio
    async def test_seek_percent(self, client):
        with patch.object(client, "_run", new_callable=AsyncMock) as mock_run:
            await client.seek_percent(0.5)
            mock_run.assert_called_once_with("seek", "50.0%")

    @pytest.mark.asyncio
    async def test_seek_ms(self, client):
        with patch.object(client, "_run", new_callable=AsyncMock) as mock_run:
            await client.seek(123456)
            mock_run.assert_called_once_with("seek", "123456")

    @pytest.mark.asyncio
    async def test_run_failure_raises(self, client):
        with patch("asyncio.create_subprocess_exec") as mock_exec:
            mock_proc = AsyncMock()
            mock_proc.communicate.return_value = (b"", b"Command failed")
            mock_proc.returncode = 1
            mock_exec.return_value = mock_proc

            with pytest.raises(SpicetifyError):
                await client._run("status")


class TestTrack:
    def test_to_dict(self):
        track = Track(
            id="123",
            name="Song",
            artist="Artist",
            album="Album",
            art_url="http://art.jpg",
            duration_ms=180000,
        )
        d = track.to_dict()
        assert d["id"] == "123"
        assert d["name"] == "Song"
        assert d["artUrl"] == "http://art.jpg"
        assert d["durationMs"] == 180000