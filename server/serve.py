#!/usr/bin/env python3
"""Servidor local do Presépio Digital.

- Serve os ficheiros do projeto em http://127.0.0.1:8765 (só localhost, sem rede).
- Aceita POST /api/calibration para gravar config/calibration.json.

Usa apenas a biblioteca standard do Python. Uso:
    python3 server/serve.py [--port 8765] [--host 127.0.0.1] [--verbose]
"""

import argparse
import json
import os
import re
import sys
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CALIBRATION_FILE = ROOT / "config" / "calibration.json"
MAX_BODY = 64 * 1024


def root_is_overlay():
    """True se a raiz estiver montada com overlayfs (raspi-config overlay ativo).

    Com o overlay ativo a escrita "funciona" mas vai para RAM e perde-se ao
    desligar, por isso recusamos gravar e avisamos.
    """
    try:
        with open("/proc/mounts", encoding="utf-8") as f:
            for line in f:
                parts = line.split()
                if len(parts) >= 3 and parts[1] == "/" and parts[2] == "overlay":
                    return True
    except OSError:
        pass
    return False


def _is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def validate_calibration(data):
    if not isinstance(data, dict):
        return "o JSON tem de ser um objeto"
    corners = data.get("cantos")
    if not (isinstance(corners, list) and len(corners) == 4):
        return "'cantos' tem de ter 4 pontos"
    for c in corners:
        if not (isinstance(c, list) and len(c) == 2 and all(_is_num(v) for v in c)):
            return "cada canto tem de ser [x, y]"
    casota = data.get("casota")
    if not isinstance(casota, dict) or not all(_is_num(casota.get(k)) for k in ("x", "y", "w", "h")):
        return "'casota' tem de ter x, y, w, h numéricos"

    def is_pt(p):
        return isinstance(p, list) and len(p) == 2 and all(_is_num(v) for v in p)

    mask = data.get("mascara")
    if mask is not None and not (isinstance(mask, list) and len(mask) >= 3 and all(is_pt(p) for p in mask)):
        return "'mascara' tem de ser uma lista de pelo menos 3 pontos [x, y]"
    openings = data.get("aberturas")
    if openings is not None:
        if not isinstance(openings, list):
            return "'aberturas' tem de ser uma lista"
        for o in openings:
            if not (isinstance(o, dict) and isinstance(o.get("pontos"), list) and len(o["pontos"]) >= 3 and all(is_pt(p) for p in o["pontos"])):
                return "cada abertura tem de ter 'pontos' com pelo menos 3 pontos [x, y]"
    return None


def format_json(data):
    text = json.dumps(data, indent=2, ensure_ascii=False)
    # Pares [x, y] numa só linha, para ficar legível.
    num = r"-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?"
    text = re.sub(r"\[\s*(%s),\s*(%s)\s*\]" % (num, num), r"[\1, \2]", text)
    return text + "\n"


def write_atomic(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tmp-", suffix=".json")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
        dfd = os.open(path.parent, os.O_DIRECTORY)
        try:
            os.fsync(dfd)
        finally:
            os.close(dfd)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


class Handler(SimpleHTTPRequestHandler):
    verbose = False

    def end_headers(self):
        # Nunca usar cache: as alterações aos JSON aparecem com um simples F5.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        if self.verbose:
            super().log_message(fmt, *args)

    def _json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/api/calibration":
            self._json(404, {"ok": False, "erro": "endpoint desconhecido"})
            return
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            self._json(413, {"ok": False, "erro": "pedido vazio ou demasiado grande"})
            return
        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            self._json(400, {"ok": False, "erro": "JSON inválido"})
            return
        problem = validate_calibration(data)
        if problem:
            self._json(400, {"ok": False, "erro": problem})
            return
        if root_is_overlay():
            self._json(409, {
                "ok": False,
                "erro": "overlay ativo: a gravação não persistiria. Desative o overlay (sudo raspi-config → Performance → Overlay File System) e grave de novo.",
            })
            return
        try:
            write_atomic(CALIBRATION_FILE, format_json(data))
        except OSError as e:
            self._json(500, {"ok": False, "erro": "não foi possível escrever: %s" % e.strerror})
            return
        print("Calibração gravada em %s" % CALIBRATION_FILE, flush=True)
        self._json(200, {"ok": True, "ficheiro": str(CALIBRATION_FILE.relative_to(ROOT))})


def main():
    ap = argparse.ArgumentParser(description="Servidor local do Presépio Digital")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--verbose", action="store_true")
    args = ap.parse_args()

    Handler.verbose = args.verbose
    Handler.extensions_map = {**Handler.extensions_map, ".js": "text/javascript", ".json": "application/json"}
    handler = partial(Handler, directory=str(ROOT))
    server = ThreadingHTTPServer((args.host, args.port), handler)
    print("Presépio em http://%s:%d/  (Ctrl+C para parar)" % (args.host, args.port), flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
