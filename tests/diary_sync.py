"""End-to-end smoke tests. Run after cargo build with port 3000 free."""
import concurrent.futures
import contextlib
import datetime
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
BIN = ROOT / "target/debug"
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def request(path, body=None, csrf=True):
    headers = {"X-Requested-With": "fetch"} if csrf else {}
    data = body.encode() if body is not None else None
    req = urllib.request.Request("http://127.0.0.1:3000" + path, data, headers)
    with HTTP.open(req, timeout=10) as response:
        return response.read().decode()


def view():
    return json.loads(request("/timeline"))


@contextlib.contextmanager
def server(root):
    env = dict(os.environ, LIBRARIAN_LIBRARY=str(root), PATH=str(BIN) + os.pathsep + os.environ["PATH"])
    with subprocess.Popen([BIN / "librarian"], env=env, stdout=subprocess.PIPE, text=True) as child:
        try:
            # Never submit fixtures to an already running instance.
            if child.stdout.readline().strip() != "http://localhost:3000":
                raise RuntimeError("Test daemon could not start. Check port 3000.")
            yield
        finally:
            child.terminate()
            child.wait(timeout=5)


class DiarySync(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.inbox = self.root / "data/librarian/pending.json"
        self.ghosts = self.root / "data/librarian/timeline.json"
        self.cfg = self.root / "simulation.toml"
        self.cfg.write_bytes((ROOT / "library/simulation.toml").read_bytes())

    def diary(self):
        return "".join(p.read_text() for p in sorted(self.root.rglob("*.diary")))

    def test_diary_browser_and_cli_share_one_schedule(self):
        # An older installation may still have this prefix rule.
        (self.root / "rules.toml").write_text(
            '[[rule]]\non="diary:add"\nprefix="todo "\nrun=["todo","add","{rest}"]\n'
        )
        with server(self.root):
            self.assertIn('id="diary"', request("/"))
            line = "  I had a long day.\nI should go for a walk tomorrow. I can tidy my room tomorrow for 20 minutes. "
            request("/add", line)
            self.assertEqual(self.diary(), line + "\n")
            initial = view()
            self.assertEqual([t["todo"] for t in initial["todos"]], ["go for a walk", "tidy my room"])
            first = initial["blocks"][0]
            tomorrow = datetime.date.fromisoformat(initial["now"][:10]) + datetime.timedelta(days=1)
            self.assertEqual(first["start"][:16], f"{tomorrow}T16:00")
            self.assertTrue(first["reminder"])
            request("/event/diary:add", "Tomorrow 16:00-16:45 Dentist")
            request("/event/todo:minutes", "1 30")
            self.assertEqual([b["start"][11:16] for b in view()["blocks"]], ["16:00","16:45","17:15"])
            self.assertIn("go for a walk", subprocess.check_output([BIN / "todo", "list"], text=True))
            subprocess.run([BIN / "todo", "done", "1"], check=True)
            # Inspect the projection before GET can trigger another refresh.
            self.assertEqual(json.loads(self.ghosts.read_text())[0]["start"][11:16], "16:45")
            request("/add", "I tidied my room.")
            self.assertEqual(view()["todos"], [])
            self.assertEqual(len(view()["blocks"]), 1)
            request("/add", "todo buy soap")
            self.assertEqual(len(view()["todos"]), 1)
            subprocess.run([BIN / "todo", "rm", "3"], check=True)
            self.assertEqual(view()["todos"], [])
            self.assertNotIn("buy soap", (self.root / "data/librarian/events.log").read_text())

    def test_concurrent_notes_preserve_text_and_link_once(self):
        with server(self.root):
            lines = [f"I should read book {i} for 10 minutes" for i in range(10)] * 2
            with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
                list(pool.map(lambda line: request("/add", line), lines))
            self.assertCountEqual(self.diary().splitlines(), lines)
            snapshot = view()
            ids = {t["id"] for t in snapshot["todos"]}
            self.assertEqual(len(ids), 10)
            self.assertCountEqual(ids, [b["todo_id"] for b in snapshot["blocks"]])
            blocks = snapshot["blocks"]
            for a, b in zip(blocks, blocks[1:]):
                self.assertLessEqual(a["end"], b["start"])

    def test_restart_and_replay_after_invalid_settings(self):
        original = self.cfg.read_text()
        self.cfg.write_text("broken = ")
        with server(self.root):
            self.assertIn("Sync pending", request("/add", "I should rest"))
            request("/add", "Tomorrow 16:00-17:00 Appointment")
            raw = self.diary()
            journal = self.inbox.read_bytes()
            self.assertEqual(len(json.loads(journal)), 2)
        self.cfg.write_text(original)
        with server(self.root):
            self.assertEqual(len(view()["todos"]), 1)
            self.assertEqual(json.loads(self.inbox.read_text()), [])
        # Simulate an interruption just before clearing the journal.
        self.inbox.write_bytes(journal)
        with server(self.root):
            self.assertEqual(len(view()["blocks"]), 2)
            self.assertEqual(self.diary(), raw)
            self.assertEqual(len((self.root / "data/todo/stream.jsonl").read_text().splitlines()), 1)
            self.cfg.write_text(original.replace('"i need to"', '"i ought to"'))
            request("/add", "I ought to study for 30 minutes")
            self.assertEqual(len(view()["todos"]), 2)

    def test_guards_and_legacy_stream(self):
        with server(self.root):
            for path, csrf in [("/add", False), ("/write?path=data/librarian/pending.json", True),
                               ("/write?path=simulation.toml", True)]:
                with self.assertRaises(urllib.error.HTTPError) as result:
                    request(path, "unwanted", csrf)
                self.assertEqual(result.exception.code, 403)
            request("/write?path=data/todo/stream.jsonl", '{"id":"todo-7","todo":"Existing","status":"Open"}')
            request("/add", "I need to book tickets")
            self.assertEqual([t["id"] for t in view()["todos"]], ["todo-7", "todo-8"])
            request("/event/todo:remove", "8")
            self.assertEqual([b["todo_id"] for b in view()["blocks"]], ["todo-7"])


if __name__ == "__main__":
    unittest.main()
