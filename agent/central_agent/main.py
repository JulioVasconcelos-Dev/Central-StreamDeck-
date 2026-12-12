"""Central Agent - Main entry point."""

import argparse
import logging
import logging.handlers
import sys
from pathlib import Path

from .config import load_config, get_config
from .websocket_server import get_server

# Banner
BANNER = r"""
   _____ _          _ _           _____           _
  / ____| |        | | |         / ____|         | |
 | (___ | |__   ___| | | _____  | (___  _ __ __ _| |_ ___
  \___ \| '_ \ / _ \ | |/ / _ \  \___ \| '__/ _` | __/ _ \
  ____) | | | |  __/ |   <  __/  ____) | | | (_| | ||  __/
 |_____/|_| |_|\___|_|_|\_\___| |_____/|_|  \__,_|\__\___|

        Central Agent - Stream Deck Bridge for Windows
"""


def setup_logging(config) -> None:
    """Configure logging from config."""
    log_config = config.logging

    # Create log directory
    log_file = Path(log_config.file)
    log_file.parent.mkdir(parents=True, exist_ok=True)

    # Root logger
    root = logging.getLogger()
    root.setLevel(getattr(logging, log_config.level.upper()))

    # Clear existing handlers
    root.handlers.clear()

    # Formatter
    fmt = logging.Formatter(log_config.format)

    # Console handler
    console = logging.StreamHandler(sys.stdout)
    console.setFormatter(fmt)
    root.addHandler(console)

    # File handler with rotation
    file_handler = logging.handlers.RotatingFileHandler(
        log_file,
        maxBytes=log_config.max_bytes,
        backupCount=log_config.backup_count,
        encoding="utf-8",
    )
    file_handler.setFormatter(fmt)
    root.addHandler(file_handler)

    # Reduce noise from libraries
    logging.getLogger("websockets").setLevel(logging.WARNING)
    logging.getLogger("asyncio").setLevel(logging.WARNING)


def generate_config(config_path: Path) -> None:
    """Generate default config.yaml."""
    from .config import Config
    import yaml

    config = Config()
    data = config.model_dump()

    with open(config_path, "w", encoding="utf-8") as f:
        yaml.dump(data, f, default_flow_style=False, sort_keys=False, allow_unicode=True)

    print(f"Generated default config at: {config_path}")
    print("Edit config.yaml and run again.")


async def main() -> int:
    parser = argparse.ArgumentParser(description="Central Agent")
    parser.add_argument("-c", "--config", type=Path, help="Path to config.yaml")
    parser.add_argument("--gen-config", action="store_true", help="Generate default config.yaml")
    parser.add_argument("--log-level", choices=["DEBUG", "INFO", "WARNING", "ERROR"],
                       help="Override log level")
    args = parser.parse_args()

    print(BANNER)

    # Load or generate config
    if args.gen_config:
        config_path = args.config or Path("config.yaml")
        generate_config(config_path)
        return 0

    config = load_config(args.config)

    # Override log level if provided
    if args.log_level:
        config.logging.level = args.log_level

    setup_logging(config)
    logger = logging.getLogger(__name__)

    logger.info("Starting Central Agent")
    logger.info("Config: %s", args.config or "default (config.yaml)")

    # Get server (initializes PIN)
    server = get_server()

    try:
        await server.start()
    except KeyboardInterrupt:
        logger.info("Shutdown requested")
    except Exception as e:
        logger.exception("Fatal error: %s", e)
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))