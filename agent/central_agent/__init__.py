"""Central Agent package."""

__version__ = "0.1.0"

from .config import load_config, get_config
from .spotify import get_spotify_client, Track, SpotifyState
from .apps import get_app_launcher, AppDef
from .monitor import get_system_monitor, SystemStats
from .websocket_server import get_server

__all__ = [
    "load_config",
    "get_config",
    "get_spotify_client",
    "Track",
    "SpotifyState",
    "get_app_launcher",
    "AppDef",
    "get_system_monitor",
    "SystemStats",
    "get_server",
]