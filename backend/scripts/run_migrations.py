import logging
import os
import sys

from alembic import command
from alembic.config import Config

from app.core.config import settings

logger = logging.getLogger("tuberag.migrations")


def run() -> None:
    """Execute Alembic upgrade head programmatically.

    Raises RuntimeError/original exception on failure instead of calling sys.exit
    so callers retain control over error handling.
    """
    db_url = os.environ.get("DATABASE_URL") or settings.DATABASE_URL
    if not db_url:
        logger.error("DATABASE_URL is not set.")
        return

    logger.info("Running database migrations via Alembic upgrade head...")
    config_path = os.path.join(
        os.path.dirname(os.path.dirname(__file__)),
        "alembic.ini",
    )
    alembic_cfg = Config(config_path)
    alembic_cfg.attributes["configure_logging"] = False
    command.upgrade(alembic_cfg, "head")
    logger.info("Migrations executed successfully.")


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    )
    try:
        run()
    except Exception as exc:
        logger.error("Migration execution failed: %s", exc, exc_info=True)
        sys.exit(1)
