"""Tests for Monitor module."""

from unittest.mock import MagicMock, patch

import pytest

from central_agent.monitor import SystemMonitor, SystemStats


class TestSystemMonitor:
    @pytest.fixture
    def monitor(self):
        with patch("central_agent.monitor.psutil.cpu_percent", return_value=42.5):
            with patch("central_agent.monitor.psutil.virtual_memory") as mock_mem:
                mock_mem.return_value = MagicMock(
                    percent=60.0,
                    used=8 * 1024**3,
                    total=16 * 1024**3,
                )
                return SystemMonitor()

    def test_get_stats_cpu_ram(self, monitor):
        stats = monitor.get_stats()

        assert stats.cpu_percent == 42.5
        assert stats.ram_percent == 60.0
        assert abs(stats.ram_used_gb - 8.0) < 0.01
        assert abs(stats.ram_total_gb - 16.0) < 0.01

    def test_to_dict(self, monitor):
        stats = SystemStats(
            cpu_percent=25.0,
            ram_percent=50.0,
            ram_used_gb=4.0,
            ram_total_gb=8.0,
            gpu_percent=30.0,
            gpu_name="RTX 3080",
            gpu_vram_used_mb=4096,
            gpu_vram_total_mb=10240,
        )
        d = monitor.to_dict(stats)

        assert d["cpu"] == 25.0
        assert d["ram"] == 50.0
        assert d["ramUsedGb"] == 4.0
        assert d["ramTotalGb"] == 8.0
        assert d["gpu"] == 30.0
        assert d["gpuName"] == "RTX 3080"
        assert d["gpuVramUsedMb"] == 4096
        assert d["gpuVramTotalMb"] == 10240

    def test_to_dict_no_gpu(self, monitor):
        stats = SystemStats(
            cpu_percent=10.0,
            ram_percent=20.0,
            ram_used_gb=2.0,
            ram_total_gb=16.0,
            gpu_percent=None,
            gpu_name=None,
            gpu_vram_used_mb=None,
            gpu_vram_total_mb=None,
        )
        d = monitor.to_dict(stats)

        assert d["gpu"] is None
        assert d["gpuName"] is None

    @patch("central_agent.monitor.platform.system", return_value="Linux")
    def test_gpu_not_windows(self, mock_platform):
        monitor = SystemMonitor()
        assert monitor._gpu_available is False