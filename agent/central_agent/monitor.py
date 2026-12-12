"""System monitoring for Central Agent."""

import asyncio
import logging
import platform
from dataclasses import dataclass
from typing import Optional

import psutil

logger = logging.getLogger(__name__)


@dataclass
class SystemStats:
    cpu_percent: float
    ram_percent: float
    ram_used_gb: float
    ram_total_gb: float
    gpu_percent: Optional[float] = None
    gpu_name: Optional[str] = None
    gpu_vram_used_mb: Optional[int] = None
    gpu_vram_total_mb: Optional[int] = None


class SystemMonitor:
    """Monitors system resources."""

    def __init__(self):
        self._gpu_available = False
        self._gpu_lib = None
        self._init_gpu()

    def _init_gpu(self) -> None:
        """Try to initialize GPU monitoring."""
        if platform.system() != "Windows":
            return

        # Try GPUtil (NVIDIA)
        try:
            import GPUtil
            self._gpu_lib = "gputil"
            self._gpu_available = True
            logger.info("GPU monitoring: GPUtil (NVIDIA)")
            return
        except ImportError:
            pass

        # Try wmi (Windows built-in)
        try:
            import wmi
            self._gpu_lib = "wmi"
            self._gpu_available = True
            logger.info("GPU monitoring: WMI")
            return
        except ImportError:
            pass

        logger.info("GPU monitoring: not available (install gputil or wmi)")

    def get_stats(self) -> SystemStats:
        """Get current system statistics."""
        # CPU
        cpu = psutil.cpu_percent(interval=0.1)

        # RAM
        ram = psutil.virtual_memory()
        ram_percent = ram.percent
        ram_used_gb = ram.used / (1024**3)
        ram_total_gb = ram.total / (1024**3)

        # GPU
        gpu_percent = None
        gpu_name = None
        gpu_vram_used_mb = None
        gpu_vram_total_mb = None

        if self._gpu_available:
            try:
                if self._gpu_lib == "gputil":
                    import GPUtil
                    gpus = GPUtil.getGPUs()
                    if gpus:
                        gpu = gpus[0]  # Primary GPU
                        gpu_percent = gpu.load * 100
                        gpu_name = gpu.name
                        gpu_vram_used_mb = int(gpu.memoryUsed)
                        gpu_vram_total_mb = int(gpu.memoryTotal)

                elif self._gpu_lib == "wmi":
                    import wmi
                    w = wmi.WMI(namespace="root\\CIMV2")
                    gpus = w.Win32_VideoController()
                    if gpus:
                        gpu = gpus[0]
                        gpu_name = gpu.Name
                        # WMI doesn't give real-time usage easily
                        gpu_percent = 0.0

            except Exception as e:
                logger.debug("GPU stats error: %s", e)

        return SystemStats(
            cpu_percent=cpu,
            ram_percent=ram_percent,
            ram_used_gb=ram_used_gb,
            ram_total_gb=ram_total_gb,
            gpu_percent=gpu_percent,
            gpu_name=gpu_name,
            gpu_vram_used_mb=gpu_vram_used_mb,
            gpu_vram_total_mb=gpu_vram_total_mb,
        )

    def to_dict(self, stats: SystemStats) -> dict:
        """Convert stats to dictionary for JSON serialization."""
        return {
            "cpu": round(stats.cpu_percent, 1),
            "ram": round(stats.ram_percent, 1),
            "ramUsedGb": round(stats.ram_used_gb, 2),
            "ramTotalGb": round(stats.ram_total_gb, 2),
            "gpu": round(stats.gpu_percent, 1) if stats.gpu_percent is not None else None,
            "gpuName": stats.gpu_name,
            "gpuVramUsedMb": stats.gpu_vram_used_mb,
            "gpuVramTotalMb": stats.gpu_vram_total_mb,
        }


_monitor: Optional[SystemMonitor] = None


def get_system_monitor() -> SystemMonitor:
    global _monitor
    if _monitor is None:
        _monitor = SystemMonitor()
    return _monitor