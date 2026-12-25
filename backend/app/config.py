from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # ../.env is the project .env when running from backend/ on a laptop.
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    database_url: str
    app_env: str = "production"
    trusted_proxy_hops: int = 0

    @property
    def is_production(self) -> bool:
        return self.app_env != "development"


settings = Settings()
