"""Configuration management for Central Agent."""

from pathlib import Path
from typing import Optional, List
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class ServerConfig(BaseSettings):
    host: str = "0.0.0.0"
    port: int = 8765
    allowed_origins: List[str] = Field(default_factory=list)
    ping_interval: int = 25
    ping_timeout: int = 10
    max_message_size: int = 1048576

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def parse_origins(cls, v):
        if isinstance(v, str):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v


class AuthConfig(BaseSettings):
    pin_length: int = 6
    pin_ttl_seconds: int = 300
    max_attempts: int = 5
    ban_duration_seconds: int = 60


class SpotifyConfig(BaseSettings):
    enabled: bool = True
    cli_path: str = "spicetify"
    poll_interval_seconds: int = 2


class AppDefinition(BaseSettings):
    id: str
    name: str
    icon: str
    command: str
    args: str = ""


class AppsConfig(BaseSettings):
    definitions: List[AppDefinition] = Field(default_factory=list)


class MonitorConfig(BaseSettings):
    enabled: bool = True
    interval_seconds: int = 5
    gpu_enabled: bool = True


class LoggingConfig(BaseSettings):
    level: str = "INFO"
    format: str = "%(asctime)s | %(levelname)-8s | %(name)s | %(message)s"
    file: str = "logs/central-agent.log"
    max_bytes: int = 10485760
    backup_count: int = 5


class Config(BaseSettings):
    model_config = SettingsConfigDict(
        yaml_file="config.yaml",
        yaml_file_encoding="utf-8",
        env_prefix="CENTRAL_",
        env_nested_delimiter="__",
        extra="ignore",
    )

    server: ServerConfig = Field(default_factory=ServerConfig)
    auth: AuthConfig = Field(default_factory=AuthConfig)
    spotify: SpotifyConfig = Field(default_factory=SpotifyConfig)
    apps: AppsConfig = Field(default_factory=AppsConfig)
    monitor: MonitorConfig = Field(default_factory=MonitorConfig)
    logging: LoggingConfig = Field(default_factory=LoggingConfig)


_config: Optional[Config] = None


def load_config(config_path: Optional[Path] = None) -> Config:
    """Load configuration from YAML file."""
    global _config
    if config_path:
        _config = Config(_yaml_file=config_path)
    elif _config is None:
        _config = Config()
    return _config


def get_config() -> Config:
    """Get current configuration (loads default if not loaded)."""
    if _config is None:
        return load_config()
    return _config