"""CLI entry point for running the AXORA matcher with `python -m app`."""

from . import create_app
from .config import load_config


def main() -> None:
    cfg = load_config()
    app = create_app(cfg)
    app.run(host="0.0.0.0", port=cfg.port, debug=False)


if __name__ == "__main__":
    main()
