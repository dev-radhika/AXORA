"""WSGI entry point for Gunicorn production deployments."""

from . import create_app

app = create_app()
