"""Tests for Apps module."""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from central_agent.apps import AppLauncher, AppDef


class TestAppLauncher:
    @pytest.fixture
    def launcher(self):
        with patch("central_agent.apps.get_config") as mock_config:
            mock_config.return_value.apps.definitions = [
                MagicMock(id="chrome", name="Chrome", icon="🌐", command="chrome", args=""),
                MagicMock(id="vscode", name="VS Code", icon="💻", command="code", args=""),
            ]
            return AppLauncher()

    def test_list_apps(self, launcher):
        apps = launcher.list_apps()
        assert len(apps) == 2
        assert apps[0].id == "chrome"
        assert apps[1].id == "vscode"

    def test_get_app_exists(self, launcher):
        app = launcher.get_app("chrome")
        assert app is not None
        assert app.name == "Chrome"

    def test_get_app_not_exists(self, launcher):
        app = launcher.get_app("nonexistent")
        assert app is None

    @pytest.mark.asyncio
    async def test_launch_success(self, launcher):
        with patch("asyncio.create_subprocess_shell", new_callable=AsyncMock) as mock_shell:
            mock_proc = AsyncMock()
            mock_shell.return_value = mock_proc

            result = await launcher.launch("chrome")

            assert result is True
            mock_shell.assert_called_once()

    @pytest.mark.asyncio
    async def test_launch_not_found(self, launcher):
        result = await launcher.launch("nonexistent")
        assert result is False

    @pytest.mark.asyncio
    async def test_launch_exception_handled(self, launcher):
        with patch("asyncio.create_subprocess_shell", side_effect=OSError("failed")):
            result = await launcher.launch("chrome")
            assert result is False

    def test_add_app(self, launcher):
        new_app = AppDef(id="test", name="Test", icon="🧪", command="echo", args="hi")
        launcher.add_app(new_app)
        assert launcher.get_app("test") == new_app

    def test_remove_app(self, launcher):
        assert launcher.remove_app("chrome") is True
        assert launcher.get_app("chrome") is None
        assert launcher.remove_app("nonexistent") is False


class TestAppDef:
    def test_to_dict(self):
        app = AppDef(id="test", name="Test App", icon="⭐", command="cmd", args="args")
        d = app.to_dict()
        assert d == {"id": "test", "name": "Test App", "icon": "⭐"}