"""Central Agent - Main entry point for `python -m central_agent`."""

from .main import main
import asyncio

if __name__ == "__main__":
    asyncio.run(main())