"""Local-only desktop backend, launched by ShopIntel.exe with a private data directory."""
import argparse
import hmac
import json
import os
from pathlib import Path
import secrets
import socket
import sys


def configure(data_dir):
    data_dir = Path(data_dir).resolve()
    data_dir.mkdir(parents=True, exist_ok=True)
    secret_file = data_dir / 'jwt-secret.txt'
    try:
        with secret_file.open('x', encoding='utf-8') as handle:
            handle.write(secrets.token_hex(48))
    except FileExistsError:
        pass
    secret = secret_file.read_text(encoding='utf-8').strip()
    if len(secret) < 32:
        raise RuntimeError('The saved signing secret is invalid. Restore jwt-secret.txt from your backup.')
    os.environ.update(
        DATABASE_URL='sqlite:///' + (data_dir / 'shopintel.db').as_posix(),
        UPLOAD_DIR=str(data_dir / 'uploads'),
        EXPORT_DIR=str(data_dir / 'exports'),
        JWT_SECRET=secret, APP_ENV='development', SEED_DEMO='true',
    )
    return data_dir


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--data-dir', required=True)
    parser.add_argument('--ready-file', required=True)
    args = parser.parse_args()
    configure(args.data_dir)
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))
    import uvicorn
    from fastapi import Request, HTTPException
    from app.main import app

    token = os.environ.pop('SHOPINTEL_SHUTDOWN_TOKEN')
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(
        app, host='127.0.0.1', port=port, loop='asyncio', http='h11',
        ws='none', access_log=False, log_level='info',
    ))

    # Insert before the frontend's catch-all route.
    async def shutdown(request: Request):
        if not hmac.compare_digest(request.headers.get('X-ShopIntel-Desktop', ''), token):
            raise HTTPException(403, 'Invalid desktop session.')
        server.should_exit = True
        return {'stopping': True}

    from starlette.routing import Route
    from starlette.responses import JSONResponse

    async def stop_route(request):
        return JSONResponse(await shutdown(request))

    app.router.routes.insert(0, Route('/_desktop/shutdown', stop_route, methods=['POST']))
    ready = Path(args.ready_file)
    try:
        ready.write_text(json.dumps({'port': port}), encoding='utf-8')
        server.run(sockets=[sock])
    finally:
        sock.close()
        ready.unlink(missing_ok=True)


if __name__ == '__main__':
    main()
