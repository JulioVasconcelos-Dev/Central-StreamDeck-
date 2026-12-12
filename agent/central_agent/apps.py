"""App launcher for Central Agent."""

import asyncio
import logging
import os
import shlex
import subprocess
from dataclasses import dataclass
from typing import Dict, List, Optional

from .config import get_config

logger = logging.getLogger(__name__)


@dataclass
class AppDef:
    id: str
    name: str
    icon: str
    command: str
    args: str = ""

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "icon": self.icon,
        }


class AppLauncher:
    """Launches applications on the PC."""

    def __init__(self):
        self._apps: Dict[str, AppDef] = {}
        self._load_definitions()

    def _load_definitions(self) -> None:
        """Load app definitions from config."""
        config = get_config()
        for defn in config.apps.definitions:
            self._apps[defn.id] = AppDef(
                id=defn.id,
                name=defn.name,
                icon=defn.icon,
                command=defn.command,
                args=defn.args,
            )
        logger.info("Loaded %d app definitions", len(self._apps))

    def list_apps(self) -> List[AppDef]:
        """Return all app definitions."""
        return list(self._apps.values())

    def get_app(self, app_id: str) -> Optional[AppDef]:
        """Get app definition by ID."""
        return self._apps.get(app_id)

    async def launch(self, app_id: str) -> bool:
        """Launch an app by ID. Returns True on success."""
        app = self._apps.get(app_id)
        if not app:
            logger.warning("App not found: %s", app_id)
            return False

        try:
            # Expand environment variables
            cmd = os.path.expandvars(app.command)
            args = os.path.expandvars(app.args) if app.args else ""

            # Build full command
            if args:
                full_cmd = f"{cmd} {args}"
            else:
                full_cmd = cmd

            logger.info("Launching: %s", full_cmd)

            # Use shell=True on Windows for 'start' command and PATH resolution
            proc = await asyncio.create_subprocess_shell(
                full_cmd,
                stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.DEVNULL,
            )
            # Don't wait - fire and forget for GUI apps
            return True

        except Exception as e:
            logger.error("Failed to launch %s: %s", app_id, e)
            return False

    def add_app(self, app: AppDef) -> None:
        """Add or update an app definition (runtime only)."""
        self._apps[app.id] = app

    def remove_app(self, app_id: str) -> bool:
        """Remove an app definition (runtime only)."""
        if app_id in self._apps:
            del self._apps[app_id]
            return True
        return False


# Singleton
_launcher: Optional[AppLauncher] = None


def get_app_launcher() -> AppLauncher:
    global _launcher
    if _launcher is None:
        _launcher = AppLauncher()
    return _launcher