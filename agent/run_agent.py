#!/usr/bin/env python3
"""Quick startup script for Central Agent."""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).parent
VENV = ROOT / ".venv"
PYTHON = VENV / "Scripts" / "python.exe"
CONFIG = ROOT / "config.yaml"

def main():
    # Create venv if needed
    if not PYTHON.exists():
        print("Creating virtual environment...")
        subprocess.run([sys.executable, "-m", "venv", ".venv"], check=True)
        print("Installing dependencies...")
        subprocess.run([str(PYTHON), "-m", "pip", "install", "-r", "requirements.txt"], check=True)

    # Generate config if needed
    if not CONFIG.exists():
        print("Generating default config.yaml...")
        subprocess.run([str(PYTHON), "-m", "central_agent", "--gen-config"], check=True)
        print("\n⚠️  Edit config.yaml and set your Tailscale IP in allowed_origins")
        print("   Then run this script again.")
        return

    # Run agent
    print("Starting Central Agent...")
    try:
        subprocess.run([str(PYTHON), "-m", "central_agent"], check=True)
    except KeyboardInterrupt:
        print("\nStopped.")

if __name__ == "__main__":
    main()