"""Flask 应用工厂。"""
from flask import Flask, jsonify, send_from_directory

from . import db
from .config import resource_path


def create_app() -> Flask:
    static_dir = resource_path("app/static")
    template_dir = resource_path("app/templates")
    app = Flask(
        __name__,
        static_folder=str(static_dir),
        static_url_path="/static",
        template_folder=str(template_dir),
    )
    app.config["JSON_AS_ASCII"] = False
    app.json.ensure_ascii = False

    db.init_app(app)

    from .api import register_blueprints
    register_blueprints(app)

    @app.route("/")
    def index():
        return send_from_directory(static_dir, "index.html")

    @app.errorhandler(400)
    def bad_request(e):
        return jsonify(error="请求格式错误"), 400

    @app.errorhandler(404)
    def not_found(e):
        return jsonify(error="not found"), 404

    @app.errorhandler(500)
    def server_error(e):
        return jsonify(error="internal server error"), 500

    return app
