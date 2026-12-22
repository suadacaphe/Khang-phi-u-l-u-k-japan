"""Run the game: python3 serve.py   (stop with Ctrl+C)"""
import functools
import http.server
import pathlib
import socket
import subprocess

PORT = 8000


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # So the iPad always gets the newest version after a reload.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def mac_name():
    """The Mac's own name on the Wi-Fi. Unlike its number, it stays the same,
    so the iPad keeps finding the saved game."""
    try:
        name = subprocess.run(
            ["scutil", "--get", "LocalHostName"], capture_output=True, text=True
        ).stdout.strip()
    except OSError:
        name = ""
    return f"{name}.local" if name else None


def wifi_address():
    # Asks the system which address it would use; nothing is sent.
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 80))
            return s.getsockname()[0]
        except OSError:
            return None


if __name__ == "__main__":
    folder = str(pathlib.Path(__file__).resolve().parent)
    server = http.server.ThreadingHTTPServer(
        ("", PORT), functools.partial(Handler, directory=folder)
    )
    print(f"On this Mac:  http://localhost:{PORT}", flush=True)
    name, address = mac_name(), wifi_address()
    if name:
        print(f"On the iPad:  http://{name}:{PORT}   (same Wi-Fi)", flush=True)
    if address:
        print(f"If that fails: http://{address}:{PORT}   (has its own separate save)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
