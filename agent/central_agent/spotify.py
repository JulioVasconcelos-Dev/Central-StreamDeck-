"""Spicetify CLI wrapper for Spotify control."""

import asyncio
import json
import logging
import shutil
from dataclasses import dataclass
from typing import Optional
from pathlib import Path

from .config import get_config

logger = logging.getLogger(__name__)


@dataclass
class Track:
    id: str
    name: str
    artist: str
    album: str
    art_url: str
    duration_ms: int

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "artist": self.artist,
            "album": self.album,
            "artUrl": self.art_url,
            "durationMs": self.duration_ms,
        }


@dataclass
class SpotifyState:
    playing: bool
    track: Optional[Track]
    position_ms: int
    duration_ms: int


class SpicetifyError(Exception):
    """Raised when Spicetify command fails."""
    pass


class SpicetifyClient:
    """Async wrapper around Spicetify CLI."""

    def __init__(self, cli_path: Optional[str] = None):
        self.cli_path = cli_path or get_config().spotify.cli_path
        self._cli_resolved = self._resolve_cli()
        self._last_state: Optional[SpotifyState] = None

    def _resolve_cli(self) -> Path:
        """Resolve Spicetify CLI path."""
        # Try direct path
        path = Path(self.cli_path)
        if path.is_file():
            return path.resolve()

        # Try in PATH
        which = shutil.which(self.cli_path)
        if which:
            return Path(which)

        # Common Windows locations
        common_paths = [
            Path.home() / "spicetify" / "spicetify.exe",
            Path.home() / ".spicetify" / "spicetify.exe",
            Path("C:/Program Files/Spicetify/spicetify.exe"),
            Path("C:/Program Files (x86)/Spicetify/spicetify.exe"),
        ]
        for p in common_paths:
            if p.is_file():
                return p

        raise SpicetifyError(
            f"Spicetify CLI not found at '{self.cli_path}'. "
            "Install Spicetify or set spotify.cli_path in config.yaml"
        )

    async def _run(self, *args: str) -> str:
        """Run Spicetify command and return stdout."""
        cmd = [str(self._cli_resolved), *args]
        logger.debug("Running: %s", " ".join(cmd))

        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await proc.communicate()

        if proc.returncode != 0:
            err = stderr.decode().strip()
            logger.warning("Spicetify failed (%d): %s", proc.returncode, err)
            raise SpicetifyError(f"Command failed: {err}")

        return stdout.decode().strip()

    async def status(self) -> SpotifyState:
        """Get current playback state."""
        try:
            output = await self._run("status")
            data = json.loads(output)

            track = None
            if data.get("track"):
                t = data["track"]
                track = Track(
                    id=t.get("id", ""),
                    name=t.get("name", "Unknown"),
                    artist=t.get("artist", "Unknown"),
                    album=t.get("album", "Unknown"),
                    art_url=t.get("albumArt", ""),
                    duration_ms=int(t.get("duration", 0)),
                )

            state = SpotifyState(
                playing=data.get("playing", False),
                track=track,
                position_ms=int(data.get("position", 0)),
                duration_ms=int(data.get("duration", 0)),
            )
            self._last_state = state
            return state

        except (json.JSONDecodeError, KeyError, ValueError) as e:
            logger.warning("Failed to parse Spicetify status: %s", e)
            # Return last known state or empty
            return self._last_state or SpotifyState(False, None, 0, 0)
        except SpicetifyError:
            # Return last known state on error
            return self._last_state or SpotifyState(False, None, 0, 0)

    async def play(self) -> None:
        """Play/pause toggle."""
        await self._run("play")
        self._last_state = None  # Invalidate cache

    async def pause(self) -> None:
        """Pause playback."""
        await self._run("pause")
        self._last_state = None

    async def next(self) -> None:
        """Next track."""
        await self._run("next")
        self._last_state = None

    async def prev(self) -> None:
        """Previous track."""
        await self._run("prev")
        self._last_state = None

    async def seek(self, position_ms: int) -> None:
        """Seek to position in milliseconds."""
        # Spicetify accepts percentage or ms
        await self._run("seek", str(position_ms))
        self._last_state = None

    async def seek_percent(self, percent: float) -> None:
        """Seek to percentage (0.0 - 1.0)."""
        await self._run("seek", f"{percent * 100:.1f}%")
        self._last_state = None

    def is_available(self) -> bool:
        """Check if Spicetify CLI is available."""
        return self._cli_resolved.is_file()


# Singleton instance
_client: Optional[SpicetifyClient] = None


def get_spotify_client() -> SpicetifyClient:
    """Get or create Spicetify client singleton."""
    global _client
    if _client is None:
        _client = SpicetifyClient()
    return _client