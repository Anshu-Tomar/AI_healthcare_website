import re
import sys

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # ../.env is the project .env when running from backend/ on a laptop.
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    database_url: str = ""
    app_env: str = "production"
    # See "setup" in cli.py. The database keeps only a hash of the password.
    admin_email: str = ""
    admin_password: str = ""
    # The storage for the daily copy, see backup.py. Without a bucket name there is no copy.
    aws_endpoint_url: str = ""
    aws_s3_bucket_name: str = ""
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""
    aws_default_region: str = "auto"
    aws_s3_url_style: str = "virtual"  # or "path", for some older storages

    @field_validator("database_url")
    @classmethod
    def use_psycopg(cls, v: str) -> str:
        """Hosting services give an address that starts with postgres:// or postgresql://."""
        return re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", v)

    @property
    def is_production(self) -> bool:
        return self.app_env != "development"


def load() -> Settings:
    settings = Settings()
    if not settings.database_url.startswith("postgresql"):
        sys.exit("DATABASE_URL is not the address of a PostgreSQL database. On Railway, the name of the "
                 'database must be "Postgres".')
    return settings


settings = load()
