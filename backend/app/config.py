import re

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # ../.env is the project .env when running from backend/ on a laptop.
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    database_url: str
    app_env: str = "production"
    trusted_proxy_hops: int = 0
    # See "setup" in cli.py. The database keeps only a hash of the password.
    admin_email: str = ""
    admin_password: str = ""

    @field_validator("database_url")
    @classmethod
    def use_psycopg(cls, v: str) -> str:
        """Hosting services give an address that starts with postgres:// or postgresql://."""
        return re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", v)

    @property
    def is_production(self) -> bool:
        return self.app_env != "development"


settings = Settings()
